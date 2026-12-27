import * as Schema from "effect/Schema";
import * as McpToolAccess from "../../McpToolAccess.ts";
// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-date-in-effect, effecttsgo/prefer-schema-over-json -- This boundary needs Node APIs.
import * as NodeCrypto from "node:crypto";
import * as Option from "effect/Option";
import { DoerTaskContext as ProjectionSnapshotQuery } from "../../../memory/DoerTaskContext.ts";
import { WorkspaceFileSystem } from "../../../workspace/WorkspaceFileSystem.ts";
// oxlint-disable effecttsgo/global-date-in-effect, effecttsgo/prefer-schema-over-json -- Dates come from an outside service.
import * as Effect from "effect/Effect";
import { MicrosoftConnection } from "../../../connectedApps/MicrosoftConnection.ts";
import * as ExperimentalConnections from "../../../integrations/ExperimentalConnections.ts";
import { EXPERIMENTAL_CONNECTIONS_COPY } from "@t3tools/shared/experimentalConnections";
import { MicrosoftAccountError } from "../../../connectedApps/MicrosoftAccount.ts";
import { requireDoerThreadScope } from "../../McpInvocationContext.ts";
import { ConnectedAppReadError, ConnectedAppsToolkit } from "./tools.ts";

export function connectedSourcePath(input: {
  action: string;
  query?: string | undefined;
  id?: string | undefined;
  siteId?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
}): string {
  const required = (value: string | undefined, name: string) => {
    if (!value?.trim())
      throw new MicrosoftAccountError({ message: `Specify ${name} before reading this source.` });
    return value.trim();
  };
  const query = () => required(input.query, "what you want to find");
  switch (input.action) {
    case "search-email":
      return `/me/messages?${new URLSearchParams({ $search: `"${query().replaceAll('"', "").replaceAll("\\", "")}"`, $top: "10", $select: "id,subject,from,receivedDateTime,bodyPreview,webLink" })}`;
    case "read-email":
      return `/me/messages/${encodeURIComponent(required(input.id, "the email id from a search"))}?$select=id,subject,from,receivedDateTime,body,webLink`;
    case "calendar": {
      const start = required(input.start, "the calendar start date and timezone");
      const end = required(input.end, "the calendar end date and timezone");
      const begin = Date.parse(start),
        finish = Date.parse(end);
      if (
        !/(?:Z|[+-]\d{2}:\d{2})$/.test(start) ||
        !/(?:Z|[+-]\d{2}:\d{2})$/.test(end) ||
        !Number.isFinite(begin) ||
        !Number.isFinite(finish) ||
        finish <= begin ||
        finish - begin > 31 * 86400000
      )
        throw new MicrosoftAccountError({
          message: "Choose a calendar range of up to 31 days with explicit timezone offsets.",
        });
      return `/me/calendarView?${new URLSearchParams({ startDateTime: start, endDateTime: end, $top: "50", $select: "id,subject,start,end,location,webLink" })}`;
    }
    case "search-files":
      return `/me/drive/root/search(q='${encodeURIComponent(query().replaceAll("'", "''"))}')?$top=10&$select=id,name,webUrl,size,lastModifiedDateTime,file,folder,parentReference`;
    case "find-sites":
      return `/sites?${new URLSearchParams({ search: query(), $top: "10", $select: "id,displayName,webUrl,lastModifiedDateTime" })}`;
    case "search-site-files":
      return `/sites/${encodeURIComponent(required(input.siteId, "a SharePoint site id from a search"))}/drive/root/search(q='${encodeURIComponent(query().replaceAll("'", "''"))}')?$top=10&$select=id,name,webUrl,size,lastModifiedDateTime,file,folder,parentReference`;
    default:
      throw new MicrosoftAccountError({ message: "Choose a supported source to read." });
  }
}
const isMicrosoftAccountError = Schema.is(MicrosoftAccountError);

const encodeConnectedSources = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

const make = Effect.gen(function* () {
  const connection = yield* MicrosoftConnection;
  const experimentalConnections = yield* ExperimentalConnections.ExperimentalConnections;
  const snapshots = yield* ProjectionSnapshotQuery;
  const files = yield* WorkspaceFileSystem;
  return ConnectedAppsToolkit.of({
    read_connected_sources: Effect.fn("read_connected_sources")(function* (input) {
      yield* requireDoerThreadScope;
      // Master switch first: a saved Microsoft token never bypasses it.
      if (!(yield* experimentalConnections.get))
        return yield* new ConnectedAppReadError({
          detail: EXPERIMENTAL_CONNECTIONS_COPY.toolDenied,
        });
      return yield* Effect.tryPromise({
        try: async () => {
          const response = await connection.graph(connectedSourcePath(input));
          const contents = encodeConnectedSources(response);
          return {
            retrievedAt: new Date().toISOString(),
            sources: contents.slice(0, 60_000),
            truncated:
              contents.length > 60_000 ||
              (typeof response === "object" && response !== null && "@odata.nextLink" in response),
          };
        },
        catch: (error) =>
          new ConnectedAppReadError({
            detail: isMicrosoftAccountError(error)
              ? error.message
              : "Could not read the Microsoft source. Your completed work is kept. Try again or attach an exported file.",
          }),
      });
    }),
    download_connected_file: Effect.fn("download_connected_file")(function* (input) {
      const scope = yield* requireDoerThreadScope;
      if (!(yield* experimentalConnections.get))
        return yield* new ConnectedAppReadError({
          detail: EXPERIMENTAL_CONNECTIONS_COPY.toolDenied,
        });
      const context = yield* snapshots.getThreadCheckpointContext(scope.threadId).pipe(
        Effect.tapError((cause) =>
          Effect.logWarning("Could not load the download's thread.", { cause }),
        ),
        Effect.mapError(
          () =>
            new ConnectedAppReadError({
              detail: "This Task's Space could not be loaded. Reconnect and retry.",
            }),
        ),
      );
      if (Option.isNone(context))
        return yield* new ConnectedAppReadError({ detail: "This Task is no longer available." });
      const bytes = yield* Effect.tryPromise({
        try: () => connection.downloadFile(input.id, input.driveId),
        catch: (cause) =>
          new ConnectedAppReadError({
            detail: isMicrosoftAccountError(cause)
              ? cause.message
              : "The file download failed. Your completed work is kept; retry or attach an exported copy.",
          }),
      });
      const name =
        input.fileName
          .normalize("NFKC")
          .replace(/[^\p{L}\p{N} ._-]/gu, "")
          .replace(/^\.+/, "")
          .trim() || "Source";
      const relativePath = `Sources/${NodeCrypto.randomUUID().slice(0, 8)}-${name}`;
      yield* files
        .writeFile({
          cwd: context.value.worktreePath ?? context.value.workspaceRoot,
          relativePath,
          encoding: "base64",
          contents: Buffer.from(bytes).toString("base64"),
        })
        .pipe(
          Effect.tapError((cause) =>
            Effect.logWarning("Could not save the downloaded file.", { cause }),
          ),
          Effect.mapError(
            () =>
              new ConnectedAppReadError({
                detail:
                  "The downloaded file could not be saved in this Space. Check folder access and storage.",
              }),
          ),
        );
      return { relativePath, retrievedAt: new Date().toISOString() };
    }),
  });
});
export const ConnectedAppsToolkitHandlersLive = ConnectedAppsToolkit.toLayer(make);

export const layer = McpToolAccess.toLayer(
  ConnectedAppsToolkit,
  make.pipe(
    Effect.map((handlers) => ({
      read_connected_sources: McpToolAccess.actsAsCaller(handlers.read_connected_sources),
      download_connected_file: McpToolAccess.actsAsCaller(handlers.download_connected_file),
    })),
  ),
);

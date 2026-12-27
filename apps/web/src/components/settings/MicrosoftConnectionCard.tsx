import { T, msg as doerMessage } from "gt-react";
import { m as resolveDoerMessage } from "~/i18n/messages";
import { useEffect, useRef, useState } from "react";
import type {
  MicrosoftAction,
  MicrosoftSignIn,
  MicrosoftStatus,
} from "@t3tools/shared/microsoftConnection";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ConnectedAppsHttp } from "@t3tools/client-runtime/state/connected-apps";
import { createEnvironmentCommand } from "@t3tools/client-runtime/state/runtime";
import * as Effect from "effect/Effect";
import { connectionAtomRuntime } from "~/connection/runtime";
import { EnvironmentSupervisor } from "@t3tools/client-runtime/connection";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as Option from "effect/Option";
import { useAtomCommand } from "~/state/use-atom-command";
import { useSettingsScope } from "./SettingsScopeContext";
import { SettingsSection, SettingsSectionBody } from "./settingsLayout";
import { Button } from "../ui/button";

const requestMicrosoft = createEnvironmentCommand(connectionAtomRuntime, {
  label: "connected-apps:microsoft",
  execute: Effect.fn("execute")(function* (action: typeof MicrosoftAction.Type) {
    const supervisor = yield* EnvironmentSupervisor.EnvironmentSupervisor;
    const prepared = Option.getOrNull(yield* SubscriptionRef.get(supervisor.prepared));
    if (!prepared)
      return {
        kind: "error" as const,
        message: resolveDoerMessage(
          doerMessage("Reconnect this computer to manage your Microsoft account."),
        ),
      };
    const client = yield* ConnectedAppsHttp;
    return yield* client.microsoft(prepared, action);
  }),
});
export function MicrosoftConnectionCard({
  connectionsVisible = false,
}: {
  /**
   * While the experimental-connections master switch is off, the card hides
   * everything except disconnecting a currently connected account.
   */
  readonly connectionsVisible?: boolean;
}) {
  const { environment } = useSettingsScope();
  const environmentId = environment?.environmentId ?? null;
  if (!connectionsVisible) {
    return <HiddenConnection key={environmentId} environmentId={environmentId} />;
  }
  return (
    <SettingsSection title={resolveDoerMessage(doerMessage("Microsoft"))} id="microsoft">
      <Connection key={environmentId} environmentId={environmentId} />
    </SettingsSection>
  );
}
/**
 * While the master switch is off: show nothing unless an account is actually
 * connected, in which case offer only disconnect. Status checks stay allowed
 * server-side, so this view works without re-enabling anything.
 */
function HiddenConnection({ environmentId }: { environmentId: EnvironmentId | null }) {
  const request = useAtomCommand(requestMicrosoft, { reportFailure: false });
  const [status, setStatus] = useState<MicrosoftStatus | null>(null);
  const [loadedEnvironmentId, setLoadedEnvironmentId] = useState<EnvironmentId | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Refresh the Microsoft connection state from the selected computer.
  useEffect(() => {
    if (!environmentId) return;
    let cancelled = false;
    void request({ environmentId, input: { action: "status" } }).then((result) => {
      if (cancelled) return;
      setLoadedEnvironmentId(environmentId);
      if (result._tag === "Failure") return;
      if (result.value.kind === "status") setStatus(result.value.status);
    });
    return () => {
      cancelled = true;
    };
  }, [environmentId, request]);
  // Derived during render instead of a synchronous setState in the effect:
  // loading until this computer's status resolves. (Remounts per computer
  // via key, so no stale-computer flash.)
  const busy = (environmentId !== null && loadedEnvironmentId !== environmentId) || disconnecting;
  if (!status?.connected || environmentId === null) return null;
  return (
    <SettingsSection title={resolveDoerMessage(doerMessage("Microsoft"))} id="microsoft">
      <SettingsSectionBody>
        <p className="max-w-prose text-sm text-muted-foreground">
          <T>Connected as </T>
          {status.account ?? resolveDoerMessage(doerMessage("your Microsoft account"))}
          <T>. Experimental connections are off; disconnecting still works here.</T>
        </p>
        <div>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (disconnecting || environmentId === null) return;
              setDisconnecting(true);
              setMessage(null);
              void request({ environmentId, input: { action: "disconnect" } }).then((result) => {
                setDisconnecting(false);
                if (result._tag === "Failure") {
                  setMessage(
                    resolveDoerMessage(
                      doerMessage("Could not reach this computer. Reconnect and try again."),
                    ),
                  );
                  return;
                }
                if (result.value.kind === "status") setStatus(result.value.status);
                else if ("message" in result.value) setMessage(result.value.message);
              });
            }}
          >
            <T>Disconnect Microsoft</T>
          </Button>
        </div>
        {message ? (
          <p role="status" className="max-w-prose text-sm text-muted-foreground">
            {message}
          </p>
        ) : null}
      </SettingsSectionBody>
    </SettingsSection>
  );
}
function Connection({ environmentId }: { environmentId: EnvironmentId | null }) {
  const request = useAtomCommand(requestMicrosoft, { reportFailure: false });
  const [status, setStatus] = useState<MicrosoftStatus | null>(null);
  const [signIn, setSignIn] = useState<MicrosoftSignIn | null>(null);
  const [sharePoint, setSharePoint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ignore sign-in results after switching computers or closing Settings.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = async (action: typeof MicrosoftAction.Type) => {
    if (!environmentId || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    return (async () => {
      const result = await request({ environmentId, input: action });
      if (!mounted.current) return;
      if (result._tag === "Failure") {
        setMessage(
          resolveDoerMessage(
            doerMessage(
              "Could not reach this computer. Reconnect and try again; your Task is kept.",
            ),
          ),
        );
        return;
      }
      const response = result.value;
      if (response.kind === "status") {
        setStatus(response.status);
        setSharePoint(response.status.sharePoint);
        setSignIn(null);
      } else if (response.kind === "sign-in") setSignIn(response.signIn);
      else setMessage(response.message);
    })().finally(() => {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    });
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Fetch the selected computer's Microsoft account from the server.
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void run({ action: "status" });
    });
    return () => {
      active = false;
    };
  }, [run]);
  return (
    <SettingsSectionBody>
      <p className="max-w-prose text-sm text-muted-foreground">
        <T>
          Find and read Outlook email, calendar events and OneDrive files when you ask. SharePoint
          is optional. Doer does not send messages or change your account. Selected content is
          shared with the AI service you choose for the Task.
        </T>
      </p>
      {!environmentId ? (
        <p className="max-w-prose text-sm text-muted-foreground">
          <T>Select a connected computer to manage its account.</T>
        </p>
      ) : status === null ? (
        <div className="flex max-w-prose flex-wrap items-center gap-2">
          <p role="status" className="min-w-0 flex-1 text-sm text-muted-foreground">
            {busy
              ? resolveDoerMessage(doerMessage("Checking your connection…"))
              : resolveDoerMessage(doerMessage("Connection unavailable."))}
          </p>
          {!busy ? (
            <Button
              size="sm"
              variant="outline"
              disabled={!environmentId}
              onClick={() => void run({ action: "status" })}
            >
              <T>Retry</T>
            </Button>
          ) : null}
        </div>
      ) : !status.configured ? (
        <p className="max-w-prose text-sm text-muted-foreground">
          <T>
            Microsoft sign-in is not available on this computer yet. You can still attach exported
            email or files to a Task and Doer will use them.
          </T>
        </p>
      ) : (
        <>
          <p className="max-w-prose text-sm">
            {status.connected
              ? resolveDoerMessage(
                  doerMessage`Connected as ${{ value0: status.account ?? "your Microsoft account" }}`,
                )
              : resolveDoerMessage(doerMessage("Not connected"))}
            {status.connected && status.sharePoint
              ? resolveDoerMessage(doerMessage(" · SharePoint enabled"))
              : ""}
          </p>
          <label className="flex max-w-prose items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={sharePoint}
              disabled={busy || signIn !== null}
              onChange={(event) => setSharePoint(event.target.checked)}
            />{" "}
            <T>Include SharePoint work files</T>
          </label>
          <p className="max-w-prose text-xs text-muted-foreground">
            <T>
              A work administrator may need to approve read access. You can connect without
              SharePoint or attach files instead.
            </T>
          </p>
          {signIn ? (
            <div className="flex max-w-prose flex-col gap-2 rounded-lg border border-border/60 p-3">
              <p className="max-w-prose text-sm">
                <T>Open Microsoft's sign-in page and enter </T>
                <strong>{signIn.userCode}</strong>
                <T>. Complete sign-in there, then return here.</T>
              </p>
              <a
                href={signIn.verificationUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm underline"
              >
                <T>Open Microsoft sign-in</T>
              </a>
              <p className="text-xs text-muted-foreground">
                <T>Expires at </T>
                {new Date(signIn.expiresAt).toLocaleTimeString()}
                <T>. Keep passwords and verification codes on Microsoft's page.</T>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={() => void run({ action: "finish" })}>
                  <T>I've signed in · check connection</T>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run({ action: "start", sharePoint })}
                >
                  <T>Start again</T>
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void run({ action: "start", sharePoint })}
              >
                {status.connected
                  ? resolveDoerMessage(doerMessage("Reconnect Microsoft"))
                  : resolveDoerMessage(doerMessage("Connect Microsoft"))}
              </Button>
            </div>
          )}
          {status.connected || signIn ? (
            <div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void run({ action: "disconnect" })}
              >
                {signIn
                  ? resolveDoerMessage(doerMessage("Cancel sign-in and disconnect"))
                  : resolveDoerMessage(doerMessage("Disconnect Microsoft"))}
              </Button>
            </div>
          ) : null}
        </>
      )}
      {message ? (
        <p role="status" className="max-w-prose text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
      {status !== null && status.configured ? (
        <div>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || !environmentId}
            onClick={() => void run({ action: "status" })}
          >
            <T>Check connection</T>
          </Button>
        </div>
      ) : null}
    </SettingsSectionBody>
  );
}

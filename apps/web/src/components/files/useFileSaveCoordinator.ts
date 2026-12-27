import { AuthFilesystemWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { createRef, useEffect, useMemo } from "react";

import { projectEnvironment } from "~/state/projects";
import { readEnvironmentScope } from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";

import { FileSaveCoordinator } from "./fileSaveCoordinator";

const FILE_SAVE_DEBOUNCE_MS = 500;

interface FileSaveOptions {
  environmentId: EnvironmentId;
  cwd: string;
  relativePath: string;
  onPendingChange: (relativePath: string, pending: boolean) => void;
  onSaved?: (contents: string) => void;
  onSaveError?: () => void;
}

/** Saves a binary workbook as base64. Text editors save through `fileSaveSessions`. */
export function useFileSaveCoordinator({
  environmentId,
  cwd,
  relativePath,
  onPendingChange,
  onSaved,
  onSaveError,
}: FileSaveOptions): Pick<FileSaveCoordinator, "change" | "save"> {
  const writeFile = useAtomCommand(projectEnvironment.writeFile);
  // oxlint-disable-next-line t3code/no-manual-memo -- A coordinator owns pending writes across renders and retires when the file changes.
  const session = useMemo(() => {
    const coordinatorRef = createRef<Pick<FileSaveCoordinator, "change" | "save" | "dispose">>();
    return {
      change: (contents: string) => coordinatorRef.current?.change(contents),
      save: (contents: string) => coordinatorRef.current?.save(contents),
      setup: () => {
        const coordinator = new FileSaveCoordinator({
          debounceMs: FILE_SAVE_DEBOUNCE_MS,
          canPersist: () => readEnvironmentScope(environmentId, AuthFilesystemWriteScope),
          onPendingChange: (pending) => onPendingChange(relativePath, pending),
          persist: async (nextContents) => {
            const result = await writeFile({
              environmentId,
              input: {
                cwd,
                relativePath,
                contents: nextContents,
                encoding: "base64",
              },
            });
            if (result._tag === "Failure") onSaveError?.();
            return result;
          },
          onConfirmed: (confirmedContents) => {
            onSaved?.(confirmedContents);
          },
        });
        coordinatorRef.current = coordinator;
        return () => {
          coordinatorRef.current = null;
          coordinator.dispose();
        };
      },
    };
  }, [cwd, environmentId, onPendingChange, relativePath, writeFile, onSaved, onSaveError]);

  // StrictMode replays effect setup. Retired file sessions stay inert, while the
  // replay gets a fresh coordinator instead of reusing a disposed one.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Create and dispose the debounced writer with the file session, including StrictMode replays.
  useEffect(session.setup, [session]);
  return session;
}

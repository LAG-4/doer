import { AuthFilesystemWriteScope, type EnvironmentId } from "@t3tools/contracts";
import { createRef, useEffect, useMemo } from "react";

import { projectEnvironment } from "~/state/projects";
import { readEnvironmentScope, useEnvironmentScope } from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";

import { FileSaveCoordinator } from "./fileSaveCoordinator";
import {
  confirmProjectFileQueryData,
  getUnsavedProjectFileQueryData,
} from "./projectFilesQueryState";

const FILE_SAVE_DEBOUNCE_MS = 500;

interface FileSaveOptions {
  environmentId: EnvironmentId;
  cwd: string;
  relativePath: string;
  onPendingChange: (relativePath: string, pending: boolean) => void;
  binaryEncoding?: "base64";
  onSaved?: (contents: string) => void;
  onSaveError?: () => void;
}

export function useFileSaveCoordinator({
  environmentId,
  cwd,
  relativePath,
  onPendingChange,
  binaryEncoding,
  onSaved,
  onSaveError,
}: FileSaveOptions): Pick<FileSaveCoordinator, "change" | "save"> {
  const canWriteFiles = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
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
                ...(binaryEncoding ? { encoding: binaryEncoding } : {}),
              },
            });
            if (result._tag === "Failure") onSaveError?.();
            return result;
          },
          onConfirmed: (confirmedContents) => {
            onSaved?.(confirmedContents);
            return binaryEncoding
              ? true
              : confirmProjectFileQueryData(environmentId, cwd, relativePath, confirmedContents);
          },
        });
        coordinatorRef.current = coordinator;
        return () => {
          coordinatorRef.current = null;
          coordinator.dispose();
        };
      },
    };
  }, [
    cwd,
    environmentId,
    onPendingChange,
    relativePath,
    writeFile,
    binaryEncoding,
    onSaved,
    onSaveError,
  ]);

  // StrictMode replays effect setup. Retired file sessions stay inert, while the
  // replay gets a fresh coordinator instead of reusing a disposed one.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Create and dispose the debounced writer with the file session, including StrictMode replays.
  useEffect(session.setup, [session]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Recover unsaved content as soon as the environment grants write access.
  useEffect(() => {
    if (!canWriteFiles) return;
    let cancelled = false;
    // Replay must retire the first session before recovery queues a draft to flush.
    queueMicrotask(() => {
      if (cancelled) return;
      const unsaved = getUnsavedProjectFileQueryData(environmentId, cwd, relativePath);
      if (unsaved) session.change(unsaved.contents);
    });
    return () => {
      cancelled = true;
    };
  }, [canWriteFiles, cwd, environmentId, relativePath, session]);
  return session;
}

import type {
  ConfirmDialogOptions,
  ConfirmDialogResult,
  ConfirmDialogVariant,
} from "@t3tools/contracts/ipc";
import type { ReactNode } from "react";

import { useThreadPopoutStore } from "./threadPopoutStore";

type ConfirmDialogRequestOptions = ConfirmDialogOptions & {
  /** Scrolls between the question and the buttons. */
  readonly details?: ReactNode;
};

type Confirmation = {
  readonly message: string;
  readonly variant: ConfirmDialogVariant;
  readonly initialFocus: ConfirmDialogOptions["initialFocus"];
  readonly details: ReactNode;
  /** Shows a "don't ask again" checkbox when set. */
  readonly dontAskAgainLabel: string | null;
};

const DEFAULT_DONT_ASK_AGAIN_LABEL = "Don't ask again";
const CANCELLED: ConfirmDialogResult = { confirmed: false, dontAskAgain: false };

function resolveDontAskAgainLabel(options?: ConfirmDialogOptions): string | null {
  if (!options?.dontAskAgain) return null;
  const label = options.dontAskAgain.label?.trim();
  return label ? label : DEFAULT_DONT_ASK_AGAIN_LABEL;
}

type ConfirmDialogState =
  | { readonly status: "idle" }
  | (Confirmation & { readonly status: "confirming" | "closing" });

const idleState: ConfirmDialogState = { status: "idle" };

function createConfirmDialogQueue() {
  let state: ConfirmDialogState = idleState;
  const pending: Array<Confirmation & { resolve: (result: ConfirmDialogResult) => void }> = [];
  const listeners = new Set<() => void>();

  function publish(next: ConfirmDialogState) {
    state = next;
    for (const listener of listeners) listener();
  }

  function showNext() {
    const next = pending[0];
    if (!next) return publish(idleState);
    const { message, variant, initialFocus, details, dontAskAgainLabel } = next;
    publish({
      status: "confirming",
      message,
      variant,
      initialFocus,
      details,
      dontAskAgainLabel,
    });
  }

  function reset() {
    listeners.clear();
    for (const confirmation of pending.splice(0)) confirmation.resolve(CANCELLED);
    state = idleState;
  }

  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        if (listeners.delete(listener) && listeners.size === 0) reset();
      };
    },
    request(message: string, options?: ConfirmDialogRequestOptions) {
      if (listeners.size === 0) return undefined;
      return new Promise<ConfirmDialogResult>((resolve) => {
        pending.push({
          message,
          variant: options?.variant ?? "default",
          initialFocus: options?.initialFocus,
          details: options?.details,
          dontAskAgainLabel: resolveDontAskAgainLabel(options),
          resolve,
        });
        if (state.status === "idle") showNext();
      });
    },
    // A late click or animation callback must never answer the next question.
    respond(shown: ConfirmDialogState, confirmed: boolean, dontAskAgain = false) {
      if (state !== shown || state.status !== "confirming") return;
      pending.shift()?.resolve({ confirmed, dontAskAgain: confirmed && dontAskAgain });
      publish({ ...state, status: "closing" });
    },
    completeClose(shown: ConfirmDialogState) {
      if (state === shown && state.status === "closing") showNext();
    },
    reset,
  };
}

const mainQueue = createConfirmDialogQueue();
const popoutQueues = new WeakMap<Window, typeof mainQueue>();

/** Each window mounts its own host. Unmounting cancels its active and queued questions. */
export function confirmDialogsFor(view: Window) {
  if (view === globalThis.window) return mainQueue;
  let queue = popoutQueues.get(view);
  if (!queue) {
    queue = createConfirmDialogQueue();
    popoutQueues.set(view, queue);
  }
  return queue;
}

function workingWindow() {
  const { popouts, workingKey } = useThreadPopoutStore.getState();
  return popouts.find((popout) => popout.key === workingKey)?.window ?? globalThis.window;
}

/** Undefined means no themed host is available. */
export function requestConfirmDialog(
  message: string,
  options?: ConfirmDialogRequestOptions,
  view = workingWindow(),
): Promise<boolean> | undefined {
  return requestConfirmDialogWithDontAskAgain(message, options, view)?.then(
    (result) => result.confirmed,
  );
}

/** Like `requestConfirmDialog`, but also reports the "don't ask again" checkbox. */
export function requestConfirmDialogWithDontAskAgain(
  message: string,
  options?: ConfirmDialogRequestOptions,
  view = workingWindow(),
): Promise<ConfirmDialogResult> | undefined {
  if (view?.closed) return undefined;
  return confirmDialogsFor(view).request(message, options);
}

export function isConfirmDialogActive(): boolean {
  return confirmDialogsFor(workingWindow()).read().status !== "idle";
}

export const resetConfirmDialogForTests = mainQueue.reset;

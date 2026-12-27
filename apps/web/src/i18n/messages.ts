import { getMessages, mSource, type M, type Msg } from "gt-react";

export type MessageResolver = M;

/** `T` as a constant table holds it: its `label` is still a `msg()` message for `m()` to resolve. */
export type Unresolved<T> = T extends unknown
  ? Omit<T, "label"> & { readonly label: string | Msg }
  : never;

let activeMessages: M = mSource;

/** The runtime calls this once a locale's catalog is loaded, before React renders it. */
export async function refreshActiveMessages(): Promise<void> {
  activeMessages = await getMessages();
}

/**
 * Resolves a `msg()` message synchronously in the language on screen, for Doer's own copy in
 * plain helpers and event handlers. Components that must re-render on a language switch use
 * `useMessages()`. English until the runtime loads a catalog, which is all a unit test gets.
 */
export const m = ((message, values) => activeMessages(message, values)) as M;

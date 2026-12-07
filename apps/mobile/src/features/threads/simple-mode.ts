/**
 * Simple mode hides commit, branch, worktree, and terminal controls for a calmer default UI. The
 * preference is sparse: `undefined` means "never chosen", which resolves to on — matching web's
 * `simpleModeEnabled` default.
 */
export function resolveSimpleModeEnabled(input: {
  readonly preference: boolean | undefined;
  readonly preferencesLoaded: boolean;
}): boolean {
  if (!input.preferencesLoaded) {
    return true;
  }
  return input.preference !== false;
}

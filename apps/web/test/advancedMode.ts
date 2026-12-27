import { __setClientSettingsForTests, getClientSettings } from "~/hooks/useSettings";

/** Turns Simple Mode off, for surfaces only Advanced shows, until disposed. */
export function advancedMode(): Disposable {
  const previous = getClientSettings();
  __setClientSettingsForTests({ ...previous, simpleModeEnabled: false });
  return { [Symbol.dispose]: () => __setClientSettingsForTests(previous) };
}

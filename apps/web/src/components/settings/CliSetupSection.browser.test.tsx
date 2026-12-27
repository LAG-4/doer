import { act, render } from "../../../test/render";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ProviderInstallState } from "@t3tools/contracts/providerSetup";
import type { ServerProvider } from "@t3tools/contracts/server";
import { expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  installation: null as ProviderInstallState | null,
  start: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock(import("../../state/server"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    serverEnvironment: {
      ...actual.serverEnvironment,
      providerInstallState: () => "install-state",
      startProviderInstall: "start",
      cancelProviderInstall: "cancel",
    } as never,
  };
});
vi.mock("../../state/query", () => ({
  useEnvironmentQuery: () => ({ data: mocks.installation, error: null }),
}));
vi.mock("../../state/use-atom-command", () => ({
  useAtomCommand: (command: string) => (command === "start" ? mocks.start : mocks.cancel),
}));

import { CliSetupSection } from "./CliSetupSection";

const environmentId = EnvironmentId.make("friends-computer");
const instanceId = ProviderInstanceId.make("claudeAgent");
const driver = ProviderDriverKind.make("claudeAgent");
const provider: ServerProvider = {
  instanceId,
  driver,
  installed: false,
  enabled: false,
  version: null,
  status: "disabled",
  auth: { status: "unknown" },
  checkedAt: "2026-10-01T00:00:00Z",
  models: [],
  skills: [],
  slashCommands: [],
  setup: { canInstall: true, canAuthenticate: false },
};
const idle: ProviderInstallState = {
  driver,
  operationId: null,
  phase: "idle",
  downloadedBytes: 0,
  totalBytes: null,
  version: null,
  installedVersion: null,
  message: null,
  canRemove: false,
};
let container: HTMLElement;
function resetSetup() {
  vi.clearAllMocks();
  mocks.installation = idle;
  mocks.start.mockResolvedValue({ _tag: "Success", value: idle });
  mocks.cancel.mockResolvedValue({ _tag: "Success", value: idle });
}
function setupSection(readOnly = false) {
  return (
    <CliSetupSection
      environmentId={environmentId}
      environmentLabel="Friend’s computer"
      instanceId={instanceId}
      provider={provider}
      displayName="Claude"
      enabled={false}
      readOnly={readOnly}
    />
  );
}
function button(label: string) {
  const found = [...container.querySelectorAll("button")].find((element) =>
    element.textContent?.includes(label),
  );
  expect(found, label).toBeDefined();
  return found!;
}

it("keeps failed remote setup actionable and shows verified installation", async () => {
  resetSetup();
  await using screen = await render(setupSection());
  container = screen.container;
  expect(container.textContent).toContain("Friend’s computer");
  await act(async () => button("Install and enable Claude").click());
  expect(mocks.start).toHaveBeenCalledWith({ environmentId, input: { instanceId } });
  mocks.installation = {
    ...idle,
    operationId: "attempt-1",
    phase: "failed",
    message: "Check your internet connection and try again.",
  };
  await screen.rerender(setupSection());
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    "Check your internet connection",
  );
  await act(async () => button("Try setup again").click());
  expect(mocks.start).toHaveBeenCalledTimes(2);
  mocks.installation = {
    ...idle,
    operationId: "attempt-2",
    phase: "downloading",
    message: "Installing.",
  };
  await screen.rerender(setupSection());
  expect(container.textContent).toContain("Installing.");
  await act(async () => button("Cancel setup").click());
  expect(mocks.cancel).toHaveBeenCalledWith({
    environmentId,
    input: { instanceId, operationId: "attempt-2" },
  });
  mocks.installation = { ...idle, phase: "succeeded", installedVersion: "2.1.198" };
  await screen.rerender(setupSection());
  expect(container.textContent).toContain("Installed on Friend’s computer");
  expect(container.textContent).toContain("Connect your account");
});

it("prevents installation from a read-only connection", async () => {
  resetSetup();
  await using screen = await render(setupSection(true));
  container = screen.container;
  expect(button("Install and enable Claude").disabled).toBe(true);
  await act(async () => button("Install and enable Claude").click());
  expect(mocks.start).not.toHaveBeenCalled();
});

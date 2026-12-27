import { act, render } from "../../../test/render";

import { expect, it, vi } from "vite-plus/test";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";

vi.mock("~/lib/attachmentUploadQueue", () => ({
  useAttachmentUploadStore: (
    select: (state: { uploadsByImageId: Record<string, never> }) => unknown,
  ) => select({ uploadsByImageId: {} }),
  retryAttachmentUpload: vi.fn(),
}));
const mode = vi.hoisted(() => ({ simple: true }));
vi.mock("~/hooks/useSettings", () => ({
  useClientSettings: (selector: (settings: { simpleModeEnabled: boolean }) => unknown) =>
    selector({ simpleModeEnabled: mode.simple }),
}));
vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  Link: (({ children }: { children?: unknown }) => children) as never,
}));

import { DraftHeroSuggestions } from "./DraftHeroSuggestions";

let container: HTMLDivElement;
const onStart = vi.fn().mockResolvedValue(true);

function resetSetup() {
  onStart.mockClear();
  mode.simple = true;
  container = document.createElement("div");
  document.body.append(container);
}

function getButton(text: string) {
  const button = [...document.querySelectorAll("button")].findLast(
    (element) =>
      element.textContent?.trim() === text || element.querySelector("span")?.textContent === text,
  );
  if (!button) throw new Error(`Missing button: ${text}`);
  return button;
}

it("uses an accessible modal, focuses the review, and closes with Escape without sending", async () => {
  resetSetup();
  const target = DraftId.make("guided-dom-focus");
  useComposerDraftStore.getState().setPrompt(target, "Keep my draft");
  await using screen = await render(
    <DraftHeroSuggestions
      draftTarget={target}
      environmentId={EnvironmentId.make("guided-dom")}
      visible
      supportsAttachmentUploads
      disabledReason={null}
      submissionError={null}
      onAddFiles={async () => true}
      onRemoveAttachment={() => {}}
      onStart={onStart}
    />,
    { container },
  );
  expect(screen.container.isConnected).toBe(true);
  await act(async () => getButton("More tasks").click());
  const trigger = getButton("Find jobs for me");
  trigger.focus();
  await act(async () => trigger.click());
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  expect(dialog).not.toBeNull();
  expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe(
    "Find jobs for me",
  );
  expect(document.querySelector<HTMLLabelElement>('label[for="starter-work"]')?.control).toBe(
    document.getElementById("starter-work"),
  );
  await act(async () => getButton("Review Task").click());
  expect(document.activeElement?.textContent).toBe("Find jobs for me");
  await act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  expect(document.querySelector('[role="dialog"]:not([data-closed])')).toBeNull();
  expect(onStart).not.toHaveBeenCalled();
  expect(useComposerDraftStore.getState().getComposerDraft(target)?.prompt).toBe("Keep my draft");
});

it("shows compact guided tasks only while Simple Mode is on", async () => {
  resetSetup();
  const target = DraftId.make("guided-mode-toggle");
  // A new key forces React to remount: rerendering the identical element would
  // bail out and never re-read the mocked setting.
  const makeTask = (key: string) => (
    <DraftHeroSuggestions
      key={key}
      draftTarget={target}
      environmentId={EnvironmentId.make("guided-mode")}
      visible
      supportsAttachmentUploads
      disabledReason={null}
      submissionError={null}
      onAddFiles={async () => true}
      onRemoveAttachment={() => {}}
      onStart={onStart}
    />
  );
  mode.simple = true;
  await using screen = await render(makeTask("simple"), { container });
  expect(container.textContent).toContain("Understand a document");
  mode.simple = false;
  await screen.rerender(makeTask("plain"));
  expect(container.textContent).not.toContain("Understand a document");
  expect(container.querySelector("button")).toBeNull();
  mode.simple = true;
});

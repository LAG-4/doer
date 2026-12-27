import { mSource } from "gt-react";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { resolveConfirmDialogCopy } from "./components/ConfirmDialogHost";
import {
  confirmDialogsFor,
  requestConfirmDialog,
  requestConfirmDialogWithDontAskAgain,
  resetConfirmDialogForTests,
} from "./confirmDialog";

const main = confirmDialogsFor(globalThis.window);

function requireConfirmation(confirmation: Promise<boolean> | undefined): Promise<boolean> {
  if (!confirmation) {
    throw new Error("Expected a registered confirmation host.");
  }
  return confirmation;
}

describe("confirm dialog coordinator", () => {
  beforeEach(() => {
    resetConfirmDialogForTests();
  });

  it("serializes concurrent confirmations", async () => {
    const unregister = main.subscribe(() => {});
    const first = requireConfirmation(
      requestConfirmDialog("Delete the project?", { initialFocus: "confirm" }),
    );
    const second = requireConfirmation(requestConfirmDialog("Delete the worktree too?"));

    const firstQuestion = main.read();
    main.respond(firstQuestion, false);
    await expect(first).resolves.toBe(false);
    expect(main.read()).toEqual({
      status: "closing",
      message: "Delete the project?",
      variant: "default",
      initialFocus: "confirm",
      dontAskAgainLabel: null,
    });

    main.completeClose(main.read());
    main.respond(firstQuestion, true);
    expect(main.read()).toEqual({
      status: "confirming",
      message: "Delete the worktree too?",
      variant: "default",
      dontAskAgainLabel: null,
    });

    main.respond(main.read(), true);
    await expect(second).resolves.toBe(true);
    main.completeClose(main.read());
    expect(main.read()).toEqual({ status: "idle" });
    unregister();
  });

  it("returns the don't-ask-again checkbox only with a confirmed answer", async () => {
    const unregister = main.subscribe(() => {});
    const confirmed = requestConfirmDialogWithDontAskAgain("Delete this task?", {
      dontAskAgain: {},
    });
    const cancelled = requestConfirmDialogWithDontAskAgain("Delete this task?", {
      dontAskAgain: { label: "Never ask me" },
    });

    expect(main.read()).toMatchObject({ dontAskAgainLabel: "Don't ask again" });
    main.respond(main.read(), true, true);
    await expect(confirmed).resolves.toEqual({ confirmed: true, dontAskAgain: true });
    main.completeClose(main.read());

    expect(main.read()).toMatchObject({ dontAskAgainLabel: "Never ask me" });
    main.respond(main.read(), false, true);
    await expect(cancelled).resolves.toEqual({ confirmed: false, dontAskAgain: false });
    main.completeClose(main.read());
    unregister();
  });

  it("cancels every unanswered request in a closed window and leaves main alone", async () => {
    const view = {} as Window;
    const popout = confirmDialogsFor(view);
    const closeMain = main.subscribe(() => {});
    const closePopout = popout.subscribe(() => {});
    const keep = requireConfirmation(requestConfirmDialog("Continue?"));
    const first = requireConfirmation(requestConfirmDialog("Close terminal?", undefined, view));
    const second = requireConfirmation(requestConfirmDialog("Delete worktree?", undefined, view));
    closePopout();
    await expect(Promise.all([first, second])).resolves.toEqual([false, false]);
    expect(main.read()).toMatchObject({ status: "confirming", message: "Continue?" });
    main.respond(main.read(), true);
    await expect(keep).resolves.toBe(true);
    closeMain();
  });
});

describe("resolveConfirmDialogCopy", () => {
  it("does not split mid-URL on query-string question marks", () => {
    expect(resolveConfirmDialogCopy("Open https://example.com?foo=bar", mSource)).toEqual({
      title: "Confirm action",
      description: "Open https://example.com?foo=bar",
    });

    expect(
      resolveConfirmDialogCopy(
        "Open https://example.com?foo=bar? This opens in your browser.",
        mSource,
      ),
    ).toEqual({
      title: "Open https://example.com?foo=bar?",
      description: "This opens in your browser.",
    });

    expect(resolveConfirmDialogCopy("削除しますか？この操作は取り消せません。", mSource)).toEqual({
      title: "削除しますか？",
      description: "この操作は取り消せません。",
    });
  });
});

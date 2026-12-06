import { act, render } from "../../../test/render";
import { expect, it, vi } from "vite-plus/test";

import { HelpSupportSection } from "./HelpSupportSection";

function copyButton(container: HTMLElement): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((element) =>
    element.textContent?.includes("Copy summary"),
  );
  if (!found) throw new Error("Copy summary button was not rendered");
  return found as HTMLButtonElement;
}

function status(container: HTMLElement): string {
  return container.querySelector('[role="status"]')?.textContent ?? "";
}

it("links to fork issues, shows safe summary fields, and sends nothing by itself", async () => {
  await using screen = await render(<HelpSupportSection connection="Connected (1 computer)" />);
  const container = screen.container;
  const link = container.querySelector('a[href="https://github.com/LAG-4/doer/issues"]');
  expect(link).not.toBeNull();
  expect(container.textContent).not.toContain("discord");
  const preview = container.querySelector("pre")?.textContent ?? "";
  expect(preview).toContain("Doer support summary");
  expect(preview).toContain("Connected (1 computer)");
  expect(status(container)).toBe("");
});

it("announces copy success without any external transmission", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  using restoreClipboard = {
    [Symbol.dispose]() {
      if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
      else Reflect.deleteProperty(navigator, "clipboard");
    },
  };
  void restoreClipboard;
  await using screen = await render(<HelpSupportSection connection="Not connected" />);
  const container = screen.container;
  await act(async () => copyButton(container).click());
  expect(writeText).toHaveBeenCalledTimes(1);
  expect(writeText.mock.calls[0]?.[0]).toContain("Doer support summary");
  expect(status(container)).toContain("nothing was sent automatically");
});

it("announces copy failure accessibly", async () => {
  const writeText = vi.fn().mockRejectedValue(new Error("denied"));
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  using restoreClipboard = {
    [Symbol.dispose]() {
      if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
      else Reflect.deleteProperty(navigator, "clipboard");
    },
  };
  void restoreClipboard;
  await using screen = await render(<HelpSupportSection />);
  const container = screen.container;
  await act(async () => copyButton(container).click());
  expect(status(container)).toContain("Copy failed");
});

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MarkdownContent } from "./markdown";

describe("MarkdownContent external-link confirmation", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("mounts the confirmation dialog outside a transformed message row", () => {
    const view = render(
      <div data-testid="virtual-row" style={{ transform: "translateY(120px)" }}>
        <MarkdownContent content="[Open link](https://example.com)" />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open link" }));

    const dialog = document.querySelector<HTMLElement>('[data-streamdown="link-safety-modal"]');
    expect(dialog).not.toBeNull();
    if (!dialog) throw new Error("Expected the external-link confirmation dialog");
    expect(dialog.parentElement).toBe(document.body);
    expect(view.getByTestId("virtual-row").contains(dialog)).toBe(false);
  });

  it("opens the confirmed destination and closes the dialog", () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<MarkdownContent content="[Open link](https://example.com)" />);

    fireEvent.click(screen.getByRole("button", { name: "Open link" }));
    const dialog = document.querySelector<HTMLElement>('[data-streamdown="link-safety-modal"]');
    if (!dialog) throw new Error("Expected the external-link confirmation dialog");

    fireEvent.click(within(dialog).getByRole("button", { name: "Open link" }));

    expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noreferrer");
    expect(document.querySelector('[data-streamdown="link-safety-modal"]')).toBeNull();
  });
});

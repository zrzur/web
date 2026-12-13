// Proposal 0040: a channel in a window of its own, for the side screen. The
// desktop app opens its own window; the web a small browser window. The
// page in it knows it is a side window, so pop-ups stay with the main one.
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  sessionStorage.clear();
  delete (window as { native?: unknown }).native;
  window.history.replaceState(null, "", "/");
});

describe("isSideWindow", () => {
  it("is false for an ordinary page", async () => {
    const { isSideWindow } = await import("./sideWindow");
    expect(isSideWindow).toBe(false);
  });

  it("is true for ?window=side, and stays so after the page moves on", async () => {
    window.history.replaceState(null, "", "/channel/x?window=side");
    const first = await import("./sideWindow");
    expect(first.isSideWindow).toBe(true);
    // the app navigates away (the query is gone); a reload keeps it
    window.history.replaceState(null, "", "/app");
    vi.resetModules();
    const again = await import("./sideWindow");
    expect(again.isSideWindow).toBe(true);
  });
});

describe("openInWindow", () => {
  it("asks the desktop app when it can", async () => {
    const openWindow = vi.fn();
    (window as { native?: unknown }).native = { openWindow };
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const { openInWindow } = await import("./sideWindow");
    openInWindow("/server/a/channel/b");
    expect(openWindow).toHaveBeenCalledWith("/server/a/channel/b");
    expect(open).not.toHaveBeenCalled();
  });

  it("opens a small browser window on the web, marked as a side window", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const { openInWindow } = await import("./sideWindow");
    openInWindow("/server/a/channel/b");
    const [url, , features] = open.mock.calls[0];
    const address = new URL(String(url));
    expect(address.origin).toBe(window.location.origin);
    expect(address.pathname).toBe("/server/a/channel/b");
    expect(address.searchParams.get("window")).toBe("side");
    expect(features).toContain("popup");
    expect(features).toContain("noopener");
  });

  it("opens nothing for an address that is not one of the app's", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const { openInWindow } = await import("./sideWindow");
    openInWindow("//evil.example/x");
    openInWindow("https://evil.example/");
    expect(open).not.toHaveBeenCalled();
  });
});

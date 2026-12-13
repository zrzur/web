/**
 * A place of the app in a window of its own (proposal 0040): a channel on
 * the side screen beside a game.
 *
 * The desktop app opens it as a second window of its own; the web opens a
 * small browser window. Either way the page is told it is a side window
 * (`?window=side`, kept for this window only), so the main window alone
 * pops up notifications and plays their sounds.
 */
const KEY = "zrzur:side-window";

function readSideWindow(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get("window") === "side")
      sessionStorage.setItem(KEY, "1");
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** This page is a side window (fixed for its life) */
export const isSideWindow: boolean =
  typeof window !== "undefined" && readSideWindow();

/** Open one of the app's places (a path such as /server/…) in a new window */
export function openInWindow(path: string) {
  if (!/^\/(?!\/)/.test(path)) return;
  const desktop = (
    window as { native?: { openWindow?: (path: string) => void } }
  ).native;
  if (desktop?.openWindow) {
    desktop.openWindow(path);
    return;
  }
  const url = new URL(path, window.location.origin);
  url.searchParams.set("window", "side");
  window.open(url.toString(), "_blank", "popup,width=520,height=900,noopener");
}

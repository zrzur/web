/**
 * Whether the person is looking at this window: what decides that a message
 * on screen is read and that a notification is not needed.
 *
 * `document.hasFocus()` answers that in browsers and on Windows. The macOS
 * desktop app's web view (WKWebView) can answer false while its window is
 * in front (owner, 2026-12-06: read on the Mac, still unread on Windows;
 * no read mark ever left the Mac). There, a visible page that has not lost
 * focus since it last had it counts as focused.
 */
let blurred = false;
let listening = false;

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("blur", () => (blurred = true));
  window.addEventListener("focus", () => (blurred = false));
}

/** The answer, from what the page knows (exported for tests) */
export function focusedFrom(input: {
  hasFocus: boolean;
  visible: boolean;
  blurred: boolean;
  macApp: boolean;
}): boolean {
  if (input.hasFocus) return true;
  return input.macApp && input.visible && !input.blurred;
}

/** Whether this page runs in the macOS desktop app */
function macApp(): boolean {
  const native = (window as { native?: { platform?: unknown } }).native;
  const platform =
    typeof native?.platform === "function"
      ? (native.platform as () => unknown)()
      : native?.platform;
  return platform === "darwin";
}

/** Whether the person is looking at this window */
export function pageFocused(): boolean {
  if (typeof document === "undefined") return false;
  listen();
  return focusedFrom({
    hasFocus: document.hasFocus(),
    visible: document.visibilityState === "visible",
    blurred,
    macApp: macApp(),
  });
}

listen();

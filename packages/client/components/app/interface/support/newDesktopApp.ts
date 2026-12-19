/**
 * The hand-over from the old desktop app to the new one (release 27).
 *
 * The 26.x desktop apps (Tauri 26.3–26.5, Electron before them) are a
 * window around this web app and were built without an updater, so the
 * web app is the only thing that can tell their users that the new,
 * native Zrzur app is out. Those shells give the page `window.native` and
 * `window.desktopConfig` (the Tauri bridge, `desktop/src/bridge/index.ts`,
 * and the Electron preload before it). The native app draws its own screens
 * and never loads this web app (its players run with no bridge at all), so
 * a page with both objects is always an old shell; a browser has neither.
 */

/** Where the new app is downloaded */
export const NEW_DESKTOP_DOWNLOAD_URL = "https://zrzur.com/download";

/** A closed offer stays away this long */
export const NEW_DESKTOP_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** First version of the desktop app that is the native app */
const NATIVE_MAJOR = 27;

const STORAGE_KEY = "zrzur:newDesktopOffer:closedAt";

/** What an old desktop shell puts on `window` (only the parts read here) */
export type ShellWindow = {
  native?: {
    versions?: { desktop?: () => unknown };
  };
  desktopConfig?: unknown;
};

type Store = Pick<Storage, "getItem" | "setItem">;

/**
 * Whether this page runs inside an old (26.x or earlier) desktop app.
 * A shell that says it is 27 or newer is not told about itself.
 */
export function inOldDesktopApp(win: ShellWindow | undefined): boolean {
  if (!win?.native || !win.desktopConfig) return false;
  let version = "";
  try {
    version = String(win.native.versions?.desktop?.() ?? "");
  } catch {
    // an old shell that cannot say its version is still an old shell
  }
  const major = Number.parseInt(version.split(".")[0] ?? "", 10);
  return !(Number.isFinite(major) && major >= NATIVE_MAJOR);
}

function storage(): Store | undefined {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

/** Whether the offer may show now: not within a week of being closed */
export function newDesktopOfferDue(
  now: number,
  store: Store | undefined = storage(),
): boolean {
  let closedAt = Number.NaN;
  try {
    closedAt = Number(store?.getItem(STORAGE_KEY) ?? Number.NaN);
  } catch {
    // storage blocked: offer it
  }
  if (!Number.isFinite(closedAt)) return true;
  // a clock set back makes a time in the future: that counts as long ago
  return closedAt > now || now - closedAt >= NEW_DESKTOP_SNOOZE_MS;
}

/** The offer was closed or used: not again for a week */
export function snoozeNewDesktopOffer(
  now: number,
  store: Store | undefined = storage(),
): void {
  try {
    store?.setItem(STORAGE_KEY, String(now));
  } catch {
    // storage blocked or full: shown again next start
  }
}

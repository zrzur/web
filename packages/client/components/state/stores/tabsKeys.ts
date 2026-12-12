/**
 * In-app tabs (P7-19): which key press is a tab command.
 *
 * Two sets. The shortcuts screen's `tab_…` shortcuts work everywhere and
 * can be changed (keymap.ts: Alt+Shift+T, W, ←, →, P, \, O, X; on a Mac
 * Command+Control). On top of them the desktop app takes the browser-like
 * keys below, which a browser keeps for its own tabs.
 *
 * Desktop keys (Ctrl is Command on a Mac, except for Tab):
 * - Ctrl+T new tab (opens the quick switcher), Ctrl+W close the tab
 * - Ctrl+Tab / Ctrl+Shift+Tab next / previous, wrapping around
 * - Ctrl+1 … Ctrl+9 a tab by its position (Discord: Ctrl+Shift+1–9, but
 *   Zrzur already has Ctrl+Shift+3, 4, 5, 6, 8 and 9, and the desktop app's
 *   talk-from-other-apps key is Ctrl+Shift+<talk key>)
 * - Ctrl+Shift+P pin or unpin the tab
 * - Ctrl+Shift+T the last closed tab back
 * On a Mac, Command+W stays "close window" (the system's menu takes it
 * before the page).
 */

import type { Platform, ShortcutId } from "../../keybinds/keymap";

export type TabKey =
  | { type: "new" }
  | { type: "close" }
  | { type: "pin" }
  | { type: "cycle"; step: 1 | -1 }
  | { type: "position"; index: number }
  | { type: "split" }
  | { type: "split_focus" }
  | { type: "swap" }
  | { type: "reopen" }
  | { type: "duplicate" };

/**
 * The tab command of a shortcut on the shortcuts screen (`tab_…`, in the
 * browser and the desktop app alike; each one can be changed there)
 */
export function tabShortcut(id: ShortcutId): TabKey | undefined {
  switch (id) {
    case "tab_new":
      return { type: "new" };
    case "tab_close":
      return { type: "close" };
    case "tab_pin":
      return { type: "pin" };
    case "tab_next":
      return { type: "cycle", step: 1 };
    case "tab_previous":
      return { type: "cycle", step: -1 };
    case "tab_split":
      return { type: "split" };
    case "tab_split_focus":
      return { type: "split_focus" };
    case "tab_swap":
      return { type: "swap" };
    case "tab_reopen":
      return { type: "reopen" };
    case "tab_duplicate":
      return { type: "duplicate" };
  }
}

type KeyLike = Pick<
  KeyboardEvent,
  "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey"
> & { isComposing?: boolean; keyCode?: number };

/**
 * The tab command a key press means, if any
 * @param native Whether this is the desktop app
 */
export function tabKeyFor(
  event: KeyLike,
  platform: Platform,
  native: boolean,
): TabKey | undefined {
  if (!native || event.isComposing || event.keyCode === 229) return;
  if (event.altKey) return;
  const mac = platform === "mac";

  // Ctrl+Tab on every system (Command+Tab switches apps on a Mac)
  if (event.code === "Tab" && event.ctrlKey && !event.metaKey)
    return { type: "cycle", step: event.shiftKey ? -1 : 1 };

  const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey;
  if (!mod || (!mac && event.metaKey)) return;

  if (!event.shiftKey) {
    if (event.code === "KeyT") return { type: "new" };
    if (event.code === "KeyW" && !mac) return { type: "close" };
    const digit = /^Digit([1-9])$/.exec(event.code);
    if (digit) return { type: "position", index: Number(digit[1]) - 1 };
    return;
  }
  if (event.code === "KeyP") return { type: "pin" };
  // Ctrl+Shift+T, as in browsers: the last closed tab back
  if (event.code === "KeyT") return { type: "reopen" };
}

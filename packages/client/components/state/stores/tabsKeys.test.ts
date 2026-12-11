import { describe, expect, it } from "vitest";

import { defaultTable, keyOf } from "../../keybinds/keymap";
import { tabKeyFor, tabShortcut } from "./tabsKeys";

const key = (code: string, mods: Partial<KeyboardEvent> = {}) => ({
  code,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe("tab keys", () => {
  it("are never taken in the browser", () => {
    for (const event of [
      key("KeyT", { ctrlKey: true }),
      key("KeyW", { ctrlKey: true }),
      key("Tab", { ctrlKey: true }),
      key("Digit1", { ctrlKey: true }),
      key("KeyP", { ctrlKey: true, shiftKey: true }),
    ])
      expect(tabKeyFor(event, "windows", false)).toBeUndefined();
  });

  it("windows / linux desktop", () => {
    const c = { ctrlKey: true };
    expect(tabKeyFor(key("KeyT", c), "windows", true)).toEqual({ type: "new" });
    expect(tabKeyFor(key("KeyW", c), "linux", true)).toEqual({
      type: "close",
    });
    expect(tabKeyFor(key("Tab", c), "windows", true)).toEqual({
      type: "cycle",
      step: 1,
    });
    expect(
      tabKeyFor(key("Tab", { ctrlKey: true, shiftKey: true }), "windows", true),
    ).toEqual({ type: "cycle", step: -1 });
    expect(tabKeyFor(key("Digit3", c), "windows", true)).toEqual({
      type: "position",
      index: 2,
    });
    expect(
      tabKeyFor(
        key("KeyP", { ctrlKey: true, shiftKey: true }),
        "windows",
        true,
      ),
    ).toEqual({ type: "pin" });
  });

  it("leaves other keys alone", () => {
    expect(tabKeyFor(key("Digit0", { ctrlKey: true }), "windows", true)).toBe(
      undefined,
    );
    // Zrzur's own Ctrl+Shift+<digit> shortcuts stay
    expect(
      tabKeyFor(
        key("Digit4", { ctrlKey: true, shiftKey: true }),
        "windows",
        true,
      ),
    ).toBeUndefined();
    expect(
      tabKeyFor(key("KeyT", { ctrlKey: true, altKey: true }), "linux", true),
    ).toBeUndefined();
    expect(tabKeyFor(key("KeyT"), "windows", true)).toBeUndefined();
    expect(
      tabKeyFor(
        { ...key("KeyT", { ctrlKey: true }), isComposing: true },
        "windows",
        true,
      ),
    ).toBeUndefined();
  });

  it("mac: Command, Control+Tab, and Command+W left to the system", () => {
    expect(tabKeyFor(key("KeyT", { metaKey: true }), "mac", true)).toEqual({
      type: "new",
    });
    expect(tabKeyFor(key("KeyT", { ctrlKey: true }), "mac", true)).toBe(
      undefined,
    );
    expect(tabKeyFor(key("KeyW", { metaKey: true }), "mac", true)).toBe(
      undefined,
    );
    expect(tabKeyFor(key("Tab", { ctrlKey: true }), "mac", true)).toEqual({
      type: "cycle",
      step: 1,
    });
    expect(tabKeyFor(key("Digit9", { metaKey: true }), "mac", true)).toEqual({
      type: "position",
      index: 8,
    });
  });
});

describe("tabs: shortcuts screen", () => {
  it("maps each tab shortcut to its command", () => {
    expect(tabShortcut("tab_new")).toEqual({ type: "new" });
    expect(tabShortcut("tab_close")).toEqual({ type: "close" });
    expect(tabShortcut("tab_next")).toEqual({ type: "cycle", step: 1 });
    expect(tabShortcut("tab_previous")).toEqual({ type: "cycle", step: -1 });
    expect(tabShortcut("tab_pin")).toEqual({ type: "pin" });
    expect(tabShortcut("tab_split")).toEqual({ type: "split" });
    expect(tabShortcut("tab_split_focus")).toEqual({ type: "split_focus" });
    expect(tabShortcut("tab_swap")).toEqual({ type: "swap" });
    expect(tabShortcut("tab_reopen")).toEqual({ type: "reopen" });
    expect(tabShortcut("tab_duplicate")).toEqual({ type: "duplicate" });
    expect(tabShortcut("toggle_mute")).toBeUndefined();
  });

  it("has defaults that work in a browser on every system", () => {
    for (const sys of ["windows", "linux", "mac"] as const) {
      const map = defaultTable(sys);
      for (const id of [
        "tab_new",
        "tab_close",
        "tab_next",
        "tab_previous",
        "tab_pin",
        "tab_split",
        "tab_split_focus",
        "tab_swap",
        "tab_reopen",
        "tab_duplicate",
      ] as const) {
        const combo = map.byId[id];
        // never a browser's own tab keys
        expect(!!combo.mod && !combo.ctrl && !combo.alt && !combo.shift).toBe(
          false,
        );
        // its own keys, shared with no other shortcut
        expect(map.byCombo.get(keyOf(combo, sys))).toBe(id);
      }
    }
  });
});

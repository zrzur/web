import { describe, expect, it } from "vitest";

import { focusedFrom } from "./pageFocus";

describe("focusedFrom", () => {
  const base = { hasFocus: false, visible: true, blurred: false };

  it("believes the browser when it says the page has focus", () => {
    expect(focusedFrom({ ...base, hasFocus: true, macApp: false })).toBe(true);
  });

  it("keeps the browser's no everywhere but the Mac app", () => {
    expect(focusedFrom({ ...base, macApp: false })).toBe(false);
  });

  it("counts a visible Mac app window that never lost focus as focused", () => {
    expect(focusedFrom({ ...base, macApp: true })).toBe(true);
  });

  it("does not count a Mac app window that lost focus or is hidden", () => {
    expect(focusedFrom({ ...base, blurred: true, macApp: true })).toBe(false);
    expect(focusedFrom({ ...base, visible: false, macApp: true })).toBe(false);
  });
});

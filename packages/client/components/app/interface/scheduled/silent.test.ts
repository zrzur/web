import { describe, expect, it } from "vitest";

import { SILENT_FLAG, flagsFor, takeSilentPrefix } from "./silent";

describe("@silent", () => {
  it("is taken off and makes the message silent", () => {
    expect(takeSilentPrefix("@silent good night")).toEqual({
      content: "good night",
      silent: true,
    });
    expect(takeSilentPrefix("@SILENT\nline")).toEqual({
      content: "line",
      silent: true,
    });
    expect(takeSilentPrefix("@silent")).toEqual({ content: "", silent: true });
  });

  it("only at the start, and only the whole word", () => {
    expect(takeSilentPrefix("hi @silent").silent).toBe(false);
    expect(takeSilentPrefix("@silently").silent).toBe(false);
    expect(takeSilentPrefix(" @silent x").silent).toBe(false);
    expect(takeSilentPrefix(undefined)).toEqual({ content: "", silent: false });
  });

  it("sets SuppressNotifications (bit 1)", () => {
    expect(SILENT_FLAG).toBe(2);
    expect(flagsFor(true)).toBe(2);
    expect(flagsFor(false)).toBeUndefined();
  });
});

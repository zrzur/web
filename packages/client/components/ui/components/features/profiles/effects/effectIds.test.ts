import { describe, expect, it } from "vitest";

import {
  EFFECT_DURATION_MS,
  EFFECT_LONGEST_MS,
  effectPlayMs,
} from "./effectIds";

describe("effectPlayMs", () => {
  it("plays a file for its own length", () => {
    // owner, 2026-11-29: an 8 s effect was cut off after 4 s
    expect(effectPlayMs(8000)).toBe(8000);
    expect(effectPlayMs(2500)).toBe(2500);
  });

  it("keeps within the longest any rank may upload", () => {
    expect(effectPlayMs(600_000)).toBe(EFFECT_LONGEST_MS);
  });

  it("plays the base length when the file says nothing", () => {
    expect(effectPlayMs(undefined)).toBe(EFFECT_DURATION_MS);
    expect(effectPlayMs(Number.NaN)).toBe(EFFECT_DURATION_MS);
  });
});

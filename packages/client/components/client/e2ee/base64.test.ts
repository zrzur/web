import { describe, expect, it } from "vitest";

import { fromBase64, fromBase64Url, toBase64, toBase64Url } from "./base64";

describe("base64", () => {
  it("round-trips any bytes, large ones too", () => {
    for (const size of [0, 1, 2, 3, 31, 32, 33, 70_000]) {
      const bytes = new Uint8Array(size).map((_, i) => (i * 37 + 11) & 0xff);
      expect(fromBase64(toBase64(bytes))).toEqual(bytes);
      expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
    }
  });

  it("matches the standard encodings", () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xbf, 0x01]);
    expect(toBase64(bytes)).toBe("+/+/AQ==");
    expect(toBase64Url(bytes)).toBe("-_-_AQ");
  });
});

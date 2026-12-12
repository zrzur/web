import { describe, expect, it } from "vitest";

import { confirmPositions } from "./encryptionWords";

describe("confirmPositions", () => {
  it("picks three different positions, in order", () => {
    for (const random of [
      [0, 0, 0],
      [11, 11, 11],
      [4294967295, 7, 12],
      [5, 5, 5],
    ]) {
      const picked = confirmPositions(random);
      expect(picked).toHaveLength(3);
      expect(new Set(picked).size).toBe(3);
      expect([...picked].sort((a, b) => a - b)).toEqual(picked);
      for (const p of picked) expect(p >= 0 && p < 12).toBe(true);
    }
  });
});

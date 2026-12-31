import { describe, expect, it } from "vitest";

import { bestGrid, othersRows } from "./tileGrid";

describe("the tiles of a call", () => {
  it("take the largest grid", () => {
    // two people in a tall call: one above the other
    const tall = bestGrid(2, 1040, 860);
    expect(tall.columns).toBe(1);
    expect(tall.width).toBeCloseTo((((860 - 8) / 2) * 16) / 9, 0);
    // a wide, low place: side by side
    expect(bestGrid(2, 1600, 400).columns).toBe(2);
    expect(bestGrid(4, 1000, 563).columns).toBe(2);
    expect(bestGrid(1, 800, 450).columns).toBe(1);
  });

  it("stand four in a row under a large one", () => {
    for (const [w, h] of [
      [1180, 850],
      [700, 850],
      [1900, 900],
      [480, 400],
    ])
      for (let n = 1; n <= 16; n++) {
        const rows = othersRows(n, w, h);
        expect(rows.row).toBeLessThanOrEqual(w + 1);
        expect(rows.height).toBeLessThan(h * 0.6);
      }
    // the fifth goes beneath; of nine some wait for the wheel
    const one = othersRows(4, 1180, 850).height;
    expect(othersRows(5, 1180, 850).height).toBeGreaterThan(one);
    expect(othersRows(9, 1180, 850).height).toBeGreaterThan(
      othersRows(8, 1180, 850).height,
    );
  });
});

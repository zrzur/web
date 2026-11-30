import { describe, expect, it } from "vitest";

import { type PackItem, packWall } from "./pack";

/** the rows each column ends at once everything is placed */
function bottoms(items: PackItem[], cols: number, step = 3) {
  const heights = new Array<number>(cols).fill(0);
  packWall(items, cols, step).forEach((spot, i) => {
    const span = items[i].span === "full" ? cols : (items[i].span as number);
    for (let c = spot.col; c < spot.col + span; c++)
      heights[c] = spot.row + items[i].rows;
  });
  return heights;
}

describe("packWall", () => {
  it("puts each tile in the lowest column", () => {
    const spots = packWall(
      [
        { span: 3, rows: 30 },
        { span: 3, rows: 10 },
        { span: 3, rows: 20 },
        { span: 3, rows: 5 },
      ],
      6,
      3,
    );
    // two lanes: 30 | 10, then the 20 goes on the short one, then the 5
    // goes on the first lane, now the lower (30 against 10 + 20 = 30: tie,
    // nearest the start)
    expect(spots).toEqual([
      { col: 0, row: 0 },
      { col: 3, row: 0 },
      { col: 3, row: 10 },
      { col: 0, row: 30 },
    ]);
  });

  it("starts tiles only on whole tile widths", () => {
    const spots = packWall(
      [
        { span: 3, rows: 10 },
        { span: 3, rows: 10 },
      ],
      12,
      3,
    );
    expect(spots.map((s) => s.col)).toEqual([0, 3]);
  });

  it("puts a wide tile where its columns are most even", () => {
    // lanes end at 40, 10, 12, 40: the wide tile takes the middle pair
    const spots = packWall(
      [
        { span: 3, rows: 40 },
        { span: 3, rows: 10 },
        { span: 3, rows: 12 },
        { span: 3, rows: 40 },
        { span: 6, rows: 20 },
      ],
      12,
      3,
    );
    expect(spots[4]).toEqual({ col: 3, row: 12 });
  });

  it("runs a full-width band under everything above it", () => {
    const spots = packWall(
      [
        { span: 3, rows: 10 },
        { span: 3, rows: 25 },
        { span: "full", rows: 30 },
      ],
      6,
      3,
    );
    expect(spots[2]).toMatchObject({ col: 0, row: 25 });
  });

  it("lets the next tiles level the wall before a band", () => {
    const spots = packWall(
      [
        { span: 3, rows: 10 },
        { span: 3, rows: 25 },
        { span: "full", rows: 30 },
        { span: 3, rows: 14 },
      ],
      6,
      3,
    );
    // the tile after the band fills the short column above it
    expect(spots[3]).toEqual({ col: 0, row: 10 });
    expect(spots[2]).toMatchObject({ col: 0, row: 25 });
  });

  it("does not hold a band back for ever", () => {
    const items: PackItem[] = [
      { span: 3, rows: 100 },
      { span: "full", rows: 30 },
      ...Array.from({ length: 20 }, () => ({ span: 3, rows: 1 })),
    ];
    const spots = packWall(items, 6, 3);
    // placed after at most BAND_WAIT (12) tiles moved up past it
    const under = spots.slice(2).filter((s) => s.row > spots[1].row).length;
    expect(under).toBeGreaterThanOrEqual(20 - 12);
  });

  it("leaves no column far behind on a wall of mixed tiles", () => {
    const items: PackItem[] = Array.from({ length: 40 }, (_, i) => ({
      span: i % 9 === 4 ? 6 : 3,
      rows: 12 + ((i * 7) % 23),
    }));
    const ends = bottoms(items, 12);
    // the lanes end within one tile's height of each other
    expect(Math.max(...ends) - Math.min(...ends)).toBeLessThanOrEqual(35);
  });

  it("treats a tile as wide as the wall as a band", () => {
    const spots = packWall(
      [
        { span: 3, rows: 20 },
        { span: 6, rows: 40 },
        { span: 3, rows: 18 },
      ],
      6,
      3,
    );
    // the small tile after it fills the empty lane first
    expect(spots[2]).toEqual({ col: 3, row: 0 });
    expect(spots[1]).toMatchObject({ col: 0, row: 20 });
  });

  it("keeps a tile wider than the wall inside it", () => {
    expect(packWall([{ span: 12, rows: 5 }], 6)[0]).toMatchObject({
      col: 0,
      row: 0,
    });
  });

  it("keeps every tile in its column when one above grows", () => {
    const items: PackItem[] = Array.from({ length: 30 }, (_, i) => ({
      span: 3,
      rows: 10 + ((i * 11) % 17),
    }));
    const first = packWall(items, 12, 3);
    // a picture loads late: the first tile is much taller now
    const grown = items.map((item, i) =>
      i === 0 ? { ...item, rows: item.rows + 60 } : item,
    );
    const hints = first.map((spot) => ({ col: spot.col, after: spot.after }));
    const again = packWall(grown, 12, 3, hints);
    expect(again.map((s) => s.col)).toEqual(first.map((s) => s.col));
    // and only its own column moved down
    again.forEach((spot, i) => {
      if (spot.col !== first[0].col) expect(spot.row).toBe(first[i].row);
    });
  });

  it("keeps a band where it went in the order", () => {
    const items: PackItem[] = [
      { span: 3, rows: 10 },
      { span: 3, rows: 25 },
      { span: "full", rows: 30 },
      { span: 3, rows: 14 },
    ];
    const first = packWall(items, 6, 3);
    expect(first[2].after).toBe(3);
    const again = packWall(
      items,
      6,
      3,
      first.map((spot) => ({ col: spot.col, after: spot.after })),
    );
    expect(again).toEqual(first);
  });

  it("drops a kept column the wall no longer has", () => {
    const spots = packWall([{ span: 3, rows: 10 }], 6, 3, [{ col: 9 }]);
    expect(spots[0].col).toBe(0);
  });
});

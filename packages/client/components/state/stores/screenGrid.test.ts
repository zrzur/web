import { describe, expect, it } from "vitest";

import {
  type Spot,
  CHIPS,
  add,
  fold,
  giveHalf,
  grow,
  leastWidth,
  lineMoves,
  places,
  put,
  remove,
  resizeCell,
  resizeRow,
  rowsOf,
  shape,
  split,
  spotAt,
  step,
  tidy,
} from "./screenGrid";
import {
  type Part,
  type PartKind,
  MAX_CELLS,
  MAX_PARTS,
  MAX_ROWS,
  makePart,
  wideOf,
} from "./screenPart";

const list = (...kinds: PartKind[]) => kinds.map((kind) => makePart(kind, 25));
/** "here,clock|members": rows by |, parts by , */
const drawn = (parts: Part[]) =>
  rowsOf(parts)
    .map((row) => row.cells.map((part) => part.kind).join(","))
    .join("|");
const box = (parts: Part[], id: string, w: number, h: number, rtl = false) =>
  places(parts, w, h, rtl).parts.get(id)!;
const whole = (parts: Part[]) =>
  rowsOf(parts).reduce((sum, row) => sum + row.size, 0);

// The same tests as the desktop app's (ui/screen_parts/grid.rs)
describe("the grid of the tall arrangement", () => {
  it("a part goes beside and back to its own row", () => {
    const p = list("here", "clock", "members");
    let r = put(p, p[1].id, { row: 1, cell: 0 });
    expect(drawn(r)).toBe("here|clock,members");
    expect([r[1].wide, r[2].wide]).toEqual([50, 50]);
    r = put(r, p[1].id, { row: 0 });
    expect(drawn(r)).toBe("clock|here|members");
    expect(r.every((x) => !x.beside && wideOf(x) === 100)).toBe(true);
    expect(put(p, "nope", { row: 0 })).toBe(p);
  });

  it("steps with the keyboard", () => {
    const p = list("here", "clock", "members");
    const id = p[1].id;
    expect(drawn(step(p, id, "up", 1000))).toBe("clock|here|members");
    expect(drawn(step(p, id, "down", 1000))).toBe("here|members|clock");
    const r = step(p, id, "start", 1000);
    expect(drawn(r)).toBe("here,clock|members");
    expect(drawn(step(r, id, "start", 1000))).toBe("clock,here|members");
    expect(drawn(step(r, id, "down", 1000))).toBe("here|clock|members");
    expect(drawn(step(p, id, "end", 1000))).toBe("here|clock,members");
    // no room beside in a narrow window; nothing over the first row
    expect(step(p, id, "start", 300)).toBe(p);
    expect(step(p, p[0].id, "up", 1000)).toBe(p);
  });

  it("adds and removes", () => {
    let p = list("here");
    const { parts: r, id } = add(p, "clock", undefined, 1000)!;
    expect(drawn(r)).toBe("here|clock");
    expect(r[1].size).toBeLessThan(r[0].size);
    p = remove(r, id);
    expect(drawn(p)).toBe("here");
    // where I am never goes
    expect(remove(r, r[0].id)).toBe(r);
    const after = (kind: PartKind, width: number) =>
      drawn(add(r, kind, undefined, width)!.parts);
    expect(after("chips", 1000)).toBe("chips|here|clock");
    // widgets about as high pair up where there is room for two
    expect(after("shortcuts", 1000)).toBe("here|clock,shortcuts");
    expect(after("shortcuts", 500)).toBe("here|clock|shortcuts");
    expect(after("chats", 1000)).toBe("here|clock|chats");
    // rows first, then beside, then full
    p = list("here");
    for (;;) {
      const next = add(p, "clock", undefined, 1000);
      if (!next) break;
      p = next.parts;
    }
    expect(p).toHaveLength(MAX_PARTS);
    expect(rowsOf(p).length).toBeLessThanOrEqual(MAX_ROWS);
  });

  it("lines keep both sides", () => {
    const p = list("here", "members", "call");
    const r = resizeRow(p, 0, 5000, 1016);
    for (const rect of places(r, 800, 1016).parts.values())
      expect(rect.h).toBeGreaterThanOrEqual(119);
    expect(whole(r)).toBeCloseTo(whole(p));
    // the last row has no line under it
    expect(resizeRow(p, 2, 10, 1000)).toBe(p);
    // 100 px are 100 px
    const before = box(p, p[0].id, 800, 1016).h;
    const after = box(resizeRow(p, 0, 100, 1016), p[0].id, 800, 1016).h;
    expect(after - before).toBeCloseTo(100);
  });

  it("a line beside a folded row moves the next one", () => {
    const p = list("here", "members", "call");
    p[1].folded = true;
    const r = resizeRow(p, 0, 100, 1000);
    expect(r[0].size).toBeGreaterThan(p[0].size);
    expect(r[2].size).toBeLessThan(p[2].size);
    expect(r[1].size).toBe(p[1].size);
    expect(lineMoves(rowsOf(p), 0)).toBe(true);
    expect(lineMoves(rowsOf([{ ...p[0], folded: true }, p[2]]), 0)).toBe(false);
  });

  it("widths resize and mirror", () => {
    const two = list("here", "clock");
    const p = put(two, two[1].id, { row: 0, cell: 1 });
    let r = resizeCell(p, 0, 0, 100, 1008);
    expect(box(r, p[0].id, 1008, 500).w).toBeCloseTo(600);
    // Arabic: the first part starts on the right
    expect(box(r, p[0].id, 1008, 500, true).x).toBeCloseTo(408);
    expect(box(r, p[1].id, 1008, 500, true).x).toBeCloseTo(0);
    r = resizeCell(p, 0, 0, 9000, 1008);
    expect(box(r, p[1].id, 1008, 500).w).toBeCloseTo(leastWidth("clock"));
  });

  it("places fill the box even when small", () => {
    const p = list("chips", "here", "clock", "members", "events");
    for (const h of [1800, 950, 420, 90]) {
      const all = [...places(p, 700, h).parts.values()];
      expect(all.every((rect) => rect.h >= 0 && rect.w === 700)).toBe(true);
      const last = all.at(-1)!;
      if (h > 400) expect(last.y + last.h).toBeCloseTo(h, 0);
    }
    expect(box(p, p[0].id, 700, 900).h).toBe(CHIPS);
  });

  it("the pointer finds the spot", () => {
    const p = list("here", "members", "clock");
    const id = p[2].id;
    const here = box(p, p[0].id, 1000, 1000);
    const at = (x: number, y: number, rtl = false): Spot | undefined =>
      spotAt(p, id, x, y, 1000, 1000, rtl);
    const middle = here.y + here.h / 2;
    expect(at(500, here.y + 5)).toEqual({ row: 0 });
    expect(at(500, here.y + here.h - 5)).toEqual({ row: 1 });
    expect(at(100, middle)).toEqual({ row: 0, cell: 0 });
    expect(at(900, middle)).toEqual({ row: 0, cell: 1 });
    expect(at(900, middle, true)).toEqual({ row: 0, cell: 0 });
    // over itself: nothing; below everything: the end
    expect(at(500, 990)).toBeUndefined();
    expect(at(500, 1200)).toEqual({ row: 2 });
    // a narrow window has no beside
    expect(spotAt(p, id, 100, here.y + here.h * 0.4, 300, 1000)).toEqual({
      row: 0,
    });
  });

  it("a row folds whole", () => {
    const two = list("here", "clock");
    const p = put(two, two[1].id, { row: 0, cell: 1 });
    const folded = fold(p, p[1].id);
    expect(folded.every((part) => part.folded)).toBe(true);
    expect(fold(folded, p[0].id).some((part) => part.folded)).toBe(false);
  });

  it("a broken list is tidied", () => {
    const p = list("clock", "here", "friends", "events", "voice", "chats");
    for (const part of p) part.beside = true;
    p[2].wide = NaN;
    p[3].size = -4;
    const t = tidy(p);
    expect(t[0].beside).toBeFalsy();
    expect(rowsOf(t).every((row) => row.cells.length <= MAX_CELLS)).toBe(true);
    expect(whole(t)).toBeCloseTo(100);
    expect(t.every((x) => Number.isFinite(wideOf(x)) && wideOf(x) > 0)).toBe(
      true,
    );
  });

  // only on the web
  it("resizes a part with the keyboard, splits it, gives it half", () => {
    const p = list("here", "members", "clock");
    const taller = grow(p, p[0].id, 0, 40, 1000, 1000);
    expect(taller[0].size).toBeGreaterThan(p[0].size);
    // the last row pulls its upper line
    const last = grow(p, p[2].id, 0, 40, 1000, 1000);
    expect(last[2].size).toBeGreaterThan(p[2].size);
    const two = split(p, p[1].id);
    expect(drawn(two)).toBe("here|members|members|clock");
    expect(two[1].size).toBe(two[2].size);
    const half = giveHalf(p, p[2].id);
    expect(half[2].size).toBe(50);
    expect(shape(half)).toBe(shape(p));
    expect(shape(put(p, p[2].id, { row: 0 }))).not.toBe(shape(p));
  });
});

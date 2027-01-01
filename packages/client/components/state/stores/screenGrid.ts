/**
 * The logic of the tall arrangement, with no drawing in it: parts in rows
 * from top to bottom, one to four beside each other in a row. Moving,
 * adding, removing, resizing, where a carried part would go, and the place
 * of everything in a box of a given size.
 *
 * The same rules as the desktop app (ui/screen_parts/grid.rs); change both.
 */
import {
  type Part,
  type PartKind,
  MAX_CELLS,
  MAX_PARTS,
  MAX_ROWS,
  MIN_PARTS,
  MIN_SHARE,
  makePart,
  wideOf,
} from "./screenPart";

/** Between two rows and between two parts of a row */
export const GAP = 8;
/** A folded row: its bar */
export const BAR = 30;
/** The channels in one line */
export const CHIPS = 48;

/** The smallest divisor, so nothing is divided by zero */
const TINY = Number.MIN_VALUE;

export type Rect = { x: number; y: number; w: number; h: number };

const has = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export type Row = { size: number; cells: Part[] };

const WIDGETS = new Set<PartKind>([
  "clock",
  "picture",
  "shortcuts",
  "voice",
  "friends",
  "events",
  "chats",
]);

/** The small parts of a phone's home screen, drawn without a bar */
export const isWidget = (kind: PartKind) => WIDGETS.has(kind);

export const rowFolded = (row: Row) => !!row.cells[0]?.folded;

/** The height of a row that is as high as what it shows, whatever the window */
export function fixedHeight(row: Row): number | undefined {
  if (rowFolded(row)) return BAR;
  if (row.cells.every((part) => part.kind === "chips")) return CHIPS;
  return undefined;
}

const flexes = (row: Row) => fixedHeight(row) === undefined;

export function leastHeight(kind: PartKind): number {
  if (kind === "chips") return CHIPS;
  if (kind === "clock" || kind === "shortcuts") return 64;
  if (isWidget(kind)) return 88;
  // the call's stage: a picture and its buttons
  if (kind === "stage") return 240;
  return 120;
}

const rowLeast = (row: Row) =>
  Math.max(0, ...row.cells.map((part) => leastHeight(part.kind)));

/** The narrowest it may be beside another */
export function leastWidth(kind: PartKind): number {
  if (isWidget(kind)) return 160;
  // the row of call buttons
  if (kind === "stage" || kind === "call") return 380;
  return 260;
}

/** How high a new part starts (of 100) */
export function firstSize(kind: PartKind): number {
  if (kind === "chips") return 5;
  if (kind === "clock" || kind === "shortcuts") return 8;
  return isWidget(kind) ? 15 : 30;
}

const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);

export function rowsOf(parts: Part[]): Row[] {
  const out: Row[] = [];
  for (const part of parts) {
    const last = out.at(-1);
    if (last && part.beside) last.cells.push({ ...part });
    else out.push({ size: part.size, cells: [{ ...part }] });
  }
  return out;
}

/**
 * Back to the saved list: the row's height and fold on each of its parts,
 * the widths of a row adding up to 100
 */
export function flat(rows: Row[]): Part[] {
  return rows.flatMap((row) => {
    const folded = rowFolded(row);
    const total = Math.max(sum(row.cells.map(wideOf)), TINY);
    return row.cells.map((part, index) => {
      // (what a part is without is left out of the saved form)
      const { beside: _b, wide: _w, folded: _f, ...rest } = part;
      const wide = (wideOf(part) / total) * 100;
      return {
        ...rest,
        size: row.size,
        ...(folded ? { folded } : {}),
        ...(index > 0 ? { beside: true } : {}),
        ...(wide === 100 ? {} : { wide }),
      };
    });
  });
}

function find(
  rows: Row[],
  id: string,
): { row: number; cell: number } | undefined {
  for (let row = 0; row < rows.length; row++) {
    const cell = rows[row].cells.findIndex((part) => part.id === id);
    if (cell >= 0) return { row, cell };
  }
  return undefined;
}

/** Takes a part out; its row goes when it was alone in it */
function take(rows: Row[], id: string): Part | undefined {
  const at = find(rows, id);
  if (!at) return undefined;
  const [part] = rows[at.row].cells.splice(at.cell, 1);
  if (!rows[at.row].cells.length) rows.splice(at.row, 1);
  return part;
}

/**
 * Where a part goes, counted in the rows without it: a row of its own
 * before row `row` (no `cell`), or beside what stands in it
 */
export type Spot = { row: number; cell?: number };

export const sameSpot = (a?: Spot, b?: Spot) =>
  a?.row === b?.row && a?.cell === b?.cell;

/** Whether one more part may stand in the row */
function hasRoom(row: Row, kind: PartKind, width: number): boolean {
  const n = row.cells.length + 1;
  return (
    n <= MAX_CELLS &&
    kind !== "chips" &&
    row.cells.every((part) => part.kind !== "chips") &&
    sum(row.cells.map((part) => leastWidth(part.kind))) +
      leastWidth(kind) +
      GAP * (n - 1) <=
      width
  );
}

function insert(rows: Row[], part: Part, spot: Spot) {
  const row = spot.cell === undefined ? undefined : rows[spot.row];
  if (row) {
    row.cells.splice(Math.min(spot.cell!, row.cells.length), 0, {
      ...part,
      // as wide as the others are on average
      wide: sum(row.cells.map(wideOf)) / Math.max(row.cells.length, 1),
      folded: rowFolded(row),
    });
    return;
  }
  rows.splice(Math.min(spot.row, rows.length), 0, {
    size: part.size,
    cells: [{ ...part, wide: 100 }],
  });
}

/** The part with `id` at `spot` */
export function put(parts: Part[], id: string, spot: Spot): Part[] {
  const rows = rowsOf(parts);
  const part = take(rows, id);
  if (!part) return parts;
  if (spot.cell === undefined && rows.length >= MAX_ROWS) return parts;
  insert(rows, part, spot);
  return flat(rows);
}

/**
 * A new part under the others (beside the last ones when the rows are all
 * taken); nothing when there is no place left
 */
export function add(
  parts: Part[],
  kind: PartKind,
  path: string | undefined,
  width: number,
): { parts: Part[]; id: string } | undefined {
  if (parts.length >= MAX_PARTS) return undefined;
  const rows = rowsOf(parts);
  const part = makePart(kind, firstSize(kind), path);
  // widgets pair up in the last row, as they do on a phone, where there is
  // room for two and they are about as high
  const last = rows.at(-1);
  const only = last?.cells.length === 1 ? last.cells[0] : undefined;
  const pair =
    !!only &&
    isWidget(kind) &&
    isWidget(only.kind) &&
    !only.folded &&
    firstSize(only.kind) === part.size &&
    width >= 720;
  let spot: Spot;
  if (pair) spot = { row: rows.length - 1, cell: 1 };
  else if (rows.length < MAX_ROWS)
    // the channels in one line belong over everything
    spot = { row: kind === "chips" ? 0 : rows.length };
  else {
    const row = rows.findLastIndex((entry) => hasRoom(entry, kind, width));
    if (row < 0) return undefined;
    spot = { row, cell: rows[row].cells.length };
  }
  // its share comes from all the others alike
  if (spot.cell === undefined) {
    const others = rows.filter(flexes);
    const total = sum(others.map((row) => row.size));
    if (total > 0)
      for (const row of others)
        row.size = (row.size / total) * (100 - part.size);
  }
  insert(rows, part, spot);
  return { parts: flat(rows), id: part.id };
}

/** The part's row in two: a new part under it with half its height */
export function split(
  parts: Part[],
  id: string,
  kind: PartKind = "members",
  path?: string,
): Part[] {
  const rows = rowsOf(parts);
  const at = find(rows, id);
  if (!at || parts.length >= MAX_PARTS || rows.length >= MAX_ROWS) return parts;
  const half = rows[at.row].size / 2;
  rows[at.row].size = half;
  for (const part of rows[at.row].cells) part.folded = false;
  insert(rows, makePart(kind === "here" ? "members" : kind, half, path), {
    row: at.row + 1,
  });
  return flat(rows);
}

/** The order and the rows, without the sizes */
export const shape = (parts: Part[]) =>
  parts.map((part) => `${part.beside ? "+" : "|"}${part.id}`).join("");

/** Without the part; "where I am" always stays */
export function remove(parts: Part[], id: string): Part[] {
  if (
    parts.length <= MIN_PARTS ||
    parts.some((part) => part.id === id && part.kind === "here")
  )
    return parts;
  const rows = rowsOf(parts);
  const at = find(rows, id);
  if (!at) return parts;
  const gone = rows[at.row];
  const alone = gone.cells.length === 1 && flexes(gone);
  take(rows, id);
  // the height of a row that goes is given to the one before it
  if (alone) {
    const heir =
      rows.slice(0, at.row).findLast(flexes) ?? rows.slice(at.row).find(flexes);
    if (heir) heir.size += gone.size;
  }
  return flat(rows);
}

/** A row folds as a whole */
export function fold(parts: Part[], id: string): Part[] {
  const rows = rowsOf(parts);
  const at = find(rows, id);
  if (at) {
    const on = !rowFolded(rows[at.row]);
    for (const part of rows[at.row].cells) part.folded = on;
  }
  return flat(rows);
}

/** `start` is towards the start of the line (left in English, right in Arabic) */
export type Dir = "up" | "down" | "start" | "end";

/**
 * One step with the keyboard. Up and down: out of a shared row into one of
 * its own, else past the next row. Start and end: past the neighbour, or
 * into the row above (start) or below (end) when it stands alone.
 */
export function step(
  parts: Part[],
  id: string,
  dir: Dir,
  width: number,
): Part[] {
  const rows = rowsOf(parts);
  const at = find(rows, id);
  if (!at) return parts;
  const { row, cell } = at;
  const n = rows[row].cells.length;
  const kind = rows[row].cells[cell].kind;
  const alone = n === 1;
  let spot: Spot | undefined;
  if (dir === "up")
    spot = !alone ? { row } : row > 0 ? { row: row - 1 } : undefined;
  else if (dir === "down")
    spot = !alone || row + 1 < rows.length ? { row: row + 1 } : undefined;
  else if (dir === "start") {
    if (cell > 0) spot = { row, cell: cell - 1 };
    else if (alone && row > 0 && hasRoom(rows[row - 1], kind, width))
      spot = { row: row - 1, cell: rows[row - 1].cells.length };
  } else if (cell + 1 < n) spot = { row, cell: cell + 1 };
  // the row below is the one at `row` once this part is out
  else if (
    alone &&
    row + 1 < rows.length &&
    hasRoom(rows[row + 1], kind, width)
  )
    spot = { row, cell: 0 };
  return spot ? put(parts, id, spot) : parts;
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/**
 * The line under row `index` moved by `dy` pixels in a box `height` high:
 * the nearest rows that can change on both sides give and take
 */
export function resizeRow(
  parts: Part[],
  index: number,
  dy: number,
  height: number,
): Part[] {
  const rows = rowsOf(parts);
  if (index + 1 >= rows.length) return parts;
  const a = rows.slice(0, index + 1).findLast(flexes);
  const b = rows.slice(index + 1).find(flexes);
  if (!a || !b) return parts;
  const room = Math.max(flexible(rows, height), 1);
  const total = Math.max(sum(rows.filter(flexes).map((row) => row.size)), TINY);
  const share = (px: number) => (px / room) * total;
  const both = a.size + b.size;
  const leastA = Math.min(share(rowLeast(a)), both / 2);
  const leastB = Math.min(share(rowLeast(b)), both / 2);
  a.size = clamp(a.size + share(dy), leastA, both - leastB);
  b.size = both - a.size;
  return flat(rows);
}

/** The line after part `cell` of row `row` moved by `dx` towards the end */
export function resizeCell(
  parts: Part[],
  row: number,
  cell: number,
  dx: number,
  width: number,
): Part[] {
  const rows = rowsOf(parts);
  const cells = rows[row]?.cells;
  if (!cells || cell + 1 >= cells.length) return parts;
  const room = Math.max(width - GAP * (cells.length - 1), 1);
  const total = Math.max(sum(cells.map(wideOf)), TINY);
  const share = (px: number) => (px / room) * total;
  const [a, b] = [cells[cell], cells[cell + 1]];
  const both = wideOf(a) + wideOf(b);
  const least = (part: Part) =>
    Math.min(share(leastWidth(part.kind)), both / 2);
  const next = clamp(wideOf(a) + share(dx), least(a), both - least(b));
  a.wide = next;
  b.wide = both - next;
  return flat(rows);
}

/**
 * The keyboard's resize of a part: its lower line (the upper one for the
 * last row), its end line (the start one for the last of a row)
 */
export function grow(
  parts: Part[],
  id: string,
  dx: number,
  dy: number,
  width: number,
  height: number,
): Part[] {
  const rows = rowsOf(parts);
  const at = find(rows, id);
  if (!at) return parts;
  const { row, cell } = at;
  let next = parts;
  if (dy) {
    if (row + 1 < rows.length) next = resizeRow(next, row, dy, height);
    else if (row > 0) next = resizeRow(next, row - 1, -dy, height);
  }
  if (dx) {
    if (cell + 1 < rows[row].cells.length)
      next = resizeCell(next, row, cell, dx, width);
    else if (cell > 0) next = resizeCell(next, row, cell - 1, -dx, width);
  }
  return next;
}

/**
 * The part's row unfolded and as high as all the others together (a video
 * in half the window, not in a strip)
 */
export function giveHalf(parts: Part[], id: string): Part[] {
  const rows = rowsOf(parts);
  const at = find(rows, id);
  if (!at) return parts;
  const own = rows[at.row];
  for (const part of own.cells) part.folded = false;
  const others = rows.filter((row) => row !== own && flexes(row));
  own.size = Math.max(own.size, sum(others.map((row) => row.size)));
  return flat(rows);
}

/** The height the rows that can change share */
const flexible = (rows: Row[], height: number) =>
  height -
  sum(rows.map((row) => fixedHeight(row) ?? 0)) -
  GAP * Math.max(rows.length - 1, 0);

/**
 * `room` handed out by weight, nobody under their least (when all the
 * leasts together do not fit, they shrink alike)
 */
function shareOut(
  room: number,
  wants: { weight: number; least: number }[],
): number[] {
  const least = sum(wants.map((want) => want.least));
  if (least >= room) {
    const k = least > 0 ? Math.max(room, 0) / least : 0;
    return wants.map((want) => want.least * k);
  }
  const held = wants.map(() => false);
  for (;;) {
    const left = room - sum(wants.map((want, i) => (held[i] ? want.least : 0)));
    const total = Math.max(
      sum(wants.map((want, i) => (held[i] ? 0 : want.weight))),
      TINY,
    );
    const sizes = wants.map((want, i) =>
      held[i] ? want.least : (want.weight / total) * left,
    );
    const short = sizes.flatMap((size, i) =>
      !held[i] && size < wants[i].least ? [i] : [],
    );
    if (!short.length) return sizes;
    for (const i of short) held[i] = true;
  }
}

/** Everything's place in a box of `w` by `h` */
export type Places = {
  parts: Map<string, Rect>;
  /** the line under row n */
  rows: { row: number; rect: Rect }[];
  /** the line after part `cell` of row `row` */
  cells: { row: number; cell: number; rect: Rect }[];
};

/**
 * The places, `x` from the left. With `rtl` false `x` counts from the side
 * the line starts on, which is how the app places them (inset-inline-start).
 */
export function places(
  parts: Part[],
  w: number,
  h: number,
  rtl = false,
): Places {
  const rows = rowsOf(parts);
  const out: Places = { parts: new Map(), rows: [], cells: [] };
  const heights = shareOut(
    flexible(rows, h),
    rows.filter(flexes).map((row) => ({
      weight: Math.max(row.size, 0),
      least: rowLeast(row),
    })),
  );
  const turn = (x: number, width: number) => (rtl ? w - x - width : x);
  let y = 0;
  rows.forEach((row, ri) => {
    const height = fixedHeight(row) ?? heights.shift() ?? 0;
    const n = row.cells.length;
    const widths = shareOut(
      w - GAP * (n - 1),
      row.cells.map((part) => ({
        weight: Math.max(wideOf(part), 0),
        least: leastWidth(part.kind),
      })),
    );
    let x = 0;
    row.cells.forEach((part, ci) => {
      const width = widths[ci];
      out.parts.set(part.id, { x: turn(x, width), y, w: width, h: height });
      x += width;
      if (ci + 1 < n) {
        out.cells.push({
          row: ri,
          cell: ci,
          rect: { x: turn(x, GAP), y, w: GAP, h: height },
        });
        x += GAP;
      }
    });
    y += height;
    if (ri + 1 < rows.length) {
      out.rows.push({ row: ri, rect: { x: 0, y, w, h: GAP } });
      y += GAP;
    }
  });
  return out;
}

/** Whether the line under row `row` has anything to change on both sides */
export const lineMoves = (rows: Row[], row: number) =>
  rows.slice(0, row + 1).some(flexes) && rows.slice(row + 1).some(flexes);

/**
 * Where the carried part would go with the pointer at `x`, `y`: near the
 * upper or lower edge of a row, a row of its own there; in its middle,
 * beside what stands in it. Nothing: over its own place, nothing changes.
 */
export function spotAt(
  parts: Part[],
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  rtl = false,
): Spot | undefined {
  const now = places(parts, w, h, rtl).parts;
  const own = now.get(id);
  const kind = parts.find((part) => part.id === id)?.kind;
  if (!own || !kind || has(own, x, y)) return undefined;
  // the rows without the carried part, each with its box as drawn now
  const rest = rowsOf(parts)
    .map((row) => ({
      row: { ...row, cells: row.cells.filter((part) => part.id !== id) },
      rect: now.get(row.cells[0].id)!,
    }))
    .filter((entry) => entry.row.cells.length);
  const i = rest.findIndex(({ rect }) => y < rect.y + rect.h + GAP / 2);
  if (i < 0) return { row: rest.length };
  const { row, rect } = rest[i];
  const edge = Math.min(rect.h * 0.3, 90);
  const fromTop = y - rect.y;
  if (!hasRoom(row, kind, w)) return { row: fromTop < rect.h / 2 ? i : i + 1 };
  if (fromTop < edge) return { row: i };
  if (fromTop > rect.h - edge) return { row: i + 1 };
  const cell = row.cells.filter((part) => {
    const box = now.get(part.id)!;
    const middle = box.x + box.w / 2;
    return rtl ? x < middle : x > middle;
  }).length;
  return { row: i, cell };
}

/**
 * The rules of a saved list about rows: the first part starts one, no row
 * over MAX_CELLS, no more than MAX_ROWS, widths and heights sound
 */
export function tidy(input: Part[]): Part[] {
  let cells = 0;
  let count = 0;
  const sound = (value: number | undefined, other: number) =>
    typeof value === "number" && Number.isFinite(value) && value > 0
      ? value
      : other;
  const parts = input.map((entry) => {
    const part = {
      ...entry,
      wide: sound(entry.wide, 100),
      size: sound(entry.size, 1),
    };
    if (!count || !part.beside || cells >= MAX_CELLS) {
      part.beside = false;
      cells = 0;
      count++;
    }
    cells++;
    return part;
  });
  const rows = rowsOf(parts);
  while (rows.length > MAX_ROWS) {
    const i = rows.findLastIndex((row) =>
      row.cells.every((part) => part.kind !== "here"),
    );
    if (i < 0) break;
    rows.splice(i, 1);
  }
  const whole = () => Math.max(sum(rows.map((row) => row.size)), TINY);
  for (let pass = 0; pass < 2; pass++) {
    const total = whole();
    for (const row of rows)
      row.size = Math.max((row.size / total) * 100, MIN_SHARE);
  }
  const total = whole();
  for (const row of rows) row.size = (row.size / total) * 100;
  return flat(rows);
}

/**
 * The wall's layout: a masonry that puts every tile in the shortest column.
 *
 * CSS grid with `dense` placed tiles by their order alone, so a tile two
 * columns wide, or the full-width colour band, left holes beside the
 * shorter columns (owner, 2026-11-30: "fix the wall gaps"). Here each tile
 * goes where the wall is lowest, and a wide one where the columns it covers
 * are most even, so the wall stays closed.
 */

/** One piece of the wall: its width in grid columns and its height in rows */
export type PackItem = {
  /** columns it covers; "full" for a band across the whole wall */
  span: number | "full";
  rows: number;
};

/**
 * Where a piece goes: 0-based column and row. A band also says after which
 * piece it went in (its own index when it went in at once).
 */
export type PackSpot = { col: number; row: number; after?: number };

/**
 * What an earlier layout decided for a piece, kept so the wall stays still:
 * a tile keeps its column and a band its place in the order. Only the rows
 * change when a tile above grows (a picture loads), never the columns.
 */
export type PackHint = { col?: number; after?: number };

/** How uneven (in rows of 10 px) the columns may be under a band: 60 px */
const LEVEL_ROWS = 6;
/** How many tiles may move up past a band to level the wall under it */
const BAND_WAIT = 12;

/**
 * Place every piece, in order, where the wall is lowest.
 *
 * A full-width band starts under the tallest column, so the shorter ones
 * would end in holes above it. It waits instead: the tiles after it fill the
 * short columns first (up to BAND_WAIT of them), and it goes in once the
 * columns are level.
 * @param items the pieces, in the wall's order
 * @param cols the grid's column count
 * @param step the column a tile may start on is a multiple of this (the
 *   tiles' own width), so tiles line up like bricks
 * @param hints earlier decisions to keep, by piece (see PackHint)
 * @param level how uneven the columns may be under a band, in the items'
 *   own unit (rows by default; the live wall works in pixels)
 */
export function packWall(
  items: PackItem[],
  cols: number,
  step = 1,
  hints: (PackHint | undefined)[] = [],
  level = LEVEL_ROWS,
): PackSpot[] {
  const heights = new Array<number>(cols).fill(0);
  const spots: PackSpot[] = new Array(items.length);
  const spread = () => Math.max(...heights) - Math.min(...heights);
  const spanOfItem = (item: PackItem) =>
    item.span === "full" ? cols : Math.max(1, Math.min(cols, item.span));
  const isBand = (item: PackItem) => item.span === "full" || item.span >= cols;

  const place = (i: number, after?: number) => {
    const item = items[i];
    const span = spanOfItem(item);
    const stride = span % step === 0 && cols % step === 0 ? step : 1;
    const top = (c: number) => {
      let high = 0;
      for (let k = c; k < c + span; k++) high = Math.max(high, heights[k]);
      return high;
    };
    let col = 0;
    let row = Infinity;
    const kept = hints[i]?.col;
    if (
      kept !== undefined &&
      kept >= 0 &&
      kept + span <= cols &&
      kept % stride === 0
    ) {
      col = kept;
      row = top(kept);
    } else {
      for (let c = 0; c + span <= cols; c += stride) {
        const here = top(c);
        // the lowest place; on a tie the one nearest the start
        if (here < row) {
          row = here;
          col = c;
        }
      }
    }
    for (let c = col; c < col + span; c++) heights[c] = row + item.rows;
    spots[i] = after === undefined ? { col, row } : { col, row, after };
  };

  /** bands waiting for the wall under them to level */
  let waiting: { index: number; until?: number; waited: number }[] = [];
  const release = (after: number, all = false) => {
    const go = waiting.filter(
      (band) =>
        all ||
        (band.until !== undefined
          ? band.until <= after
          : spread() <= level || band.waited >= BAND_WAIT),
    );
    if (!go.length) return;
    waiting = waiting.filter((band) => !go.includes(band));
    for (const band of go) place(band.index, after);
  };

  items.forEach((item, i) => {
    if (isBand(item)) {
      const until = hints[i]?.after;
      if (until === i || (until === undefined && spread() <= level))
        place(i, i);
      else waiting.push({ index: i, until, waited: 0 });
      return;
    }
    place(i);
    for (const band of waiting) band.waited++;
    release(i);
  });
  release(items.length - 1, true);
  return spots;
}

/** "span 3" → 3, anything else → undefined */
function spanOf(value: string) {
  const match = /span\s+(\d+)/.exec(value);
  return match ? Number(match[1]) : undefined;
}

/** A fixed piece's row step and gap, as the grid in Wall.tsx spells them */
const ROW_PX = 2;
const GAP_PX = 8;

/** What the wall knows of a piece, so it reads the page once per piece */
type Known = {
  /** the grid's column count these were read at */
  cols: number;
  span: number | "full";
  /** the height its styles give it (px); undefined: as tall as its content */
  fixed?: number;
  /** its content's height in px, from the ResizeObserver */
  height?: number;
  /** what was written last, so only a change is written again */
  written?: string;
  /**
   * Kept once the piece has been on screen: its column (a tile) or the piece
   * it follows (a band), so what someone has seen never jumps across
   */
  kept?: { col: number; after?: Element };
  /** where the last layout put it: column, and top in px */
  spot?: PackSpot;
};

/** How far below the window a piece still counts as seen: one screen */
const SEEN_MARGIN = 1;
/** How uneven the columns may be under a band, in px */
const LEVEL_PX = 60;

/**
 * Lay out a grid's children as a masonry, and again whenever a tile changes
 * size (a picture loads), tiles come or go, or the wall changes width.
 * A child with `data-fit` is as tall as its content; any other is as tall as
 * the rows its styles give it.
 *
 * The grid's styles still say how many columns the wall has (container
 * queries) and how wide each piece is; the pieces themselves are placed
 * absolutely, each at its own spot. The browser's grid placed thousands of
 * 2 px rows and took 25 to 50 ms for a wall of 500 tiles whenever they
 * moved; a moved piece here is one transform.
 *
 * Built for long walls: each piece's styles are read once (again only when
 * the column count changes), heights come from the ResizeObserver instead of
 * being measured, a layout writes only the pieces that move, and what has
 * been on screen keeps its column (see PackHint).
 * @returns stop watching
 */
export function watchWall(grid: HTMLElement) {
  let frame = 0;
  // a piece is hidden until it has its place (the styles in Wall.tsx)
  grid.setAttribute("data-packed", "");
  const still = () =>
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cols = 0;
  const known = new WeakMap<Element, Known>();

  /** what has been on screen keeps its column and its place in the order */
  const keep = (piece: Known, children: Element[]) => {
    if (piece.kept || !piece.spot) return;
    const after = piece.spot.after;
    piece.kept = {
      col: piece.spot.col,
      after: after === undefined ? undefined : children[after],
    };
  };

  /** the line under which a piece has not been seen yet, in grid px */
  const seenLine = () =>
    (1 + SEEN_MARGIN) * window.innerHeight - grid.getBoundingClientRect().top;

  /** on scroll: what comes into view now counts as seen (no layout) */
  let marking = 0;
  const mark = () => {
    marking = 0;
    const children = [...grid.children];
    const line = seenLine();
    for (const el of children) {
      const piece = known.get(el);
      if (piece?.spot && !piece.kept && piece.spot.row < line)
        keep(piece, children);
    }
  };
  const onScroll = () => {
    if (!marking) marking = requestAnimationFrame(mark);
  };
  // found on the first layout: when watching starts, the grid is not in
  // the page yet
  let scroller: HTMLElement | Window | undefined;
  const listen = () => {
    if (scroller || !grid.isConnected) return;
    scroller = grid.closest<HTMLElement>("[data-designs-scroll]") ?? window;
    scroller.addEventListener("scroll", onScroll, { passive: true });
  };

  /** the span and height its styles give a piece */
  const read = (el: HTMLElement): Known => {
    const style = getComputedStyle(el);
    const full = style.gridColumnStart === "1" && style.gridColumnEnd === "-1";
    const span =
      spanOf(style.gridColumnStart) ?? spanOf(style.gridColumnEnd) ?? 1;
    const fit = el.hasAttribute("data-fit");
    const rows = spanOf(style.gridRowStart) ?? spanOf(style.gridRowEnd) ?? 1;
    return {
      cols,
      span: full ? "full" : span,
      fixed: fit ? undefined : rows * (ROW_PX + GAP_PX) - GAP_PX,
      height: fit ? known.get(el)?.height : undefined,
    };
  };

  const layout = () => {
    frame = 0;
    // a wall kept hidden (another kind is shown) has no box: it is laid
    // out when it is shown again, its size watcher says when
    if (!grid.getClientRects().length) return;
    listen();
    const children = [...grid.children] as HTMLElement[];
    const style = getComputedStyle(grid);
    const tracks = style.gridTemplateColumns.split(" ").filter(Boolean);
    if (!tracks.length) return;
    cols = tracks.length;
    const track = parseFloat(tracks[0]) || 0;
    const gap = parseFloat(style.columnGap) || GAP_PX;
    const rtl = style.direction === "rtl";
    const wide = grid.clientWidth;
    if (!children.length) {
      grid.style.height = "";
      return;
    }

    // every style read first, then the writes: one style pass for the
    // whole wall, not one per piece
    const fresh: HTMLElement[] = [];
    const pieces = children.map((el) => {
      let piece = known.get(el);
      // new, or the wall has another column count (a span may differ)
      if (!piece || piece.cols !== cols) {
        const height = piece?.height;
        piece = read(el);
        known.set(el, piece);
        if (piece.fixed === undefined) piece.height = height;
        fresh.push(el);
      }
      return piece;
    });
    for (const el of fresh) {
      // placed by us from now on, at the top corner of the wall
      el.style.position = "absolute";
      el.style.top = "0";
      // the physical left: a right-to-left page is mirrored in the x we give
      el.style.left = "0";
      el.style.margin = "0";
    }

    const widthOf = (piece: Known) => {
      const span = piece.span === "full" ? cols : Math.min(piece.span, cols);
      return span * track + (span - 1) * gap;
    };

    // a new piece is drawn at its width first, then measured once
    let unmeasured = false;
    pieces.forEach((piece, i) => {
      if (piece.fixed !== undefined || piece.height !== undefined) return;
      children[i].style.width = `${widthOf(piece)}px`;
      unmeasured = true;
    });
    if (unmeasured)
      pieces.forEach((piece, i) => {
        if (piece.fixed === undefined && piece.height === undefined)
          piece.height = children[i].getBoundingClientRect().height;
      });

    // every piece takes its height and the gap under it
    const items = pieces.map(
      (piece): PackItem => ({
        span: piece.span,
        rows: (piece.fixed ?? piece.height ?? 0) + gap,
      }),
    );

    // tiles line up on the width of the narrowest one
    let step = Infinity;
    for (const item of items)
      if (typeof item.span === "number") step = Math.min(step, item.span);
    if (step === Infinity) step = 1;

    // what was on screen keeps its place; the rest is laid out afresh
    const index = new Map<Element, number>();
    children.forEach((el, i) => index.set(el, i));
    const hints = pieces.map((piece): PackHint | undefined => {
      if (!piece.kept) return undefined;
      const after = piece.kept.after ? index.get(piece.kept.after) : undefined;
      return { col: piece.kept.col, after };
    });

    const line = seenLine();
    let bottom = 0;
    // a wall drawn anew (another kind, a first page) appears as it is; only
    // tiles joining a wall already there (Show more, a new design) come in
    // softly. A fade on every tile at every kind looked like a reload
    const joining = children.some((el) => el.hasAttribute("data-placed"));
    packWall(items, cols, step, hints, LEVEL_PX).forEach((spot, i) => {
      const el = children[i];
      const piece = pieces[i];
      piece.spot = spot;
      if (spot.row < line) keep(piece, children);
      const width = widthOf(piece);
      const left = spot.col * (track + gap);
      // transforms are not mirrored: in a right-to-left page the first
      // column is on the right
      const x = rtl ? wide - left - width : left;
      bottom = Math.max(bottom, spot.row + items[i].rows - gap);
      const written = `${x}|${spot.row}|${width}|${piece.fixed ?? ""}`;
      if (piece.written === written) return;
      piece.written = written;
      el.style.width = `${width}px`;
      if (piece.fixed !== undefined) el.style.height = `${piece.fixed}px`;
      el.style.transform = `translate(${x}px, ${spot.row}px)`;
      // shown once it has its place, coming in softly the first time
      if (!el.hasAttribute("data-placed")) {
        el.setAttribute("data-placed", "");
        if (joining && !still())
          el.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 160,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
          });
      }
    });
    grid.style.height = `${Math.ceil(bottom)}px`;
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(layout);
  };

  // a tile's height changes (a picture loads, a card is drawn), and the
  // wall's width (the columns and every tile's width with them)
  let width = 0;
  const sizes = new ResizeObserver((entries) => {
    let changed = false;
    for (const entry of entries) {
      if (entry.target === grid) {
        const now = entry.contentRect.width;
        if (now !== width) {
          width = now;
          changed = true;
        }
        continue;
      }
      const piece = known.get(entry.target);
      if (!piece || piece.fixed !== undefined) continue;
      const height =
        entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      if (height === piece.height) continue;
      piece.height = height;
      changed = true;
    }
    if (changed) schedule();
  });
  sizes.observe(grid);
  const watch = (el: Element) => sizes.observe(el);
  [...grid.children].forEach(watch);

  // tiles come with Show more, live designs and a new filter
  const list = new MutationObserver((changes) => {
    for (const change of changes) {
      change.addedNodes.forEach((node) => {
        if (node instanceof Element) watch(node);
      });
      change.removedNodes.forEach((node) => {
        if (node instanceof Element) sizes.unobserve(node);
      });
    }
    // at once, before the browser paints: a new kind's tiles were drawn
    // for a frame where the grid alone put them, then jumped to their
    // places, and the whole wall seemed to reload (owner, 2026-11-30)
    cancelAnimationFrame(frame);
    layout();
  });
  list.observe(grid, { childList: true });

  // the first layout as soon as the wall is in the page, before it is
  // painted: a new kind's wall waited a frame with its tiles hidden
  schedule();
  queueMicrotask(() => {
    if (!grid.isConnected) return;
    cancelAnimationFrame(frame);
    frame = 0;
    layout();
  });
  return () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(marking);
    scroller?.removeEventListener("scroll", onScroll);
    sizes.disconnect();
    list.disconnect();
  };
}

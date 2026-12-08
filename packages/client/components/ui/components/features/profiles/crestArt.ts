/**
 * The drawn emblems of team crests, flat (version 3, 2026-12-08): plain
 * glyphs in the spirit of a small icon set, one solid silhouette in the
 * crest's glyph colour on its flat frame, with a few cuts that let the
 * frame show through (an eye, a d-pad, the fuller of a blade). No outline,
 * rim, gradient, glass or shadow. Drawn on a 48 grid (about 4..44) so each
 * reads from its silhouette at 16 px.
 *
 * Four collections: Arena (gaming), Sky (the starling's sky), Levant (our
 * home) and Beasts (side profiles facing dexter, the viewer's left, as in
 * heraldry). Ids must not clash with the badge glyphs of the Classic
 * collection, as both share a crest's `symbol`.
 *
 * Paths are absolute (M L C Q A Z). `sym` draws the right half of a
 * symmetric shape from the middle line and closes it with its mirror.
 */

export type Emblem = {
  /** the silhouette, in the glyph colour; its pieces join */
  body: string;
  /** holes through the silhouette (a lantern's hoop) */
  holes?: string;
  /** shapes cut out of the silhouette: the frame shows through */
  cuts?: string;
  /** lines cut out of the silhouette, `w` wide */
  cutLines?: { d: string; w: number }[];
  /** shapes laid back on top of the cuts, in the glyph colour */
  over?: string;
  /** thin lines in the glyph colour outside the silhouette (a bowstring) */
  lines?: { d: string; w: number }[];
};

/* ---------- path helpers ---------- */

type Seg = { c: string; n: number[] };
const ARITY: Record<string, number> = { M: 2, L: 2, C: 6, Q: 4, A: 7, Z: 0 };
const fmt = (n: number) => `${+n.toFixed(2)}`;

function parse(d: string): Seg[] {
  const out: Seg[] = [];
  const re = /([MLCQAZ])|(-?(?:\d+\.?\d*|\.\d+))/g;
  let raw: Seg | undefined;
  const flush = () => {
    if (!raw) return;
    if (raw.c === "Z") out.push({ c: "Z", n: [] });
    const k = ARITY[raw.c];
    for (let i = 0; k && i < raw.n.length; i += k)
      out.push({
        c: i > 0 && raw.c === "M" ? "L" : raw.c,
        n: raw.n.slice(i, i + k),
      });
  };
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    if (m[1]) {
      flush();
      raw = { c: m[1], n: [] };
    } else raw!.n.push(+m[2]);
  }
  flush();
  return out;
}

const print = (segs: Seg[]) =>
  segs.map((s) => s.c + s.n.map(fmt).join(" ")).join("");

/** Moves every point of a path; `flip` turns arcs round (for mirrors) */
function mapPath(
  d: string,
  fn: (x: number, y: number) => [number, number],
  flip = false,
  /** how much arc radii grow */
  k = 1,
): string {
  return print(
    parse(d).map(({ c, n }) => {
      if (c === "A") {
        const [x, y] = fn(n[5], n[6]);
        return {
          c,
          n: [n[0] * k, n[1] * k, n[2], n[3], flip ? 1 - n[4] : n[4], x, y],
        };
      }
      const m: number[] = [];
      for (let i = 0; i + 1 < n.length; i += 2) m.push(...fn(n[i], n[i + 1]));
      return { c, n: m };
    }),
  );
}

/** The mirror image across the middle line */
const mirror = (d: string) => mapPath(d, (x, y) => [48 - x, y], true);

/** Turned by `deg` degrees about a point */
const turn = (d: string, deg: number, cx = 24, cy = 24) => {
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return mapPath(d, (x, y) => [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ]);
};

/** Moved by dx, dy */
const move = (d: string, dx: number, dy: number) =>
  mapPath(d, (x, y) => [x + dx, y + dy]);

/** Scaled about a point */
const grow = (d: string, s: number, cx = 24, cy = 24) =>
  mapPath(d, (x, y) => [cx + (x - cx) * s, cy + (y - cy) * s], false, s);

/** The segments after a path's start, walked backwards */
function backwards(segs: Seg[]): Seg[] {
  let p = segs[0].n;
  const steps: { s: Seg; from: number[] }[] = [];
  for (const s of segs.slice(1)) {
    steps.push({ s, from: p });
    p = s.n.slice(-2);
  }
  return steps.reverse().map(({ s: { c, n }, from }) => {
    if (c === "C") return { c, n: [n[2], n[3], n[0], n[1], ...from] };
    if (c === "Q") return { c, n: [n[0], n[1], ...from] };
    if (c === "A") return { c, n: [n[0], n[1], n[2], n[3], 1 - n[4], ...from] };
    return { c: "L", n: from };
  });
}

/** The right half of a symmetric shape, from and to the middle line,
 * closed by its mirror */
function sym(d: string): string {
  const segs = parse(d).filter((s) => s.c !== "Z");
  return print(segs) + mirror(print(backwards(segs))) + "Z";
}

/** Every closed piece turned clockwise, so overlapping pieces join (with
 * the nonzero rule) instead of cutting holes in each other */
function orient(d: string): string {
  const pieces: Seg[][] = [];
  for (const s of parse(d)) {
    if (s.c === "M") pieces.push([s]);
    else if (s.c !== "Z") pieces[pieces.length - 1].push(s);
  }
  return pieces
    .map((segs) => {
      // the shoelace sum over the end points: positive is clockwise on screen
      const pts = segs.map((s) => s.n.slice(-2));
      let area = 0;
      pts.forEach(([x, y], i) => {
        const [u, v] = pts[(i + 1) % pts.length];
        area += x * v - u * y;
      });
      if (segs.length === 3 && segs[1].c === "A") {
        // a circle: two half arcs, the sweep says the turn
        area = segs[1].n[4] ? 1 : -1;
      }
      if (area >= 0) return print(segs) + "Z";
      const start = segs[segs.length - 1].n.slice(-2);
      return print([{ c: "M", n: start }, ...backwards(segs)]) + "Z";
    })
    .join("");
}

const poly = (...n: number[]) => {
  const pts: string[] = [];
  for (let i = 0; i + 1 < n.length; i += 2)
    pts.push(`${fmt(n[i])} ${fmt(n[i + 1])}`);
  return "M" + pts.join("L") + "Z";
};

const circle = (cx: number, cy: number, r: number, ccw = false) => {
  const s = ccw ? 0 : 1;
  return `M${fmt(cx - r)} ${fmt(cy)}A${r} ${r} 0 1 ${s} ${fmt(cx + r)} ${fmt(cy)}A${r} ${r} 0 1 ${s} ${fmt(cx - r)} ${fmt(cy)}Z`;
};

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${fmt(cx - rx)} ${fmt(cy)}A${rx} ${ry} 0 1 1 ${fmt(cx + rx)} ${fmt(cy)}A${rx} ${ry} 0 1 1 ${fmt(cx - rx)} ${fmt(cy)}Z`;

const rect = (x: number, y: number, w: number, h: number, r = 0) =>
  r
    ? `M${fmt(x + r)} ${fmt(y)}L${fmt(x + w - r)} ${fmt(y)}A${r} ${r} 0 0 1 ${fmt(x + w)} ${fmt(y + r)}L${fmt(x + w)} ${fmt(y + h - r)}A${r} ${r} 0 0 1 ${fmt(x + w - r)} ${fmt(y + h)}L${fmt(x + r)} ${fmt(y + h)}A${r} ${r} 0 0 1 ${fmt(x)} ${fmt(y + h - r)}L${fmt(x)} ${fmt(y + r)}A${r} ${r} 0 0 1 ${fmt(x + r)} ${fmt(y)}Z`
    : poly(x, y, x + w, y, x + w, y + h, x, y + h);

/** The points of a star of `n` tips */
const starPts = (
  cx: number,
  cy: number,
  n: number,
  R: number,
  r: number,
  rot = -90,
) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = ((rot + (180 * i) / n) * Math.PI) / 180;
    const k = i % 2 ? r : R;
    return [cx + k * Math.cos(a), cy + k * Math.sin(a)];
  });
const star = (
  cx: number,
  cy: number,
  n: number,
  R: number,
  r: number,
  rot = -90,
) => poly(...starPts(cx, cy, n, R, r, rot).flat());

/** A leaf from its base, `len` long towards `deg`, `w` wide; `bend` curls it */
function leaf(
  x: number,
  y: number,
  deg: number,
  len: number,
  w: number,
  bend = 0,
) {
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-uy, ux];
  const tx = x + ux * len + nx * bend;
  const ty = y + uy * len + ny * bend;
  const mx = x + ux * len * 0.5 + nx * bend * 0.6;
  const my = y + uy * len * 0.5 + ny * bend * 0.6;
  return `M${fmt(x)} ${fmt(y)}Q${fmt(mx + nx * w)} ${fmt(my + ny * w)} ${fmt(tx)} ${fmt(ty)}Q${fmt(mx - nx * w)} ${fmt(my - ny * w)} ${fmt(x)} ${fmt(y)}Z`;
}

/** A band along a chain of cubic curves (x0 y0, then c1 c2 p triples),
 * `w0` wide at the start narrowing to `w1` */
function band(chain: number[], w0: number, w1: number, steps = 16) {
  const segs: number[][] = [];
  for (let i = 2; i + 5 < chain.length; i += 6)
    segs.push([chain[i - 2], chain[i - 1], ...chain.slice(i, i + 6)]);
  const at = (s: number[], t: number) => {
    const u = 1 - t;
    const b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    const d = [
      -3 * u * u,
      3 * u * u - 6 * u * t,
      6 * u * t - 3 * t * t,
      3 * t * t,
    ];
    const sum = (w: number[], o: number) =>
      w[0] * s[o] + w[1] * s[o + 2] + w[2] * s[o + 4] + w[3] * s[o + 6];
    return [sum(b, 0), sum(b, 1), sum(d, 0), sum(d, 1)];
  };
  const total = segs.length * steps;
  const left: number[][] = [];
  const right: number[][] = [];
  segs.forEach((s, k) => {
    for (let i = k ? 1 : 0; i <= steps; i++) {
      const [x, y, dx, dy] = at(s, i / steps);
      const len = Math.hypot(dx, dy) || 1;
      const w = (w0 + (w1 - w0) * ((k * steps + i) / total)) / 2;
      left.push([x - (dy / len) * w, y + (dx / len) * w]);
      right.push([x + (dy / len) * w, y - (dx / len) * w]);
    }
  });
  return poly(...left.flat(), ...right.reverse().flat());
}

/** A crescent: a disc with another bitten out of it */
function crescent(
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(r1 * r1 - a * a);
  const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d];
  const [mx, my] = [x1 + ux * a, y1 + uy * a];
  const p1 = [mx - uy * h, my + ux * h];
  const p2 = [mx + uy * h, my - ux * h];
  const TAU = Math.PI * 2;
  const norm = (v: number) => ((v % TAU) + TAU) % TAU;
  const flags = (
    cx: number,
    cy: number,
    from: number[],
    to: number[],
    via: number,
  ) => {
    const a1 = Math.atan2(from[1] - cy, from[0] - cx);
    const span = norm(Math.atan2(to[1] - cy, to[0] - cx) - a1);
    const through = norm(via - a1) < span;
    const large = (through ? span : TAU - span) > Math.PI ? 1 : 0;
    return `${large} ${through ? 1 : 0}`;
  };
  const away = Math.atan2(y1 - y2, x1 - x2);
  return `M${fmt(p1[0])} ${fmt(p1[1])}A${r1} ${r1} 0 ${flags(x1, y1, p1, p2, away)} ${fmt(p2[0])} ${fmt(p2[1])}A${r2} ${r2} 0 ${flags(x2, y2, p2, p1, away)} ${fmt(p1[0])} ${fmt(p1[1])}Z`;
}

/** A shape and its mirror image */
const both = (d: string) => d + mirror(d);

/** One sword, upright, crossing at the grid's centre */
const SWORD = {
  blade: poly(24, 3.6, 26.5, 7.6, 26.5, 30.6, 21.5, 30.6, 21.5, 7.6),
  shade: poly(24, 3.6, 26.5, 7.6, 26.5, 30.6, 24, 30.6),
  fuller: "M24 8.6L24 28.6",
  guard: poly(
    15.6,
    32.4,
    17.4,
    30.6,
    30.6,
    30.6,
    32.4,
    32.4,
    30.6,
    34.2,
    17.4,
    34.2,
  ),
  grip: rect(22.5, 34, 3, 6.6, 0.8),
  wrap: "M22.6 36.2L25.4 35.4M22.6 38.4L25.4 37.6",
  pommel: poly(24, 39.4, 26.6, 42, 24, 44.6, 21.4, 42),
  gem: poly(24, 40.6, 25.4, 42, 24, 43.4, 22.6, 42),
};

/** A die seen from a corner */
const DIE = (() => {
  const pip = (
    o: number[],
    u: number[],
    v: number[],
    s: number,
    t: number,
    r: number,
  ) => {
    const pts: number[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const ss = s + Math.cos(a) * r;
      const tt = t + Math.sin(a) * r;
      pts.push(o[0] + u[0] * ss + v[0] * tt, o[1] + u[1] * ss + v[1] * tt);
    }
    return poly(...pts);
  };
  const L = [7.2, 14];
  const C = [24, 23.5];
  const lid = [L, [16.8, -9.5], [16.8, 9.5]];
  const left = [L, [16.8, 9.5], [0, 20]];
  const right = [C, [16.8, -9.5], [0, 20]];
  return {
    body: poly(24, 4.5, 40.8, 14, 40.8, 34, 24, 43.5, 7.2, 34, 7.2, 14),
    top: poly(24, 4.5, 40.8, 14, 24, 23.5, 7.2, 14),
    right: poly(24, 23.5, 40.8, 14, 40.8, 34, 24, 43.5),
    edge: "M7.6 14.2L24 23.5L40.4 14.2M24 23.8L24 43",
    one: pip(lid[0], lid[1], lid[2], 0.5, 0.5, 0.17),
    rest: [
      pip(left[0], left[1], left[2], 0.27, 0.27, 0.11),
      pip(left[0], left[1], left[2], 0.5, 0.5, 0.11),
      pip(left[0], left[1], left[2], 0.73, 0.73, 0.11),
      pip(right[0], right[1], right[2], 0.27, 0.27, 0.11),
      pip(right[0], right[1], right[2], 0.73, 0.73, 0.11),
    ].join(""),
  };
})();

/** The jasmine of the Syria liberation badge, five petals round a heart */
const JASMINE =
  "M24 24.6L16.43 14Q17.67 4.14 24 3.6Q30.33 4.14 31.57 14ZM24 24.6L31.74 14.13Q41.51 12.26 43.97 18.11Q45.42 24.3 36.42 28.52ZM24 24.6L36.35 28.73Q41.15 37.43 36.34 41.59Q30.91 44.88 24.11 37.62ZM24 24.6L23.89 37.62Q17.09 44.88 11.66 41.59Q6.85 37.43 11.65 28.73ZM24 24.6L11.58 28.52Q2.58 24.3 4.03 18.11Q6.49 12.26 16.26 14.13Z";

/** The eight-pointed star of two squares, as in Damascene woodwork */
const KHATAM = (() => {
  const h = 20;
  const s = h / Math.SQRT2;
  const square = (k: number) =>
    poly(
      24 - s * k,
      24 - s * k,
      24 + s * k,
      24 - s * k,
      24 + s * k,
      24 + s * k,
      24 - s * k,
      24 + s * k,
    );
  const diamond = (k: number) =>
    poly(24, 24 - h * k, 24 + h * k, 24, 24, 24 + h * k, 24 - h * k, 24);
  // the square's corner beyond the diamond's edge (y = x - h)
  const corner = poly(24 - s + h, 24 - s, 24 + s, 24 - s, 24 + s, 24 + s - h);
  return {
    body: square(1) + diamond(1),
    corners: [0, 90, 180, 270].map((a) => turn(corner, a)).join(""),
    inner: square(0.76) + diamond(0.76),
  };
})();

/** A beast drawn facing right, turned to face dexter (the viewer's left) */
const dexter = (e: Emblem): Emblem => ({
  body: mirror(e.body),
  cuts: e.cuts && mirror(e.cuts),
  cutLines: e.cutLines?.map((l) => ({ ...l, d: mirror(l.d) })),
  over: e.over && mirror(e.over),
});

/* ---------- Arena: gaming ---------- */

const swords = [45, -45].map((deg) => ({
  body:
    turn(SWORD.blade, deg) +
    turn(SWORD.guard, deg) +
    turn(SWORD.grip, deg) +
    turn(SWORD.pommel, deg),
  fuller: turn(SWORD.fuller, deg),
}));

export const CREST_ARENA = {
  gamepad: {
    body: sym(
      "M24 14.2L31.6 14.2C35.6 14.2 38.8 15.2 40.8 18.2C43.2 21.8 45 28 45.4 33C45.8 37.6 44.2 40.4 41.2 40.4C38.8 40.4 37.4 38.8 35.6 36L33.8 33.2C33.2 32.2 32.2 31.6 31 31.6L24 31.6",
    ),
    cuts:
      poly(
        12.4,
        18,
        15.6,
        18,
        15.6,
        21,
        18.6,
        21,
        18.6,
        24.2,
        15.6,
        24.2,
        15.6,
        27.2,
        12.4,
        27.2,
        12.4,
        24.2,
        9.4,
        24.2,
        9.4,
        21,
        12.4,
        21,
      ) +
      circle(34.4, 19, 1.9) +
      circle(38.2, 22.6, 1.9) +
      circle(34.4, 26.2, 1.9) +
      circle(30.6, 22.6, 1.9),
  },
  headset: {
    body:
      "M4.6 27A19.4 19.4 0 0 1 43.4 27L38.6 27A14.6 14.6 0 0 0 9.4 27Z" +
      rect(4.4, 22.6, 10, 16.6, 4) +
      rect(33.6, 22.6, 10, 16.6, 4) +
      "M9.6 37.6C9.6 41.6 12.2 43.6 17.2 43.6L17.2 41.2C13.6 41.2 12.4 40 12.4 37.6Z" +
      rect(16.6, 40, 6.6, 5, 2.5),
    cuts: rect(7.8, 26.2, 3.2, 9.4, 1.6) + rect(37, 26.2, 3.2, 9.4, 1.6),
  },
  "crossed-swords": {
    body: swords[0].body + swords[1].body,
    cutLines: swords.map((s) => ({ d: s.fuller, w: 1.3 })),
  },
  bow: {
    body:
      sym(
        "M24 14.2C30.6 14.2 36.6 17 40.6 22C42.2 24 43.4 26.4 45.4 27.8L44.2 30.4C41.8 29.6 40.2 27.6 38.6 25.6C35 21 30 18.6 24 18.6",
      ) +
      rect(21.6, 12.8, 4.8, 8.6, 1.4) +
      rect(23, 8, 2, 33, 0.4) +
      poly(24, 2.8, 28.4, 10.8, 24, 9.4, 19.6, 10.8) +
      sym("M24 33.6L25 33.6L29.2 38.2L29.2 44.4L25 41.2L24 41.2"),
    lines: [{ d: "M44.6 29.4L24 40.4L3.4 29.4", w: 1.3 }],
  },
  "royal-crown": {
    body:
      sym(
        "M24 9.6L28.6 22.2L33.8 13.6L37.4 24.2L43.4 15.4L40.6 32.6L40.6 40.4C40.6 41.6 39.6 42.6 38.4 42.6L24 42.6",
      ) +
      circle(24, 7.6, 2.7) +
      both(circle(33.8, 11.6, 2.4)) +
      both(circle(43.6, 13.2, 2.4)),
    cuts:
      rect(7.4, 31.2, 33.2, 1.8) +
      poly(24, 34.8, 26.8, 37.6, 24, 40.4, 21.2, 37.6) +
      both(circle(32.6, 37.6, 1.7)),
  },
  cup: {
    body:
      sym(
        "M24 6.4L35.8 6.4C35.8 16.4 33.4 23.6 27.4 26.4L26 29.6C26 31.4 27.4 32.6 30.2 33.6L30.6 35.4L33.6 35.4L33.6 42.6L24 42.6",
      ) +
      both(
        "M35.2 9.6C41.6 8.6 44.2 12 43.2 16.4C42.2 20.8 38.6 23.4 33 24L33.8 21C37.6 20.2 39.8 18.6 40.4 15.8C41 13 39.2 12 35.3 12.6Z",
      ),
    cuts: star(24, 15.8, 5, 5.2, 2.2),
  },
  lightning: {
    body: poly(
      28.6,
      3.6,
      12.2,
      26.8,
      22,
      26.8,
      18.2,
      44.4,
      36.2,
      20,
      26.2,
      20,
      32.8,
      3.6,
    ),
  },
  fire: {
    body: sym(
      "M24 3.6C27.4 9 33.4 12.4 35.8 19C37 22.4 36.8 25.4 35.8 27.6C38 26.4 39 23.6 38.8 20.6C42.6 25 43.4 31.2 40.8 35.8C37.8 41.2 31.6 44.4 24 44.4",
    ),
    cuts: sym("M24 22C26.4 26 30.2 28.4 30.4 32.8C30.6 37 27.8 40 24 40"),
  },
  bullseye: (() => {
    const shaft = move(turn(rect(23, 4.6, 2.2, 20, 0.4), 45), -1.6, 1.6);
    const vanes = move(
      turn(sym("M24 2.6L25 2.6L28.6 6.2L28.6 11.2L25 8.6L24 8.6"), 45),
      -1.6,
      1.6,
    );
    return {
      body: circle(22.4, 25.6, 18.8) + shaft + vanes,
      cuts:
        circle(22.4, 25.6, 14) +
        circle(22.4, 25.6, 10.2, true) +
        circle(22.4, 25.6, 6.4) +
        circle(22.4, 25.6, 3, true),
      cutLines: [{ d: shaft, w: 2.4 }],
      over: shaft,
    };
  })(),
  "sword-shield": {
    body:
      sym(
        "M24 9.6C29 11.6 34.4 12.4 39.6 11.8L39.6 24C39.6 33 33.4 39.6 24 43.6",
      ) +
      sym("M24 12.8L39 12.8L42.4 14.8L39 16.8L24 16.8") +
      rect(22.4, 6.8, 3.2, 6.4, 0.8) +
      circle(24, 5.4, 2.6),
    cuts: poly(24, 43, 27.6, 37.8, 27.6, 16.8, 20.4, 16.8, 20.4, 37.8),
    over: poly(24, 40.2, 25.8, 37, 25.8, 16.8, 22.2, 16.8, 22.2, 37),
  },
  "rocket-ship": {
    body:
      sym(
        "M24 3.4C29.8 7.6 32.4 14 32.4 22.6L32.4 28.4L38.6 34.4C39.3 35.1 39.6 35.9 39.6 36.9L39.6 42.4L32.4 38.6L29.2 38.6L28.4 40.8L24 40.8",
      ) + sym("M24 40C25.6 40 27 40.2 27 41.4C27 43 25.6 44.4 24 46"),
    cuts: circle(24, 19, 3.6) + rect(16, 10, 16, 1.4) + rect(15, 38.4, 18, 1.8),
  },
  dice: {
    body: DIE.body,
    cuts: DIE.one + DIE.rest,
    cutLines: [{ d: DIE.edge, w: 1.4 }],
  },
} satisfies Record<string, Emblem>;

/* ---------- Sky: the starling's sky ---------- */

export const CREST_SKY = {
  starling: {
    // seen from below in flight: triangle wings, a short square tail
    body: sym(
      "M24 3.2L25.7 8.2C27.4 9 28.2 10.8 27.9 12.8L28 14.2C33.4 13.4 40.2 16 45.8 21.6L41.2 23.4L42.2 24.8L36.6 25.8L37.4 27.2L29.6 28.2C28.8 29.4 28.4 30.6 28.5 32L29.9 38.8L27 38.2L25.6 39.6L24 38.8",
    ),
  },
  feather: {
    body: "M17.2 44.8L18.6 40.4C14.2 33.8 13.8 24.8 18.4 16.8C22.4 10 28 5.4 33.8 3.4C36.2 10 36.2 18 33.4 24.8L36.8 26.6C34.6 31.6 30.4 35.8 24.6 38.6L20.4 40.6L18.8 45.2Z",
    cutLines: [
      { d: "M19.4 39.4C21.6 29 25.4 17.6 32 7.4", w: 1.3 },
      { d: "M33.4 24.8L28 27.2", w: 1.3 },
    ],
  },
  wings: {
    body:
      both(
        "M25.6 30.4C27 20.4 33 12 45.4 8.2C45.2 12.4 43.8 15 41.8 16.6L44.4 17C42.8 21.2 40.2 23.2 37.2 24.4L39.4 25.4C36.8 28.8 33.2 30.4 30.2 30.8L31.8 32.2C29.8 34 27.6 34.6 25.6 34.4Z",
      ) + circle(24, 31.6, 4.6),
    cuts: circle(24, 31.6, 2.2),
    cutLines: [
      {
        d: both(
          "M41.6 16.8C36.6 18.6 32 22 28.8 26.6M37.2 24.4C33.8 26 30.8 28 28.6 30.6",
        ),
        w: 1.2,
      },
    ],
  },
  crescent: {
    body: crescent(22.8, 24.6, 18.6, 30.8, 18.4, 15),
  },
  comet: (() => {
    const fit = (d: string) => move(grow(d, 0.94), 0.8, 0.2);
    return {
      body:
        fit(
          "M23.6 37.2C17 33.8 10.4 28 4.6 19.4C10.4 23 15.6 25 20.2 25.6C14.4 20 10 13.4 6.4 5.2C13.6 10.8 19.4 15 24.6 17.8C22.8 13.4 20.4 9.6 17.6 5.8C24.6 9.8 30 15.4 34.8 22.8Z",
        ) + fit(circle(31.2, 31, 9.6)),
      cutLines: [{ d: fit(circle(31.2, 31, 9.6)), w: 2 }],
      over: fit(circle(31.2, 31, 8.4)),
    };
  })(),
  "north-star": {
    body:
      star(24, 24, 4, 14.4, 4.2, -45) +
      poly(
        24,
        2.8,
        28.2,
        19.8,
        44.6,
        24,
        28.2,
        28.2,
        24,
        45.2,
        19.8,
        28.2,
        3.4,
        24,
        19.8,
        19.8,
      ),
    cuts: circle(24, 24, 2.4),
  },
  storm: (() => {
    const bolt = poly(
      26.8,
      26,
      19.4,
      36.4,
      24,
      36.4,
      20.2,
      45.4,
      31.2,
      32.4,
      26.6,
      32.4,
      30.4,
      26,
    );
    return {
      body:
        circle(15.6, 22.2, 7) +
        circle(25, 16.6, 9.6) +
        circle(34, 21.6, 7.6) +
        rect(8.6, 19.6, 33, 10.4, 5.2) +
        bolt,
      cutLines: [{ d: bolt, w: 2.6 }],
      over: bolt,
    };
  })(),
} satisfies Record<string, Emblem>;

/* ---------- Levant: home ---------- */

export const CREST_LEVANT = {
  jasmine: {
    body: JASMINE + circle(24, 24.6, 7.5),
    cuts: circle(24, 24.6, 4.4),
    over: circle(24, 24.6, 2),
  },
  khatam: {
    body: KHATAM.body,
    cutLines: [{ d: KHATAM.inner, w: 1.3 }],
    cuts: circle(24, 24, 4.6),
    over: circle(24, 24, 2.2),
  },
  lantern: {
    holes: circle(24, 5.6, 1.6, true),
    body:
      circle(24, 5.6, 3.2) +
      sym(
        "M24 8.4C26 8.4 27.6 9.4 28.4 11L31.2 14.4L34.4 15.6L32.6 17.6C34.6 21.2 35.2 26 34 31L35.8 32.6L33.2 34.6C31.2 37.6 28.2 39.6 26 41L25.2 43.4L24 45.4",
      ),
    cuts:
      sym("M24 19.6C25.8 19.6 27 20.8 27 22.6L27 30L24 30") +
      both("M29.2 20.4C30.6 21 31.4 22.2 31.6 24L31.6 30L29.2 30Z"),
  },
  khanjar: {
    body:
      rect(16, 3.6, 16, 4.6, 2.3) +
      poly(21, 8, 27, 8, 28, 15.8, 20, 15.8) +
      rect(17.2, 15.2, 13.6, 3.6, 1.5) +
      "M19.6 18.6L19.6 29.6C19.6 38.8 25.6 44.6 33.2 44.2C37 44 39.6 41.4 40.2 38C38.6 39.4 37 39.8 35.2 39.6C30.8 39 28.4 35 28.4 29L28.4 18.6Z" +
      circle(39.4, 37.4, 2.8),
    cutLines: [
      { d: "M17 8.6L31 8.6M18 15.2L30 15.2M18.4 18.9L29.6 18.9", w: 1.1 },
      { d: "M19.6 24.4L28.4 24.4M28.8 35.2L33.6 39.4", w: 1.3 },
    ],
  },
  saker: dexter({
    // a hooded falcon, as Arab falconers keep them
    body: "M24.6 2.6C26.4 3.6 26.8 5.4 26 7C30.6 7.6 33.6 10.6 34.6 14.4L35.2 14.2C38.6 15 40.6 18 40.4 21.6C40.3 22.8 39.6 23.6 38.6 24C38.6 22.6 37.8 21.8 36.6 21.8L34.6 22.2C33.4 23.6 32.8 25.4 33 27.4C33.4 32 35.4 37.8 38 43.4L33.4 42.2L31.2 45L27.2 42L23.4 45L20.4 41.6L16.4 44.4L14.8 40.2L10.6 41.8C11.4 35 12.8 28.8 15.6 22.6C16.4 16 18.6 10.4 22.6 7.6C22.4 5.6 23.2 3.8 24.6 2.6Z",
    cuts: circle(28.4, 13.2, 1.7),
    cutLines: [
      { d: "M34.4 16.2C31.6 19.2 25.8 21 15.6 22.2", w: 1.3 },
      { d: "M34.8 14.6C33.6 17 33.6 19.8 34.6 22.2", w: 1.1 },
    ],
  }),
  horse: dexter({
    // the Arabian's dished face and arched neck, cut clean
    body:
      "M27.4 3C29 5 29.8 7.2 29.6 9.6C32.2 10.6 34.2 12.4 35.4 14.8C36.4 16.8 37.2 18.6 38.8 20.6C40.4 22.4 41.8 24 42.4 26C42.9 27.6 42.6 29.2 41.4 30.2C40 31.3 38 31.7 36.4 31.1C34.4 30.4 33 29 31.4 27.4C30.4 26.2 29.4 25.2 28.4 24.8C27.4 28 27.2 31.4 27.8 34.8C28.2 37 28.8 38.8 29.8 40.6L10.8 36.8C11 30.8 13.2 24.6 17.6 18.4C19.6 15 21.8 11.6 23.6 9.2C23.4 6.8 23.8 4.8 24.8 3.4C25.6 3.9 26.4 4.6 26.9 5.4C27 4.6 27.1 3.8 27.4 3Z" +
      "M24 8.8C19.6 9.2 15.4 12.4 12.6 17.4L15.6 17.2C12.4 21.2 10.2 26 9.4 31.2L12.4 30C10.8 32.4 9.8 34.6 9.4 36.6L14 37.6C14.2 29 17.6 21.2 24.6 11.8Z",
    cuts:
      "M31.2 17.6C32.2 16.2 34.6 16 35.8 17.3C34.8 18.9 32.4 19 31.2 17.6Z" +
      ellipse(40.4, 27.8, 0.9, 1.1),
    cutLines: [{ d: "M24 11.6C18 19.6 15 27.6 14.6 36.8", w: 1.2 }],
  }),
  olive: (() => {
    const L: [number, number, number, number, number, number][] = [
      [13.6, 37.4, 196, 11.6, 4.6, 1.4],
      [15, 35.4, 296, 11.6, 4.6, -1.4],
      [19.6, 28.6, 186, 11.8, 4.6, 1.4],
      [21, 26.6, 286, 11.8, 4.6, -1.4],
      [26.4, 19.8, 174, 11, 4.4, 1.2],
      [27.8, 17.8, 276, 10.8, 4.4, -1.2],
      [35.4, 8.8, 232, 9, 4, 0.8],
    ];
    const fruit = ellipse(31.4, 26.2, 3.6, 4.2) + ellipse(25.6, 32.4, 3.4, 4);
    return {
      body:
        band([9.4, 44.6, 14, 36, 23, 22, 37.8, 7], 3, 1.6) +
        L.map((l) => leaf(...l)).join("") +
        fruit,
      cutLines: [
        {
          d: ellipse(31.4, 26.2, 3.6, 4.2) + ellipse(25.6, 32.4, 3.4, 4),
          w: 1.3,
        },
      ],
    };
  })(),
  palm: (() => {
    const F: [number, number, number, number, number, number][] = [
      [24, 14.6, -90, 11, 4.4, 0],
      [24.4, 14.6, -40, 17, 5.4, -3.6],
      [23.6, 14.6, -140, 17, 5.4, 3.6],
      [24.8, 15.4, 8, 19, 5.2, 4.4],
      [23.2, 15.4, 172, 19, 5.2, -4.4],
      [25, 16, 52, 13, 4, 3],
      [23, 16, 128, 13, 4, -3],
    ];
    return {
      body:
        band([24, 15, 24.6, 24, 26, 34, 24.4, 44.6], 3.4, 5.6) +
        F.map((f) => leaf(...f)).join(""),
      cutLines: [
        {
          d: "M22.6 24.6L26.4 23.4M22.8 29.8L26.8 28.6M23.2 35L27.2 33.8",
          w: 1.2,
        },
      ],
    };
  })(),
} satisfies Record<string, Emblem>;

/* ---------- Beasts: side profiles, facing dexter ---------- */

export const CREST_BEASTS = {
  "wolf-head": dexter({
    body: "M24.6 3.6L28.4 12C30.6 12.2 33 13.2 35 15.2C37.6 16.6 40.6 17.8 43.4 19C44.8 19.6 45.2 21.4 44.2 22.6L41.6 23.6L41.2 27.2C40.8 28.6 39.4 29.8 37.6 30.4C35.8 31.2 33.6 31.8 31.6 32.2L33 34.6L30.4 34.8L31.4 40.2L11.4 36.2L10 32L12.4 31.2L9.6 26.8L12.6 26.2L11.4 21.6L14.6 20.4C14.8 17.2 16 14.6 17.8 12.6L19.4 5.4L22 10Z",
    cuts: poly(29, 17.4, 35.6, 15.8, 33.8, 18.8),
    cutLines: [{ d: "M41.4 24.6L34.4 25.6", w: 1.3 }],
  }),
  "lion-head": (() => {
    const fit = (d: string) => grow(d, 0.88, 24, 18);
    const face =
      "M25 9C29.6 8.6 33.4 10.6 35.6 13.8C37 15.6 39.4 16.4 41.6 17.6C43.6 18.8 44.6 20.8 44.2 23L43.8 24.4C43.2 25.6 41.8 26.2 40.4 26C40.6 27.8 40 29.4 38.6 30.4C38 32.6 36 34 33.4 34C30 34 27 32.4 25 30C22 26.4 21.2 19.6 22.4 14.6C22.8 12.4 23.6 10.4 25 9Z";
    return dexter({
      body: fit(
        "M26 6C21.6 3.6 16 4 12.2 7.2L15.8 8.2C11 9.6 7.6 13.4 6.4 18.2L10 17.6C6.4 21.4 5 26.2 5.8 30.8L9 28.8C8.2 33.4 9.8 37.8 13 40.8L14 37.2C15.6 41.2 19 43.8 23.2 44.6L22.2 41C25.4 43 29.2 43.2 32.4 41.8L30 39.6C33.4 38.8 36 36.4 36.8 33.4L30 25L27 10Z" +
          face,
      ),
      cutLines: [{ d: fit(face), w: 1.6 }],
      over: fit(face),
      cuts: fit(poly(27.6, 15, 34.6, 14.2, 32.6, 17)),
    });
  })(),
  "eagle-head": dexter({
    body: "M20 6.4C26.6 5 33.6 6.8 38 11.2C41.8 14.6 44 19.2 44.2 23.8C44.3 26.3 43.4 28.2 41.8 29.2L41.2 26.6C40.6 25.5 39.6 25.2 38.6 25.6L35.6 26.2L37 28.2C34.8 29.8 31.8 30.6 28.8 30.3C27.8 33.6 28.2 37 29.4 40.2L10.6 36.4L11.4 33.2L7.6 32.4L10.8 29L6.6 27.2L10.6 24.4L7.4 21L12.2 19.6C12.6 13 15.4 8.5 20 6.4Z",
    cuts: circle(29.6, 15.4, 1.8),
    cutLines: [
      {
        d: "M33.6 9.4C34.4 12.6 34.6 16 34.4 19.4C34.2 23.4 33 27 31.4 30",
        w: 1.3,
      },
      { d: "M35.8 26.2L41.2 26.6", w: 1.1 },
    ],
  }),
  "dragon-head": dexter({
    body:
      "M17.6 5.4L26.4 12.2C30.4 12 34 13.4 37.2 15.6L44 18.6C45.4 19.2 45.6 21 44.4 21.8L41.4 23.2L41.6 26.6C41.2 28.6 39.4 29.8 36.8 30.2L32 31C31.4 34 31.6 37.2 32.6 40.4L11.6 36.4L12.2 33.6L9 32.4L12.2 29.8L8.6 27.2L12.6 25.4L9.8 21.4L14.4 20.6L12.8 15.4L18.4 15.4Z" +
      "M21.2 9.4L5.6 8.2L22.8 14.6Z",
    cuts: poly(28, 17.8, 35, 16, 33, 19.2) + ellipse(42.4, 19.8, 0.9, 0.6),
    cutLines: [
      { d: "M41.2 24.2L35.4 24.6", w: 1.3 },
      { d: "M18.6 15.2L26.2 12.4", w: 1.1 },
    ],
  }),
  "viper-head": dexter({
    body:
      band(
        [
          22, 18, 12, 22, 10, 30, 20, 32.4, 30, 34.8, 38, 34, 37, 39.6, 36.2,
          44, 24, 44.6, 11, 42.8,
        ],
        9.4,
        2.2,
        14,
      ) +
      "M17 12.6C20.4 7.4 28.6 5.6 36.4 8C40.6 9.4 43 11.6 43 14C43 15.8 41.4 16.8 39.2 16.8L33 17.2C30.4 19.2 26.6 21.6 22 22.8C17.6 23.2 15.4 17.4 17 12.6Z",
    cuts:
      ellipse(30.4, 12.4, 1.4, 1.5) +
      poly(15.2, 23.8, 16.8, 26.2, 15.2, 28.6, 13.6, 26.2) +
      poly(22.2, 30.8, 24.4, 32.6, 22.4, 34.8, 20.2, 32.8) +
      poly(31.2, 32.8, 33.8, 34, 32.4, 36.2, 29.8, 35),
    cutLines: [{ d: "M39.2 15.6L33.6 16", w: 1.1 }],
  }),
  "bear-head": dexter({
    body: "M18.6 7.6C19 4.8 21.6 3.4 24.2 4.4C26 5 26.8 6.6 26.8 8.4C30.8 9 34.4 11.2 36.6 14.4C38.2 16.6 40.4 17.4 42.6 18C44.8 18.6 45.6 20.6 44.8 22.4C44.2 23.8 42.8 24.8 41.2 25L41 27C40.6 28.8 39 30 37 30.4C35.6 31.6 33.8 32.2 31.8 32.4C31.2 35 31.4 37.6 32.2 40.2L10 35.8C9.2 30.4 9.6 24.4 11.6 19C13 14.2 15.4 10.4 18.6 7.6Z",
    cuts: circle(22.4, 7.8, 1.6) + circle(31.2, 16.8, 1.3),
    cutLines: [{ d: "M41.2 25.6C39.4 26.4 37.4 26.5 35.4 26", w: 1.3 }],
  }),
} satisfies Record<string, Emblem>;

/** Every emblem by id, its pieces joined into one silhouette */
export const CREST_EMBLEMS: Record<string, Emblem> = Object.fromEntries(
  Object.entries({
    ...CREST_ARENA,
    ...CREST_SKY,
    ...CREST_LEVANT,
    ...CREST_BEASTS,
  } as Record<string, Emblem>).map(([id, emblem]) => [
    id,
    { ...emblem, body: orient(emblem.body) + (emblem.holes ?? "") },
  ]),
);

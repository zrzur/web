/**
 * The drawn emblems of team crests (version 2, 2026-12-08), in the recipe of
 * the approved profile badges: one bold silhouette on a 48 grid (about
 * 4..44), outlined in ink, rimmed in silver, filled with a two-stop
 * gradient of the crest's second colour, a few flat details clipped to it,
 * a glass light on the top half and a thin inner light edge. Details marked
 * `fine` are left out at small sizes, where only the silhouette reads.
 *
 * Four collections: Arena (gaming), Sky (the starling's sky), Levant (our
 * home) and Beasts (side profiles facing dexter, the viewer's left, as in
 * heraldry). Ids must not clash with the badge glyphs of the Classic
 * collection, as both share a crest's `symbol`.
 *
 * Paths are absolute (M L C Q A Z). `sym` draws the right half of a
 * symmetric shape from the middle line and closes it with its mirror.
 */

/** What a detail is painted with */
export type EmblemTone =
  /** the body's own gradient (for a piece laid over another) */
  | "base"
  /** the body colour in shadow */
  | "deep"
  /** dark marks: eyes, slits, seams */
  | "ink"
  /** white light: blade edges, glints */
  | "shine"
  /** a soft white sheen on one side */
  | "sheen"
  /** warm light: a flame's core, a lantern's candle */
  | "glow"
  /** the crest's main colour: gems, glass, fletching */
  | "crest"
  /** polished silver: blades, bands */
  | "steel"
  /** silver in shadow */
  | "steelDeep"
  /** gold, whatever the colours: beaks */
  | "gold"
  /** white petals */
  | "pearl";

export type EmblemPart = {
  d: string;
  tone: EmblemTone;
  /** drawn as a line of this width instead of filled */
  line?: number;
  /** a thin dark edge, for a piece that lies over another */
  edge?: boolean;
  opacity?: number;
  dash?: string;
  /** a small touch, left out at small sizes */
  fine?: boolean;
};

export type Emblem = {
  /** the silhouette: outline, rim, fill and clip; its pieces join */
  body: string;
  /** holes cut through the silhouette (a lantern's hoop) */
  holes?: string;
  /** flat details, clipped to the body, in paint order */
  parts: EmblemPart[];
  /** thin pieces behind the body (strings), lines with an ink edge */
  behind?: EmblemPart[];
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

/** Each tip's lit or shaded half: a triangle from the centre */
const facets = (pts: number[][], cx: number, cy: number, every = 2) =>
  pts
    .filter((_, i) => i % every === 0)
    .map((p, k) => {
      const q = pts[(k * every + 1) % pts.length];
      return poly(cx, cy, p[0], p[1], q[0], q[1]);
    })
    .join("");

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

/** The middle line of a leaf (its vein) */
function vein(x: number, y: number, deg: number, len: number, bend = 0) {
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-uy, ux];
  const at = (t: number, b: number) =>
    `${fmt(x + ux * len * t + nx * bend * b)} ${fmt(y + uy * len * t + ny * bend * b)}`;
  return `M${at(0.08, 0)}Q${at(0.5, 0.6)} ${at(0.82, 0.8)}`;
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

/** A beast drawn facing right, turned to face dexter (the viewer's left) */
const dexter = (e: Emblem): Emblem => ({
  body: mirror(e.body),
  parts: e.parts.map((part) => ({ ...part, d: mirror(part.d) })),
});

/** An eye: a brow, an iris in the crest colour (or glowing), a pupil and a
 * point of light */
const eye = (
  x: number,
  y: number,
  brow: string,
  iris: EmblemTone = "crest",
  slit = false,
): EmblemPart[] => [
  { d: ellipse(x, y, 1.45, 1.05), tone: iris, edge: true },
  {
    d: slit ? ellipse(x + 0.2, y, 0.32, 0.95) : circle(x + 0.25, y, 0.55),
    tone: "ink",
    opacity: 0.95,
  },
  { d: brow, tone: "ink", opacity: 0.9 },
  { d: circle(x - 0.35, y - 0.35, 0.36), tone: "shine", opacity: 0.95 },
];

/** A collar along the clean cut of the neck, from its back to its front,
 * studded with silver */
function collar(bx: number, by: number, fx: number, fy: number): EmblemPart[] {
  const len = Math.hypot(fx - bx, fy - by);
  const [ux, uy] = [(fx - bx) / len, (fy - by) / len];
  const [nx, ny] = [uy, -ux];
  const at = (t: number, k: number) => [
    bx + ux * len * t + nx * k,
    by + uy * len * t + ny * k,
  ];
  const band = poly(
    ...at(-0.2, 0.4),
    ...at(1.2, 0.4),
    ...at(1.2, 3.4),
    ...at(-0.2, 3.4),
  );
  return [
    { d: band, tone: "crest", edge: true },
    {
      d: poly(
        ...at(-0.2, 3.4),
        ...at(1.2, 3.4),
        ...at(1.2, 2.9),
        ...at(-0.2, 2.9),
      ),
      tone: "shine",
      opacity: 0.35,
      fine: true,
    },
    {
      d: [0.28, 0.52, 0.76]
        .map((t) => {
          const [x, y] = at(t, 1.9);
          return circle(x, y, 0.75);
        })
        .join(""),
      tone: "steel",
      edge: true,
    },
  ];
}

/* ---------- Arena: gaming ---------- */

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
const swordAt = (deg: number) => {
  const t = (d: string) => turn(d, deg);
  return {
    body: t(SWORD.blade) + t(SWORD.guard) + t(SWORD.grip) + t(SWORD.pommel),
    parts: [
      { d: t(SWORD.blade), tone: "steel", edge: true },
      { d: t(SWORD.shade), tone: "steelDeep", opacity: 0.6 },
      { d: t(SWORD.fuller), tone: "shine", line: 0.8, fine: true },
      { d: t(SWORD.guard), tone: "base", edge: true },
      { d: t(SWORD.wrap), tone: "ink", line: 0.7, fine: true },
      { d: t(SWORD.gem), tone: "crest", edge: true },
    ] as EmblemPart[],
  };
};

/** A die seen from a corner: three faces, one, three and two pips */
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

export const CREST_ARENA = {
  gamepad: {
    body: sym(
      "M24 14.2L31.6 14.2C35.6 14.2 38.8 15.2 40.8 18.2C43.2 21.8 45 28 45.4 33C45.8 37.6 44.2 40.4 41.2 40.4C38.8 40.4 37.4 38.8 35.6 36L33.8 33.2C33.2 32.2 32.2 31.6 31 31.6L24 31.6",
    ),
    parts: [
      {
        d: sym(
          "M24 30.6L31 30.6C33 30.6 34.2 31.6 35 33L36.4 35.4C38 38 39.4 39.4 41.4 39.4C43.4 39.4 44.6 37.6 44.6 34.6L46 34.6L46 46L24 46",
        ),
        tone: "deep",
        opacity: 0.5,
      },
      {
        d: poly(
          12.6,
          18.2,
          15.4,
          18.2,
          15.4,
          21.2,
          18.4,
          21.2,
          18.4,
          24,
          15.4,
          24,
          15.4,
          27,
          12.6,
          27,
          12.6,
          24,
          9.6,
          24,
          9.6,
          21.2,
          12.6,
          21.2,
        ),
        tone: "ink",
        opacity: 0.85,
      },
      {
        d:
          circle(34.4, 19.3, 1.75) +
          circle(38, 22.6, 1.75) +
          circle(34.4, 25.9, 1.75) +
          circle(30.8, 22.6, 1.75),
        tone: "crest",
        edge: true,
      },
      { d: rect(21, 18.6, 6, 2.2, 1.1), tone: "ink", opacity: 0.5, fine: true },
      { d: rect(22.6, 19.2, 2.8, 1, 0.5), tone: "crest", fine: true },
    ],
  },
  headset: (() => {
    const arch =
      "M4.6 27A19.4 19.4 0 0 1 43.4 27L38.6 27A14.6 14.6 0 0 0 9.4 27Z";
    const cups = rect(4.4, 22.6, 10, 16.6, 4) + rect(33.6, 22.6, 10, 16.6, 4);
    const boom =
      "M9.6 37.6C9.6 41.6 12.2 43.6 17.2 43.6L17.2 41.2C13.6 41.2 12.4 40 12.4 37.6Z";
    const mic = rect(16.6, 40, 6.6, 5, 2.5);
    return {
      body: arch + cups + boom + mic,
      parts: [
        {
          d: "M8.4 25.6A15.9 15.9 0 0 1 39.6 25.6",
          tone: "shine",
          line: 0.6,
          opacity: 0.5,
          dash: "1.3 1.3",
          fine: true,
        },
        { d: cups, tone: "base", edge: true },
        {
          d: rect(6.6, 25, 5.6, 11.8, 2.6) + rect(35.8, 25, 5.6, 11.8, 2.6),
          tone: "deep",
          opacity: 0.75,
        },
        {
          d: rect(8.5, 27.6, 1.8, 6.6, 0.9) + rect(37.7, 27.6, 1.8, 6.6, 0.9),
          tone: "crest",
        },
        { d: mic, tone: "ink", opacity: 0.7 },
        { d: "M18.4 42.5L21.4 42.5", tone: "crest", line: 1, fine: true },
      ] as EmblemPart[],
    };
  })(),
  "crossed-swords": (() => {
    const a = swordAt(45);
    const b = swordAt(-45);
    return { body: a.body + b.body, parts: [...a.parts, ...b.parts] };
  })(),
  bow: (() => {
    const limbs = sym(
      "M24 14.2C30.6 14.2 36.6 17 40.6 22C42.2 24 43.4 26.4 45.4 27.8L44.2 30.4C41.8 29.6 40.2 27.6 38.6 25.6C35 21 30 18.6 24 18.6",
    );
    const grip = rect(21.6, 12.8, 4.8, 8.6, 1.4);
    const shaft = rect(23, 8, 2, 33, 0.4);
    const head = poly(24, 2.8, 28.4, 10.8, 24, 9.4, 19.6, 10.8);
    const vanes = sym("M24 33.6L25 33.6L29.2 38.2L29.2 44.4L25 41.2L24 41.2");
    return {
      body: limbs + grip + shaft + head + vanes,
      behind: [
        {
          d: "M44.6 29.4L24 40.4L3.4 29.4",
          tone: "shine",
          line: 0.9,
          opacity: 0.95,
        },
      ],
      parts: [
        {
          d: sym(
            "M24 18.6C30 18.6 35 21 38.6 25.6C40.2 27.6 41.8 29.6 44.2 30.4L44.9 28.8C41 27 39.4 23.4 35 20.6C31.6 18.4 28 17.2 24 17.2",
          ),
          tone: "deep",
          opacity: 0.6,
        },
        { d: shaft, tone: "base", edge: true },
        { d: vanes, tone: "crest", edge: true },
        { d: head, tone: "steel", edge: true },
        { d: grip, tone: "ink", opacity: 0.7 },
        {
          d: "M22.2 15L25.8 14.2M22.2 17.4L25.8 16.6M22.2 19.8L25.8 19",
          tone: "shine",
          line: 0.55,
          opacity: 0.5,
          fine: true,
        },
      ] as EmblemPart[],
    };
  })(),
  "royal-crown": {
    body:
      sym(
        "M24 9.6L28.6 22.2L33.8 13.6L37.4 24.2L43.4 15.4L40.6 32.6L40.6 40.4C40.6 41.6 39.6 42.6 38.4 42.6L24 42.6",
      ) +
      circle(24, 7.6, 2.7) +
      both(circle(33.8, 11.6, 2.4)) +
      both(circle(43.6, 13.2, 2.4)),
    parts: [
      { d: rect(0, 32.8, 48, 12), tone: "deep", opacity: 0.55 },
      { d: "M7.4 32.8L40.6 32.8", tone: "ink", line: 0.9, opacity: 0.6 },
      {
        d: "M7.8 34.1L40.2 34.1",
        tone: "shine",
        line: 0.6,
        opacity: 0.55,
        fine: true,
      },
      {
        d: poly(24, 34.6, 27.4, 37.7, 24, 40.8, 20.6, 37.7),
        tone: "crest",
        edge: true,
      },
      {
        d: both(circle(32.4, 37.7, 1.7)),
        tone: "crest",
        edge: true,
      },
      {
        d: circle(23.1, 6.7, 0.7) + both(circle(33, 10.8, 0.6)),
        tone: "shine",
        opacity: 0.8,
        fine: true,
      },
    ],
  },
  cup: {
    body:
      sym(
        "M24 6.4L35.8 6.4C35.8 16.4 33.4 23.6 27.4 26.4L26 29.6C26 31.4 27.4 32.6 30.2 33.6L30.6 35.4L33.6 35.4L33.6 42.6L24 42.6",
      ) +
      both(
        "M35.2 9.6C41.6 8.6 44.2 12 43.2 16.4C42.2 20.8 38.6 23.4 33 24L33.8 21C37.6 20.2 39.8 18.6 40.4 15.8C41 13 39.2 12 35.4 12.6Z",
      ),
    parts: [
      {
        d: "M24 6.4L24 26.6C21.6 26 20 25 18.4 23.4C14.4 19.6 12.4 14 12.2 6.4Z",
        tone: "sheen",
      },
      { d: rect(0, 6.4, 48, 2.6), tone: "deep", opacity: 0.65 },
      { d: star(24, 15.6, 5, 4.9, 2.1), tone: "crest", edge: true },
      { d: rect(0, 35.4, 48, 8), tone: "deep", opacity: 0.6 },
      {
        d: rect(19.4, 37.6, 9.2, 2.8, 0.6),
        tone: "steel",
        edge: true,
        fine: true,
      },
    ],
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
    parts: [
      {
        d: poly(
          32.8,
          3.6,
          26.2,
          20,
          36.2,
          20,
          18.2,
          44.4,
          28.4,
          22.6,
          23.4,
          22.6,
        ),
        tone: "deep",
        opacity: 0.5,
      },
      {
        d: "M29.4 6.4L16.4 24.6M30.6 22.4L21.6 36.4",
        tone: "shine",
        line: 0.8,
        opacity: 0.6,
        fine: true,
      },
    ],
  },
  fire: {
    body: sym(
      "M24 3.6C27.4 9 33.4 12.4 35.8 19C37 22.4 36.8 25.4 35.8 27.6C38 26.4 39 23.6 38.8 20.6C42.6 25 43.4 31.2 40.8 35.8C37.8 41.2 31.6 44.4 24 44.4",
    ),
    parts: [
      {
        d: sym(
          "M24 17.6C26.6 22.4 31.4 25.2 31.6 30.8C31.8 36 28.4 39.8 24 39.8",
        ),
        tone: "glow",
      },
      {
        d: sym("M24 27.4C25.6 30 27.6 31.6 27.6 34C27.6 36.2 26 37.6 24 37.6"),
        tone: "shine",
        opacity: 0.9,
      },
    ],
  },
  bullseye: (() => {
    const shaft = move(turn(rect(23, 4.6, 2, 20, 0.4), 45), -1.6, 1.6);
    const vanes = move(
      turn(sym("M24 2.6L25 2.6L28.6 6.2L28.6 11.2L25 8.6L24 8.6"), 45),
      -1.6,
      1.6,
    );
    return {
      body: circle(22.4, 25.6, 18.8) + shaft + vanes,
      parts: [
        { d: circle(22.4, 25.6, 13.6), tone: "crest", edge: true },
        { d: circle(22.4, 25.6, 8.8), tone: "base", edge: true },
        { d: circle(22.4, 25.6, 4), tone: "crest", edge: true },
        { d: shaft, tone: "steel", edge: true },
        { d: vanes, tone: "base", edge: true },
        {
          d: "M8.8 17.4A15.8 15.8 0 0 1 15.4 10.6",
          tone: "shine",
          line: 0.8,
          opacity: 0.55,
          fine: true,
        },
      ] as EmblemPart[],
    };
  })(),
  "sword-shield": (() => {
    const shield = sym(
      "M24 9.6C29 11.6 34.4 12.4 39.6 11.8L39.6 24C39.6 33 33.4 39.6 24 43.6",
    );
    const blade = poly(24, 41.4, 26.2, 37.6, 26.2, 17, 21.8, 17, 21.8, 37.6);
    const guard = sym("M24 12.8L39 12.8L42.4 14.8L39 16.8L24 16.8");
    return {
      body:
        shield + guard + rect(22.4, 6.8, 3.2, 6.4, 0.8) + circle(24, 5.4, 2.6),
      parts: [
        {
          d: "M24 9.6L24 43.6C14.6 39.6 8.4 33 8.4 24L8.4 11.8C13.6 12.4 19 11.6 24 9.6Z",
          tone: "sheen",
        },
        {
          d: grow(shield, 0.8, 24, 26),
          tone: "shine",
          line: 0.8,
          opacity: 0.45,
          fine: true,
        },
        { d: blade, tone: "steel", edge: true },
        {
          d: poly(24, 41.4, 26.2, 37.6, 26.2, 17, 24, 17),
          tone: "steelDeep",
          opacity: 0.6,
        },
        { d: "M24 19L24 36.4", tone: "shine", line: 0.7, fine: true },
        { d: guard, tone: "base", edge: true },
        {
          d: "M22.6 8.8L25.4 8M22.6 11L25.4 10.2",
          tone: "ink",
          line: 0.6,
          fine: true,
        },
        { d: circle(24, 5.4, 1.2), tone: "crest", fine: true },
      ] as EmblemPart[],
    };
  })(),
  "rocket-ship": (() => {
    const fin =
      "M32.4 28.4L38.6 34.4C39.3 35.1 39.6 35.9 39.6 36.9L39.6 42.4L32.4 38.6Z";
    const flame = sym("M24 40C25.6 40 27 40.2 27 41.4C27 43 25.6 44.4 24 46");
    return {
      body:
        sym(
          "M24 3.4C29.8 7.6 32.4 14 32.4 22.6L32.4 28.4L38.6 34.4C39.3 35.1 39.6 35.9 39.6 36.9L39.6 42.4L32.4 38.6L29.2 38.6L28.4 40.8L24 40.8",
        ) + flame,
      parts: [
        {
          d: "M24 3.4L24 40.8L19.6 40.8L18.8 38.6L15.6 38.6L15.6 22.6C15.6 14 18.2 7.6 24 3.4Z",
          tone: "sheen",
        },
        { d: rect(0, 0, 48, 10.6), tone: "crest", opacity: 0.95 },
        { d: "M18.2 10.6L29.8 10.6", tone: "ink", line: 0.8, opacity: 0.5 },
        { d: both(fin), tone: "crest", edge: true },
        { d: circle(24, 19, 4.4), tone: "steel", edge: true },
        { d: circle(24, 19, 2.9), tone: "ink", opacity: 0.85 },
        {
          d: circle(23.1, 18.1, 0.9),
          tone: "shine",
          opacity: 0.85,
          fine: true,
        },
        { d: flame, tone: "glow" },
        { d: rect(0, 38.6, 48, 2.4), tone: "ink", opacity: 0.45 },
      ] as EmblemPart[],
    };
  })(),
  dice: {
    body: DIE.body,
    parts: [
      { d: DIE.top, tone: "shine", opacity: 0.22 },
      { d: DIE.right, tone: "deep", opacity: 0.6 },
      {
        d: DIE.edge,
        tone: "shine",
        line: 0.7,
        opacity: 0.55,
        fine: true,
      },
      { d: DIE.one, tone: "crest", edge: true },
      { d: DIE.rest, tone: "ink", opacity: 0.8 },
    ],
  },
} satisfies Record<string, Emblem>;

/* ---------- Sky: the starling's sky ---------- */

export const CREST_SKY = {
  starling: {
    // seen from below in flight: the starling's triangle wings and short
    // square tail, its yellow beak and the pale speckles of its winter coat
    body: sym(
      "M24 3.2L25.7 8.2C27.4 9 28.2 10.8 27.9 12.8L28 14.2C33.4 13.4 40.2 16 45.8 21.6L41.2 23.4L42.2 24.8L36.6 25.8L37.4 27.2L29.6 28.2C28.8 29.4 28.4 30.6 28.5 32L29.9 38.8L27 38.2L25.6 39.6L24 38.8",
    ),
    parts: [
      {
        d: both(
          "M28.2 15.2C33.8 15 39.4 17.6 43.4 21.2C38.6 21.4 33.6 21.6 28.6 22.2Z",
        ),
        tone: "crest",
        opacity: 0.6,
      },
      {
        d: both("M30.4 24.6L37.6 24.2M29.8 26.8L34.4 26.6"),
        tone: "ink",
        line: 0.55,
        opacity: 0.45,
        fine: true,
      },
      { d: sym("M24 3.2L25.7 8.2L24 7.6"), tone: "gold", edge: true },
      {
        d:
          both(circle(31.6, 18.6, 0.55) + circle(35.4, 19.4, 0.5)) +
          circle(24, 17.6, 0.6) +
          both(circle(25.6, 22.4, 0.5)) +
          circle(24, 27, 0.55) +
          both(circle(26.2, 31.4, 0.45)),
        tone: "shine",
        opacity: 0.75,
        fine: true,
      },
    ],
  },
  feather: {
    body: "M17.2 44.8L18.6 40.4C14.2 33.8 13.8 24.8 18.4 16.8C22.4 10 28 5.4 33.8 3.4C36.2 10 36.2 18 33.4 24.8L36.8 26.6C34.6 31.6 30.4 35.8 24.6 38.6L20.4 40.6L18.8 45.2Z",
    parts: [
      {
        d: "M18.6 40.4C14.2 33.8 13.8 24.8 18.4 16.8C22.4 10 28 5.4 33.8 3.4C30 9.6 26 17 23.4 24.6C21.4 30.4 20.2 35.4 19.6 40.2Z",
        tone: "deep",
        opacity: 0.5,
      },
      { d: "M18 44.2C20.6 31.6 25 17.6 33.2 4.6", tone: "steel", line: 1.3 },
      {
        d: "M23.4 24.6L17.6 22.4M21.6 30.6L16.4 30.4M26 17.6L21.4 14.2M28.4 20.6L34 20M26.2 27.6L31.6 28.6",
        tone: "ink",
        line: 0.55,
        opacity: 0.4,
        fine: true,
      },
      { d: "M33.4 24.8L27.6 27.4", tone: "ink", line: 0.8, opacity: 0.6 },
    ],
  },
  wings: {
    body:
      both(
        "M25.6 30.4C27 20.4 33 12 45.4 8.2C45.2 12.4 43.8 15 41.8 16.6L44.4 17C42.8 21.2 40.2 23.2 37.2 24.4L39.4 25.4C36.8 28.8 33.2 30.4 30.2 30.8L31.8 32.2C29.8 34 27.6 34.6 25.6 34.4Z",
      ) + circle(24, 31.6, 4.6),
    parts: [
      {
        d: both(
          "M25.6 30.4C27 20.4 33 12 45.4 8.2C45.2 12.4 43.8 15 41.8 16.6C37 18 32 21.4 28.6 26.6C27.4 28.4 26.6 29.6 25.6 30.4Z",
        ),
        tone: "deep",
        opacity: 0.4,
      },
      {
        d: both(
          "M41.6 16.8C36.6 18.6 32 22 28.8 26.6M37.2 24.4C33.8 26 30.8 28 28.6 30.6",
        ),
        tone: "ink",
        line: 0.7,
        opacity: 0.5,
      },
      {
        d: both("M44.2 10.2C37.6 12.6 32.4 16.4 29.2 21.4"),
        tone: "shine",
        line: 0.6,
        opacity: 0.5,
        fine: true,
      },
      { d: circle(24, 31.6, 4.6), tone: "steel", edge: true },
      { d: circle(24, 31.6, 3.1), tone: "crest" },
      { d: circle(23, 30.6, 0.9), tone: "shine", opacity: 0.8, fine: true },
    ],
  },
  crescent: {
    body: crescent(22.8, 24.6, 18.6, 30.8, 18.4, 15),
    parts: [
      {
        d: crescent(22.8, 24.6, 18.6, 25.2, 22.2, 17.8),
        tone: "deep",
        opacity: 0.45,
      },
      {
        d:
          circle(12.4, 26.2, 2.3) +
          circle(18.4, 35.8, 1.6) +
          circle(11.2, 18.2, 1.2),
        tone: "deep",
        opacity: 0.6,
        fine: true,
      },
    ],
  },
  comet: (() => {
    const fit = (d: string) => move(grow(d, 0.94), 0.8, 0.2);
    const tail = fit(
      "M23.6 37.2C17 33.8 10.4 28 4.6 19.4C10.4 23 15.6 25 20.2 25.6C14.4 20 10 13.4 6.4 5.2C13.6 10.8 19.4 15 24.6 17.8C22.8 13.4 20.4 9.6 17.6 5.8C24.6 9.8 30 15.4 34.8 22.8Z",
    );
    const head = fit(circle(31.2, 31, 9.6));
    return {
      body: tail + head,
      parts: [
        { d: tail, tone: "deep", opacity: 0.35 },
        {
          d: fit(
            "M8.6 8.6C13.8 14.8 18.6 19.4 24.2 22.6M20.6 8.6C23.6 12.4 25.6 15.8 27.4 19.6M8 21.4C13 25.4 18 28.4 22.4 30",
          ),
          tone: "shine",
          line: 0.7,
          opacity: 0.5,
          fine: true,
        },
        { d: head, tone: "base", edge: true },
        { d: fit(circle(32.4, 29.8, 5.6)), tone: "glow" },
        { d: fit(circle(33.4, 28.8, 2.4)), tone: "shine", opacity: 0.9 },
      ] as EmblemPart[],
    };
  })(),
  "north-star": (() => {
    const big = [
      [24, 2.8],
      [28.2, 19.8],
      [44.6, 24],
      [28.2, 28.2],
      [24, 45.2],
      [19.8, 28.2],
      [3.4, 24],
      [19.8, 19.8],
    ];
    const small = starPts(24, 24, 4, 14.4, 4.2, -45);
    return {
      body: poly(...small.flat()) + poly(...big.flat()),
      parts: [
        { d: poly(...small.flat()), tone: "steel", edge: true },
        { d: facets(small, 24, 24), tone: "steelDeep", opacity: 0.6 },
        { d: poly(...big.flat()), tone: "base", edge: true },
        { d: facets(big, 24, 24), tone: "deep", opacity: 0.6 },
        { d: circle(24, 24, 2.6), tone: "crest", edge: true },
      ] as EmblemPart[],
    };
  })(),
  storm: (() => {
    const cloud =
      circle(15.6, 22.2, 7) +
      circle(25, 16.6, 9.6) +
      circle(34, 21.6, 7.6) +
      rect(8.6, 19.6, 33, 10.4, 5.2);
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
      body: cloud + bolt,
      parts: [
        { d: cloud, tone: "steel" },
        {
          d: "M8.8 24.4L41.4 24.4L41.4 24.8C41.4 27.7 39.1 30 36.2 30L13.8 30C10.9 30 8.6 27.7 8.6 24.8Z",
          tone: "steelDeep",
          opacity: 0.75,
        },
        {
          d: "M12.4 17.4A7 7 0 0 1 17.4 15.4M20 10.4A9.6 9.6 0 0 1 28.6 8",
          tone: "shine",
          line: 0.8,
          opacity: 0.8,
          fine: true,
        },
        { d: bolt, tone: "base", edge: true },
        {
          d: "M27.6 27.4L22.2 35.2",
          tone: "shine",
          line: 0.7,
          opacity: 0.6,
          fine: true,
        },
      ] as EmblemPart[],
    };
  })(),
} satisfies Record<string, Emblem>;

/* ---------- Levant: home ---------- */

/** The jasmine of the Syria liberation badge, five petals round a heart */
const JASMINE =
  "M24 24.6L16.43 14Q17.67 4.14 24 3.6Q30.33 4.14 31.57 14ZM24 24.6L31.74 14.13Q41.51 12.26 43.97 18.11Q45.42 24.3 36.42 28.52ZM24 24.6L36.35 28.73Q41.15 37.43 36.34 41.59Q30.91 44.88 24.11 37.62ZM24 24.6L23.89 37.62Q17.09 44.88 11.66 41.59Q6.85 37.43 11.65 28.73ZM24 24.6L11.58 28.52Q2.58 24.3 4.03 18.11Q6.49 12.26 16.26 14.13ZM24 17.1A7.5 7.5 0 1 1 24 32.1A7.5 7.5 0 1 1 24 17.1Z";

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

export const CREST_LEVANT = {
  jasmine: {
    body: JASMINE,
    parts: [
      { d: JASMINE, tone: "pearl" },
      {
        d: "M24 18.6L24 8.6M29.71 22.75L39.22 19.66M27.53 29.45L33.4 37.54M20.47 29.45L14.6 37.54M18.29 22.75L8.78 19.66",
        tone: "steelDeep",
        line: 0.9,
        opacity: 0.8,
        fine: true,
      },
      { d: circle(24, 24.6, 7.2), tone: "base", edge: true },
      { d: circle(24, 24.6, 3.6), tone: "crest", edge: true },
      {
        d: [0, 72, 144, 216, 288]
          .map((a) => turn(circle(24, 19.2, 0.75), a, 24, 24.6))
          .join(""),
        tone: "shine",
        opacity: 0.9,
        fine: true,
      },
    ],
  },
  khatam: {
    body: KHATAM.body,
    parts: [
      { d: KHATAM.corners, tone: "deep", opacity: 0.6 },
      {
        d: KHATAM.inner,
        tone: "shine",
        line: 0.8,
        opacity: 0.5,
        fine: true,
      },
      { d: circle(24, 24, 6.4), tone: "steel", edge: true },
      { d: star(24, 24, 8, 4.6, 3.2, -67.5), tone: "crest", edge: true },
    ],
  },
  lantern: {
    holes: circle(24, 5.6, 1.6, true),
    body:
      circle(24, 5.6, 3.2) +
      sym(
        "M24 8.4C26 8.4 27.6 9.4 28.4 11L31.2 14.4L34.4 15.6L32.6 17.6C34.6 21.2 35.2 26 34 31L35.8 32.6L33.2 34.6C31.2 37.6 28.2 39.6 26 41L25.2 43.4L24 45.4",
      ),
    parts: [
      {
        d: sym(
          "M24 8.4C26 8.4 27.6 9.4 28.4 11L31.2 14.4L34.4 15.6L32.6 17.6L24 17.6",
        ),
        tone: "deep",
        opacity: 0.55,
      },
      {
        d: sym(
          "M24 31.8L35 31.8L35.8 32.6L33.2 34.6C31.2 37.6 28.2 39.6 26 41L25.2 43.4L24 45.4",
        ),
        tone: "deep",
        opacity: 0.55,
      },
      {
        d: sym("M24 19.4C25.8 19.4 27.2 20.6 27.2 22.6L27.2 30.2L24 30.2"),
        tone: "crest",
        edge: true,
      },
      {
        d: both("M28.8 20C30.6 20.6 31.6 22 31.8 24L31.8 30.2L28.8 30.2Z"),
        tone: "crest",
        edge: true,
      },
      { d: ellipse(24, 26.4, 1.5, 2.4), tone: "glow" },
      {
        d: "M15.4 17.6L32.6 17.6M14 31.8L34 31.8",
        tone: "shine",
        line: 0.6,
        opacity: 0.5,
        fine: true,
      },
      { d: sym("M24 11.6L25.8 13.4L24 15.2"), tone: "crest", fine: true },
    ],
  },
  khanjar: (() => {
    const pommel = rect(16, 3.6, 16, 4.6, 2.3);
    const guard = rect(17.2, 15.2, 13.6, 3.6, 1.5);
    const tip = circle(39.4, 37.4, 2.8);
    return {
      body:
        pommel +
        poly(21, 8, 27, 8, 28, 15.8, 20, 15.8) +
        guard +
        "M19.6 18.6L19.6 29.6C19.6 38.8 25.6 44.6 33.2 44.2C37 44 39.6 41.4 40.2 38C38.6 39.4 37 39.8 35.2 39.6C30.8 39 28.4 35 28.4 29L28.4 18.6Z" +
        tip,
      parts: [
        {
          d: "M24.4 18.6L28.4 18.6L28.4 29C28.4 35 30.8 39 35.2 39.6C37 39.8 38.6 39.4 40.2 38C39.6 41.4 37 44 33.2 44.2C30 41.4 28 38.2 27.2 34.2C24.8 31 24.4 26 24.4 18.6Z",
          tone: "deep",
          opacity: 0.5,
        },
        {
          d: rect(18.8, 22, 10.4, 2.6, 0.4) + rect(18.8, 27.6, 10.4, 2.6, 0.4),
          tone: "steel",
          edge: true,
        },
        {
          d: turn(rect(27.4, 35.8, 10, 2.6, 0.4), 40, 32, 37),
          tone: "steel",
          edge: true,
        },
        { d: tip, tone: "steel", edge: true },
        { d: pommel, tone: "steel", edge: true },
        { d: guard, tone: "steel", edge: true },
        {
          d: "M21.8 10.4L26.2 9.6M21.6 13.2L26.4 12.4",
          tone: "ink",
          line: 0.7,
          opacity: 0.6,
          fine: true,
        },
        { d: circle(24, 5.8, 1.2), tone: "crest", edge: true, fine: true },
        {
          d: poly(24, 15.8, 25.4, 17.1, 24, 18.4, 22.6, 17.1),
          tone: "crest",
          fine: true,
        },
      ] as EmblemPart[],
    };
  })(),
  saker: (() => {
    // a hooded falcon, as Arab falconers keep them
    const hood =
      "M22.6 7.6C26 6.6 30.6 7.6 33.4 10.6C34.4 11.8 34.8 13.4 34.8 14.6C33 16.8 31 18.6 28.4 19.8C24 21.6 19 22 15.6 22.6C16.4 16 18.6 10.4 22.6 7.6Z";
    const beak =
      "M34.6 14.4L35.2 14.2C38.6 15 40.6 18 40.4 21.6C40.3 22.8 39.6 23.6 38.6 24C38.6 22.6 37.8 21.8 36.6 21.8L34.6 22.2C33.6 20 33.6 17 34.6 14.4Z";
    return {
      body: mirror(
        "M24.6 2.6C26.4 3.6 26.8 5.4 26 7C30.6 7.6 33.6 10.6 34.6 14.4L35.2 14.2C38.6 15 40.6 18 40.4 21.6C40.3 22.8 39.6 23.6 38.6 24C38.6 22.6 37.8 21.8 36.6 21.8L34.6 22.2C33.4 23.6 32.8 25.4 33 27.4C33.4 32 35.4 37.8 38 43.4L33.4 42.2L31.2 45L27.2 42L23.4 45L20.4 41.6L16.4 44.4L14.8 40.2L10.6 41.8C11.4 35 12.8 28.8 15.6 22.6C16.4 16 18.6 10.4 22.6 7.6C22.4 5.6 23.2 3.8 24.6 2.6Z",
      ),
      parts: [
        {
          d: mirror(
            "M15.6 22.6C20 24 24.6 28 27.4 33.4C29.4 37.2 30.4 40.6 31.2 45L27.2 42L23.4 45L20.4 41.6L16.4 44.4L14.8 40.2L10.6 41.8C11.4 35 12.8 28.8 15.6 22.6Z",
          ),
          tone: "deep",
          opacity: 0.55,
        },
        {
          d: mirror(
            "M18.4 30.6C20.6 32 22.4 34 23.6 36.4M15.4 35.4C17 36.4 18.4 38 19.2 39.8",
          ),
          tone: "ink",
          line: 0.55,
          opacity: 0.4,
          fine: true,
        },
        {
          d: mirror(
            "M33 22.6C32 24.4 31.6 26.4 31.8 28.6L30.4 27.4C30.2 25.4 30.8 23.4 32 22Z",
          ),
          tone: "ink",
          opacity: 0.75,
        },
        { d: mirror(hood), tone: "crest", edge: true },
        {
          d: mirror("M33.2 16.4C30.6 18.8 25.8 20.4 17.4 21.4"),
          tone: "shine",
          line: 0.55,
          opacity: 0.75,
          dash: "1 1",
          fine: true,
        },
        { d: mirror(circle(28.4, 13.2, 1.7)), tone: "gold", edge: true },
        {
          d: mirror(
            "M24.6 2.6C26.4 3.6 26.8 5.4 26 7C25 7.1 23.8 7.3 22.6 7.6C22.4 5.6 23.2 3.8 24.6 2.6Z",
          ),
          tone: "gold",
          edge: true,
        },
        { d: mirror(beak), tone: "ink", opacity: 0.7, edge: true },
        {
          d: mirror("M35.6 15.4C37.8 16.4 39.2 18.4 39.4 20.8"),
          tone: "shine",
          line: 0.6,
          opacity: 0.6,
          fine: true,
        },
      ] as EmblemPart[],
    };
  })(),
  horse: (() => {
    // the Arabian's dished face and arched neck, cut clean, in a bridle
    const head =
      "M27.4 3C29 5 29.8 7.2 29.6 9.6C32.2 10.6 34.2 12.4 35.4 14.8C36.4 16.8 37.2 18.6 38.8 20.6C40.4 22.4 41.8 24 42.4 26C42.9 27.6 42.6 29.2 41.4 30.2C40 31.3 38 31.7 36.4 31.1C34.4 30.4 33 29 31.4 27.4C30.4 26.2 29.4 25.2 28.4 24.8C27.4 28 27.2 31.4 27.8 34.8C28.2 37 28.8 38.8 29.8 40.6L10.8 36.8C11 30.8 13.2 24.6 17.6 18.4C19.6 15 21.8 11.6 23.6 9.2C23.4 6.8 23.8 4.8 24.8 3.4C25.6 3.9 26.4 4.6 26.9 5.4C27 4.6 27.1 3.8 27.4 3Z";
    const mane =
      "M24 8.8C19.6 9.2 15.4 12.4 12.6 17.4L15.6 17.2C12.4 21.2 10.2 26 9.4 31.2L12.4 30C10.8 32.4 9.8 34.6 9.4 36.6L14 37.6C14.2 29 17.6 21.2 24.6 11.8Z";
    const lock =
      "M26.4 8.2C28.6 9.2 29.8 11.2 29.6 13.6C28.6 12.4 27.2 11.6 25.6 11.2Z";
    return dexter({
      body: head + mane,
      parts: [
        {
          d: "M28.4 24.8C27.4 28 27.2 31.4 27.8 34.8C28.2 37 28.8 38.8 29.8 40.6L10.8 36.8C16 37 21.6 34.4 24.6 30C25.8 28.2 27 26.4 28.4 24.8Z",
          tone: "deep",
          opacity: 0.5,
        },
        {
          d: "M28.6 19.6C31.6 19.4 33.6 22 33.4 25.4C33.2 27.4 32.2 28.6 31.4 27.4C30.4 26.2 29.4 25.2 28.4 24.8C27.2 23.4 27.2 21 28.6 19.6Z",
          tone: "deep",
          opacity: 0.3,
        },
        {
          d: "M35.4 14.8C36.4 16.8 37.2 18.6 38.8 20.6C40.4 22.4 41.8 24 42.4 26L41.2 26.2C40 23.8 38 22 36.6 19.6C35.8 18.2 35.2 16.6 35.4 14.8Z",
          tone: "shine",
          opacity: 0.3,
        },
        { d: mane + lock, tone: "deep", opacity: 0.75 },
        {
          d: "M24 8.8C19.6 9.2 15.4 12.4 12.6 17.4L15.6 17.2C12.4 21.2 10.2 26 9.4 31.2L12.4 30C10.8 32.4 9.8 34.6 9.4 36.6",
          tone: "crest",
          line: 1.1,
        },
        {
          d: "M20.4 13.4C16.6 17.6 14 23 12.6 28.6M18.6 20.6C16.8 24.6 15.8 28.8 15.4 33",
          tone: "ink",
          line: 0.55,
          opacity: 0.4,
          fine: true,
        },
        {
          d: "M27 5.6C27.8 6.8 28.2 8.2 28 9.6L26.2 8.8C26.4 7.6 26.6 6.6 27 5.6Z",
          tone: "ink",
          opacity: 0.45,
        },
        {
          d: "M29.4 10.8L35.2 26.4M39.8 21.6L34 29.8M29.4 10.8L28.4 24.6",
          tone: "crest",
          line: 1.1,
        },
        { d: circle(35.2, 26.4, 1.15), tone: "steel", edge: true },
        {
          d: "M31.2 17.6C32.2 16.2 34.6 16 35.8 17.3C34.8 18.9 32.4 19 31.2 17.6Z",
          tone: "ink",
          opacity: 0.9,
        },
        { d: circle(33.9, 17.3, 0.5), tone: "crest" },
        { d: circle(33.3, 16.9, 0.38), tone: "shine", opacity: 0.95 },
        {
          d: "M31 16.4C32.4 15.2 34.6 15 36 16",
          tone: "ink",
          line: 0.55,
          opacity: 0.6,
          fine: true,
        },
        {
          d: "M39.6 26.6C40.8 26.8 41.6 27.8 41.6 29C40.4 28.9 39.6 27.8 39.6 26.6Z",
          tone: "ink",
          opacity: 0.85,
        },
        {
          d: "M41.2 30.4L38.2 30.6",
          tone: "ink",
          line: 0.6,
          opacity: 0.6,
          fine: true,
        },
      ],
    });
  })(),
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
    const stem = band([9.4, 44.6, 14, 36, 23, 22, 37.8, 7], 3, 1.6);
    const fruit = ellipse(31.4, 26.2, 3.6, 4.2) + ellipse(25.6, 32.4, 3.4, 4);
    return {
      body: stem + L.map((l) => leaf(...l)).join("") + fruit,
      parts: [
        { d: stem, tone: "deep", opacity: 0.8 },
        {
          d: L.map(([x, y, a, len, , b]) => vein(x, y, a, len, b)).join(""),
          tone: "deep",
          line: 0.8,
          opacity: 0.8,
          fine: true,
        },
        { d: fruit, tone: "crest", edge: true },
        {
          d: circle(30.2, 24.6, 1) + circle(24.5, 30.8, 0.9),
          tone: "shine",
          opacity: 0.8,
          fine: true,
        },
      ] as EmblemPart[],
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
    const trunk = band([24, 15, 24.6, 24, 26, 34, 24.4, 44.6], 3.4, 5.6);
    const dates =
      circle(21.2, 19.6, 1.8) + circle(24, 20.6, 1.8) + circle(26.8, 19.6, 1.8);
    return {
      body: trunk + F.map((f) => leaf(...f)).join("") + dates,
      parts: [
        { d: trunk, tone: "deep", opacity: 0.7 },
        {
          d: "M22.6 23.4L26.2 22.2M22.8 27.6L26.6 26.4M23.2 31.8L27 30.6M23.2 36L27 34.8M22.8 40.2L26.8 39",
          tone: "ink",
          line: 0.6,
          opacity: 0.5,
          fine: true,
        },
        {
          d: F.slice(1, 5)
            .map(([x, y, a, len, , b]) => vein(x, y, a, len, b))
            .join(""),
          tone: "deep",
          line: 0.7,
          opacity: 0.8,
          fine: true,
        },
        { d: dates, tone: "crest", edge: true },
      ] as EmblemPart[],
    };
  })(),
} satisfies Record<string, Emblem>;

/** The viper's diamonds, eye and fang */
const VIPER_PARTS: EmblemPart[] = [
  {
    d:
      poly(15.2, 23.2, 17.2, 26.2, 15.2, 29.2, 13.2, 26.2) +
      poly(22.2, 30.2, 25, 32.4, 22.4, 35.2, 19.6, 32.8) +
      poly(31.2, 32.2, 34.4, 33.6, 32.6, 36.6, 29.6, 35) +
      poly(34.2, 39.6, 36, 42.2, 33, 43.8, 31.4, 41.2) +
      poly(24.6, 42.2, 26.6, 44.2, 24.4, 45.8, 22.6, 43.8),
    tone: "crest",
    edge: true,
    fine: true,
  },
  {
    d: "M33 17.2C30.4 19.2 26.6 21.6 22 22.8C18.8 23 17 20.4 16.6 17C21 18.6 27.6 17.8 33 15.6Z",
    tone: "deep",
    opacity: 0.6,
  },
  {
    d: "M26.6 10.4L34.6 10.4L32.6 12.6C30 13 28 12.2 26.6 10.4Z",
    tone: "ink",
    opacity: 0.85,
  },
  { d: ellipse(30.4, 12.6, 1.3, 1.4), tone: "crest", edge: true },
  { d: ellipse(30.4, 12.6, 0.35, 1.1), tone: "ink", opacity: 0.95 },
  { d: circle(41.2, 13, 0.55), tone: "ink", opacity: 0.8 },
  {
    d: "M39.2 16.8L33 17.2",
    tone: "ink",
    line: 0.6,
    opacity: 0.7,
  },
  {
    d: "M36.6 16.9L37.8 16.8L37.1 19.4Z",
    tone: "shine",
    opacity: 0.95,
  },
];

/* ---------- Beasts: side profiles, facing dexter ---------- */

export const CREST_BEASTS = {
  "wolf-head": dexter({
    body: "M24.6 3.6L28.4 12C30.6 12.2 33 13.2 35 15.2C37.6 16.6 40.6 17.8 43.4 19C44.8 19.6 45.2 21.4 44.2 22.6L41.6 23.6L41.2 27.2C40.8 28.6 39.4 29.8 37.6 30.4C35.8 31.2 33.6 31.8 31.6 32.2L33 34.6L30.4 34.8L31.4 40.2L11.4 36.2L10 32L12.4 31.2L9.6 26.8L12.6 26.2L11.4 21.6L14.6 20.4C14.8 17.2 16 14.6 17.8 12.6L19.4 5.4L22 10Z",
    parts: [
      {
        d: "M28.4 18.6C31.6 19.4 34.4 21.6 36.4 24.6L33.6 25.6C30.4 27.6 26 28.6 21.6 28.2C23.6 25.4 25.6 21.6 28.4 18.6Z",
        tone: "deep",
        opacity: 0.3,
      },
      {
        d: "M33.6 25.6L41.2 27.2C40.8 28.6 39.4 29.8 37.6 30.4C35.8 31.2 33.6 31.8 31.6 32.2L33 34.6L30.4 34.8L31.4 40.2L11.4 36.2L10 32L12.4 31.2C16 32.4 20 32.4 24 31C27.6 29.8 30.8 27.8 33.6 25.6Z",
        tone: "deep",
        opacity: 0.55,
      },
      {
        d: "M35 15.2C37.6 16.6 40.6 17.8 43.4 19L42.6 20.4C40 19.8 37.2 19 34.6 17.6Z",
        tone: "shine",
        opacity: 0.35,
      },
      { d: "M24.8 6.6L27.4 12L23.2 11.2Z", tone: "deep", opacity: 0.8 },
      { d: "M19.6 7.4L21.2 10.4L18.6 12.4Z", tone: "ink", opacity: 0.5 },
      {
        d: "M14.6 22.8L18.4 24.4M13.4 27.8L17.4 29.2M18 18.6L21 20.8",
        tone: "ink",
        line: 0.55,
        opacity: 0.4,
        fine: true,
      },
      {
        d: "M41.6 23.6L36.4 24.6L33.8 25.6L36.8 26.3L41.3 26.8Z",
        tone: "ink",
        opacity: 0.85,
      },
      {
        d:
          poly(38.4, 24.3, 39.8, 24.1, 39.1, 26.3) +
          poly(36.6, 26.3, 37.8, 26.5, 37.3, 25),
        tone: "steel",
        edge: true,
      },
      ...eye(
        32.4,
        17.9,
        "M28.8 16.4L35.8 15L34.6 16.2C32.6 16.2 30.6 16.6 28.8 16.4Z",
      ),
      {
        d: "M43.4 19C44.8 19.6 45.2 21.4 44.2 22.6L42.4 22.2C42 21 42.4 19.8 43.4 19Z",
        tone: "ink",
        opacity: 0.9,
      },
      { d: circle(43.6, 20, 0.35), tone: "shine", opacity: 0.8, fine: true },
      ...collar(11.4, 36.2, 31.4, 40.2),
    ],
  }),
  "lion-head": (() => {
    const fit = (d: string) => grow(d, 0.88, 24, 18);
    const mane =
      "M26 6C21.6 3.6 16 4 12.2 7.2L15.8 8.2C11 9.6 7.6 13.4 6.4 18.2L10 17.6C6.4 21.4 5 26.2 5.8 30.8L9 28.8C8.2 33.4 9.8 37.8 13 40.8L14 37.2C15.6 41.2 19 43.8 23.2 44.6L22.2 41C25.4 43 29.2 43.2 32.4 41.8L30 39.6C33.4 38.8 36 36.4 36.8 33.4L30 25L27 10Z";
    const inner =
      "M25 9C21 10.6 17.6 14.4 16.4 19.4C15 25 16.4 31.4 20.6 35.6C24.6 39.4 30.6 40 35.2 36.4L33.4 34C30 34 27 32.4 25 30C22 26.4 21.2 19.6 22.4 14.6Z";
    const face =
      "M25 9C29.6 8.6 33.4 10.6 35.6 13.8C37 15.6 39.4 16.4 41.6 17.6C43.6 18.8 44.6 20.8 44.2 23L43.8 24.4C43.2 25.6 41.8 26.2 40.4 26C40.6 27.8 40 29.4 38.6 30.4C38 32.6 36 34 33.4 34C30 34 27 32.4 25 30C22 26.4 21.2 19.6 22.4 14.6C22.8 12.4 23.6 10.4 25 9Z";
    return dexter({
      body: fit(mane + face),
      parts: [
        { d: fit(mane), tone: "deep", opacity: 0.7 },
        { d: fit(inner), tone: "deep", opacity: 0.35 },
        {
          d: fit(
            "M18.4 9.6C15.6 12.4 14.2 16 14.2 19.6M12.6 19.6C10.4 23.4 10.2 27.6 11.6 31.4M14.6 31.8C15.6 35.4 18 38.4 21.4 40.2M22.4 33.6C24.4 36.4 27.4 38.2 30.6 38.6",
          ),
          tone: "ink",
          line: 0.6,
          opacity: 0.45,
          fine: true,
        },
        {
          d: fit(
            "M26 6C21.6 3.6 16 4 12.2 7.2L15.8 8.2C11 9.6 7.6 13.4 6.4 18.2L10 17.6C6.4 21.4 5 26.2 5.8 30.8L9 28.8C8.2 33.4 9.8 37.8 13 40.8",
          ),
          tone: "crest",
          line: 1.3,
          opacity: 0.9,
        },
        { d: fit(face), tone: "base", edge: true },
        {
          d: fit(
            "M33.4 24.2C35.6 24.2 38 25 40.4 26C40.6 27.8 40 29.4 38.6 30.4C38 32.6 36 34 33.4 34C30 34 27 32.4 25 30C27.4 27 30.2 24.6 33.4 24.2Z",
          ),
          tone: "deep",
          opacity: 0.45,
        },
        {
          d: fit(
            "M35.6 13.8C37 15.6 39.4 16.4 41.6 17.6L41 19C38.6 18.2 36.6 17 35 15.4Z",
          ),
          tone: "shine",
          opacity: 0.35,
        },
        ...eye(
          30.16,
          16.42,
          fit("M26.8 14.4L35.4 13.8L33.6 15.4C31.4 15.4 28.8 15.4 26.8 14.4Z"),
        ),
        {
          d: fit(
            "M43.2 18.8C44.6 20 44.8 22.4 43.8 24L41.2 23.6C40.8 21.8 41.6 19.8 43.2 18.8Z",
          ),
          tone: "ink",
          opacity: 0.9,
        },
        {
          d: fit("M43.4 24.8C42 26 40 26.2 38.2 25.6"),
          tone: "ink",
          line: 0.7,
          opacity: 0.75,
        },
        {
          d: fit(poly(39.4, 25.9, 40.4, 25.9, 39.9, 27.6)),
          tone: "steel",
          edge: true,
          fine: true,
        },
        {
          d: fit(
            circle(38.6, 23.4, 0.45) +
              circle(36.8, 22.6, 0.4) +
              circle(37, 24.6, 0.4),
          ),
          tone: "ink",
          opacity: 0.55,
          fine: true,
        },
      ] as EmblemPart[],
    });
  })(),
  "eagle-head": dexter({
    body: "M20 6.4C26.6 5 33.6 6.8 38 11.2C41.8 14.6 44 19.2 44.2 23.8C44.3 26.3 43.4 28.2 41.8 29.2L41.2 26.6C40.6 25.5 39.6 25.2 38.6 25.6L35.6 26.2L37 28.2C34.8 29.8 31.8 30.6 28.8 30.3C27.8 33.6 28.2 37 29.4 40.2L10.6 36.4L11.4 33.2L7.6 32.4L10.8 29L6.6 27.2L10.6 24.4L7.4 21L12.2 19.6C12.6 13 15.4 8.5 20 6.4Z",
    parts: [
      {
        d: "M28.8 30.3C27.8 33.6 28.2 37 29.4 40.2L10.6 36.4L11.4 33.2L7.6 32.4L10.8 29L6.6 27.2L10.6 24.4L7.4 21L12.2 19.6C13 24 15.6 28 20 30C23 31.2 26 31.2 28.8 30.3Z",
        tone: "deep",
        opacity: 0.55,
      },
      {
        d: "M22 16.6C25.4 17.4 28.6 19.6 30.6 23C28 25 24.6 26 21 25.6C20.4 22.4 20.8 19.2 22 16.6Z",
        tone: "deep",
        opacity: 0.3,
      },
      {
        d: "M20 6.4C26.6 5 33.6 6.8 38 11.2L37 12.4C32.6 9.4 27 8 21.4 8.6Z",
        tone: "shine",
        opacity: 0.3,
      },
      {
        d: "M15.6 26.6L12.6 30.4M20.4 29.6L17.8 34M25 31.4L23.6 35.6",
        tone: "ink",
        line: 0.55,
        opacity: 0.4,
        fine: true,
      },
      {
        d: "M33.4 9C39.4 11.6 43.6 17 44.2 23.8C44.3 26.3 43.4 28.2 41.8 29.2L41.2 26.6C40.6 25.5 39.6 25.2 38.6 25.6L35.6 26.2L37 28.2C35.2 29.4 33.2 30 31.4 30.2C33 27 34.4 23 34.4 18.6C34.4 15 34 11.8 33.4 9Z",
        tone: "gold",
        edge: true,
      },
      {
        d: "M38.6 25.6L41.2 26.6L41.8 29.2C43.4 28.2 44.3 26.3 44.2 23.8L43 24.4C41.8 24.4 40.2 24.8 38.6 25.6Z",
        tone: "ink",
        opacity: 0.55,
      },
      {
        d: "M37.4 14.2C39.8 16.6 41.4 19.6 42 22.8",
        tone: "shine",
        line: 0.6,
        opacity: 0.6,
        fine: true,
      },
      { d: "M35.6 26.2L41.2 26.6", tone: "ink", line: 0.6, opacity: 0.6 },
      ...eye(
        29.8,
        15.6,
        "M24.4 12.4L34.2 12.2L32 14.4C29.4 14.8 26.6 14.4 24.4 12.4Z",
      ),
      ...collar(10.6, 36.4, 29.4, 40.2),
    ],
  }),
  "dragon-head": dexter({
    body:
      "M17.6 5.4L26.4 12.2C30.4 12 34 13.4 37.2 15.6L44 18.6C45.4 19.2 45.6 21 44.4 21.8L41.4 23.2L41.6 26.6C41.2 28.6 39.4 29.8 36.8 30.2L32 31C31.4 34 31.6 37.2 32.6 40.4L11.6 36.4L12.2 33.6L9 32.4L12.2 29.8L8.6 27.2L12.6 25.4L9.8 21.4L14.4 20.6L12.8 15.4L18.4 15.4Z" +
      "M21.2 9.4L5.6 8.2L22.8 14.6Z",
    parts: [
      {
        d: "M26.4 17.6C29.6 18.6 32.6 20.8 34.6 23.8C31.4 25.8 26.4 27.2 21.8 27C23 23.6 24.4 20.2 26.4 17.6Z",
        tone: "deep",
        opacity: 0.3,
      },
      {
        d: "M35 24.2L41.6 26.6C41.2 28.6 39.4 29.8 36.8 30.2L32 31C31.4 34 31.6 37.2 32.6 40.4L11.6 36.4L12.2 33.6C17 33.8 22.4 32 27 29C30 27.2 32.6 25.6 35 24.2Z",
        tone: "deep",
        opacity: 0.55,
      },
      {
        d: "M12.2 33.6L9 32.4L12.2 29.8L8.6 27.2L12.6 25.4L9.8 21.4L14.4 20.6L12.8 15.4L18.4 15.4C16.6 18.6 15.6 22.2 15.2 26C14.8 28.6 14.8 31.2 15.4 33.6Z",
        tone: "crest",
        edge: true,
      },
      {
        d: "M15.8 17L12.8 18.6M15 22.2L11.6 23.2M14.8 27.4L11 28.4",
        tone: "ink",
        line: 0.5,
        opacity: 0.45,
        fine: true,
      },
      {
        d: "M37.2 15.6L44 18.6L43.2 19.6L36.6 17Z",
        tone: "shine",
        opacity: 0.35,
      },
      {
        d: "M17.6 5.4L26.4 12.2L18.4 15.4ZM21.2 9.4L5.6 8.2L22.8 14.6Z",
        tone: "steel",
        edge: true,
      },
      {
        d: "M17.6 5.4L26.4 12.2L22.2 13.8ZM5.6 8.2L22.8 14.6L21.2 12Z",
        tone: "steelDeep",
        opacity: 0.6,
      },
      { d: "M41.4 23.2L35 24.2L41.6 26.4Z", tone: "ink", opacity: 0.85 },
      {
        d:
          poly(39.4, 23.5, 38.2, 23.7, 38.9, 25.2) +
          poly(37.2, 23.85, 36.2, 24, 36.8, 25) +
          poly(40.4, 26.1, 39.3, 25.7, 40, 24.7),
        tone: "steel",
        edge: true,
      },
      ...eye(
        31.4,
        17.8,
        "M26.8 16.6L35.8 14.8L34.6 16.4C32 16.8 29.4 17 26.8 16.6Z",
        "glow",
        true,
      ),
      { d: ellipse(42.4, 19.8, 0.9, 0.55), tone: "ink", opacity: 0.85 },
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
    parts: VIPER_PARTS,
  }),
  "bear-head": dexter({
    body: "M18.6 7.6C19 4.8 21.6 3.4 24.2 4.4C26 5 26.8 6.6 26.8 8.4C30.8 9 34.4 11.2 36.6 14.4C38.2 16.6 40.4 17.4 42.6 18C44.8 18.6 45.6 20.6 44.8 22.4C44.2 23.8 42.8 24.8 41.2 25L41 27C40.6 28.8 39 30 37 30.4C35.6 31.6 33.8 32.2 31.8 32.4C31.2 35 31.4 37.6 32.2 40.2L10 35.8C9.2 30.4 9.6 24.4 11.6 19C13 14.2 15.4 10.4 18.6 7.6Z",
    parts: [
      {
        d: "M41 27C40.6 28.8 39 30 37 30.4C35.6 31.6 33.8 32.2 31.8 32.4C31.2 35 31.4 37.6 32.2 40.2L10 35.8C9.6 33 9.6 30.2 10 27.4C14.4 30.4 20 31.6 26 30.8C31.2 30.2 36.4 28.6 41 27Z",
        tone: "deep",
        opacity: 0.55,
      },
      {
        d: "M18.6 7.6C15.4 10.4 13 14.2 11.6 19C10.6 21.8 10 24.6 9.8 27.6C13.6 24 16.8 19 18.6 13.4C19.4 11 19.4 9.2 18.6 7.6Z",
        tone: "deep",
        opacity: 0.3,
      },
      {
        d: "M36.6 18.6C38.8 18.8 41 19.4 42.6 20.2C42.4 22.4 42 23.8 41.2 25L41 27C38.4 27.6 35.6 27.4 33.6 26.4C33.6 23.4 34.6 20.4 36.6 18.6Z",
        tone: "shine",
        opacity: 0.28,
      },
      { d: circle(22.4, 7.6, 2.1), tone: "deep", opacity: 0.8 },
      {
        d: "M26.4 12.6C29.8 12 33.6 13 36 15.4L34.6 16.6C32 15.2 29 14.6 26.4 15Z",
        tone: "deep",
        opacity: 0.5,
      },
      {
        d: "M14.4 22.6L16.8 25.8M12.6 28.4L15.8 30.6M19 18.6L21.4 21.6",
        tone: "ink",
        line: 0.55,
        opacity: 0.4,
        fine: true,
      },
      ...eye(
        31.4,
        17.6,
        "M27.8 15L35 15.4L33.2 16.6C31.2 16.4 29.4 16 27.8 15Z",
      ),
      {
        d: "M42.4 18.2C44.4 18.6 45.4 20.6 44.6 22.2L41.8 21.8C41.2 20.4 41.4 19 42.4 18.2Z",
        tone: "ink",
        opacity: 0.9,
      },
      { d: circle(43, 19.2, 0.4), tone: "shine", opacity: 0.8, fine: true },
      {
        d: "M41.2 25C39.4 25.8 37.4 25.9 35.4 25.4",
        tone: "ink",
        line: 0.8,
        opacity: 0.75,
      },
      {
        d: poly(38.4, 25.5, 39.6, 25.4, 39, 27.2),
        tone: "steel",
        edge: true,
      },
      ...collar(10, 35.8, 32.2, 40.2),
    ],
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

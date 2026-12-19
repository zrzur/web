/**
 * Progress bars in bot cards, design C (proposal 0050, Maher 2026-12-18):
 * 14 rounded segments, the current time at the start and the total at the
 * end, starting on the interface's side (mirrored in Arabic).
 *
 * - A bot can send a live `progress` field: the bar moves by itself, once
 *   a second while it is on screen, without the bot editing the message.
 * - Music bots also write their bar as text (`▬▬▬🔘▬▬▬▬`, `━━━●───`,
 *   `▰▰▱▱▱`), often in inline code, with `0:44 / 3:39` on the same line or
 *   the one next to it. `classifyLines` finds those lines, so they are drawn
 *   as the same bar; a card with a live bar leaves them out.
 *
 * The same rules as the native app (`zrzur-native`,
 * `apps/desktop/src/ui/progress_bar.rs`), so a card looks the same in both.
 */

/** Segments in the bar */
export const SEGMENTS = 14;

/** Longest live bar the server accepts: one day */
export const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

/** A live bar, times in Unix milliseconds (`TextEmbed.progress`) */
export interface LiveProgress {
  startedAt: number;
  durationMs: number;
  pausedAt: number | null;
}

/** Where a live bar stands at one moment */
export interface ProgressAt {
  elapsedMs: number;
  durationMs: number;
  /** 0…1 */
  ratio: number;
  paused: boolean;
  /** It reached its end: no more ticks */
  ended: boolean;
}

/** `(paused_at ?? now) − started_at`, clamped to `0 … duration_ms` */
export function progressAt(progress: LiveProgress, now: number): ProgressAt {
  const to = progress.pausedAt ?? now;
  const elapsed = Math.max(to - progress.startedAt, 0);
  const elapsedMs = Math.min(elapsed, progress.durationMs);
  return {
    elapsedMs,
    durationMs: progress.durationMs,
    ratio: progress.durationMs > 0 ? elapsedMs / progress.durationMs : 0,
    paused: progress.pausedAt !== null,
    ended: elapsed >= progress.durationMs,
  };
}

/** `m:ss`, or `h:mm:ss` from an hour, of a time in milliseconds */
export function clock(ms: number) {
  const total = Math.floor(Math.max(ms, 0) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** How many of the 14 segments are filled */
export function filledSegments(ratio: number) {
  const r = Math.min(Math.max(ratio, 0), 1);
  return Math.min(Math.round(r * SEGMENTS), SEGMENTS);
}

// ------------------------------------------------------------- detection

const TRACK = new Set([..."▬━─=▭■□▰▱═—▂█░▒▓-"]);
const MARKERS = new Set([
  "🔘",
  "●",
  "○",
  "⚪",
  "⚫",
  "◉",
  "⬤",
  "◯",
  "◎",
  "⦿",
  "▶",
  "►",
  "◆",
  "♦",
  "⏺",
  "🔵",
  "🔴",
  "🟢",
  "🟣",
  "|",
]);
/** Filled / unfilled pairs (a bar without a marker) */
const PAIRS: [string, string][] = [
  ["▰", "▱"],
  ["■", "□"],
  ["█", "░"],
  ["▓", "░"],
  ["█", "▒"],
  ["━", "─"],
  ["▬", "▭"],
  ["=", "-"],
  ["═", "─"],
];
/** What may stand beside a bar on its line */
const DECOR = new Set([
  ..."[]()|/•·`⏸⏯⏵⏹⏭⏮:",
  "🔊",
  "🔉",
  "🔈",
  "🔇",
  "️",
  "​",
  "⁨",
  "⁩",
  "‎",
  "‏",
]);

const isSpace = (c: string) => /\s/.test(c);

/** A bar found in a bot's text */
export interface TextBar {
  /** 0…1 */
  ratio: number;
  /** `["0:44", "3:39"]` when the line or its neighbour says so */
  times?: [string, string];
}

/** What each line of a description becomes */
export type LineKind =
  | { kind: "text" }
  | { kind: "bar"; bar: TextBar }
  /** the times line that went into a bar beside it */
  | { kind: "consumed" };

/** `m:ss`, `mm:ss`, `h:mm:ss` in seconds */
function timeSecs(s: string): number | undefined {
  const parts = s.split(":");
  if (parts.length < 2 || parts.length > 3) return undefined;
  if (parts.some((p) => p.length === 0 || p.length > 2 || !/^\d+$/.test(p)))
    return undefined;
  if (parts.slice(1).some((p) => p.length !== 2)) return undefined;
  const n = parts.map(Number);
  if (n.slice(1).some((x) => x >= 60)) return undefined;
  return n.reduce((acc, x) => acc * 60 + x, 0);
}

/** Exactly two times in a line, and what is left of it */
function takeTimes(line: string): [[string, string], string] | undefined {
  const times: string[] = [];
  let rest = "";
  let cur = "";
  for (const c of [...line, " "]) {
    if (/[\d:]/.test(c)) {
      cur += c;
      continue;
    }
    if (cur) {
      if (cur.includes(":") && timeSecs(cur) !== undefined) times.push(cur);
      else rest += cur;
      cur = "";
    }
    rest += c;
  }
  if (times.length !== 2) return undefined;
  const total = timeSecs(times[1])!;
  const current = timeSecs(times[0])!;
  if (total === 0 || current > total) return undefined;
  return [[times[0], times[1]], rest];
}

/** A line that is only a time pair */
function timesLine(line: string): [string, string] | undefined {
  const taken = takeTimes(line);
  if (!taken) return undefined;
  return [...taken[1]].every((c) => isSpace(c) || DECOR.has(c))
    ? taken[0]
    : undefined;
}

/** Reads a bar line; `undefined` for anything else */
export function parseBar(input: string): TextBar | undefined {
  const line = input.trim();
  if ([...line].length < 5) return undefined;
  const taken = takeTimes(line);
  const times = taken?.[0];
  const rest = taken ? taken[1] : line;
  const chars = [...rest].filter((c) => c !== "️");

  // the longest run of track and marker characters
  let best: [number, number] = [0, 0];
  let start: number | undefined;
  for (let i = 0; i <= chars.length; i++) {
    const inside =
      i < chars.length && (TRACK.has(chars[i]) || MARKERS.has(chars[i]));
    if (inside && start === undefined) start = i;
    else if (!inside && start !== undefined) {
      if (i - start > best[1] - best[0]) best = [start, i];
      start = undefined;
    }
  }
  const run = chars.slice(best[0], best[1]);
  const outside = [...chars.slice(0, best[0]), ...chars.slice(best[1])];
  if (
    !outside.every((c) => isSpace(c) || DECOR.has(c) || c === "▶" || c === "►")
  )
    return undefined;
  if (run.filter((c) => TRACK.has(c)).length < 4) return undefined;

  const markers = run.flatMap((c, i) => (MARKERS.has(c) ? [i] : []));
  let ratio: number;
  if (markers.length === 1) {
    const at = markers[0];
    // `|` alone is a marker only inside a run of track characters
    if (run[at] === "|" && (at === 0 || at === run.length - 1))
      return undefined;
    ratio = at / (run.length - 1);
  } else if (markers.length === 0) {
    const pair = PAIRS.find(([f, u]) => run.every((c) => c === f || c === u));
    if (!pair) return undefined;
    const filled = pair[0];
    const n = run.filter((c) => c === filled).length;
    if (n === 0 || n === run.length) return undefined;
    // a plain ASCII bar wants its brackets, or to be long
    if (filled === "=" && run.length < 8) return undefined;
    // filled first, then unfilled: a bar, not a pattern
    const firstEmpty = run.findIndex((c) => c !== filled);
    if (run.slice(firstEmpty).includes(filled)) return undefined;
    ratio = n / run.length;
  } else {
    return undefined;
  }

  // the times say it best when there are two
  if (times) {
    const c = timeSecs(times[0]);
    const t = timeSecs(times[1]);
    if (c !== undefined && t) ratio = c / t;
  }
  return { ratio: Math.min(Math.max(ratio, 0), 1), times };
}

/**
 * Sorts a description's lines. `null` marks a line that takes no part (in
 * a code block). A bar's times come from its own line, else the next line,
 * else the line before it (one empty line between is fine).
 */
export function classifyLines(lines: (string | null)[]): LineKind[] {
  const out: LineKind[] = lines.map(() => ({ kind: "text" }));
  const text = (i: number) => (i >= 0 ? (lines[i] ?? undefined) : undefined);
  const empty = (i: number) => {
    const l = text(i);
    return l !== undefined && l.trim() === "";
  };
  for (let i = 0; i < lines.length; i++) {
    if (out[i].kind !== "text") continue;
    const line = text(i);
    const bar = line === undefined ? undefined : parseBar(line);
    if (!bar) continue;
    if (!bar.times) {
      const near = (j: number) => {
        const l = text(j);
        return l === undefined ? undefined : timesLine(l);
      };
      const after = [i + 1, i + 2]
        .filter((j) => j < lines.length && !empty(j))
        .slice(0, 1)
        .find((j) => j === i + 1 || empty(i + 1));
      const before = [i - 1, i - 2]
        .filter((j) => j >= 0 && !empty(j))
        .slice(0, 1)
        .find((j) => j + 1 === i || (i >= 1 && empty(i - 1)));
      const beforeOk =
        before !== undefined && out[before].kind === "text"
          ? before
          : undefined;
      let found: [number, [string, string]] | undefined;
      if (after !== undefined) {
        const t = near(after);
        if (t) found = [after, t];
      }
      if (!found && beforeOk !== undefined) {
        const t = near(beforeOk);
        if (t) found = [beforeOk, t];
      }
      if (found) {
        const [j, t] = found;
        const c = timeSecs(t[0]);
        const total = timeSecs(t[1]);
        if (c !== undefined && total)
          bar.ratio = Math.min(Math.max(c / total, 0), 1);
        bar.times = t;
        out[j] = { kind: "consumed" };
      }
    }
    out[i] = { kind: "bar", bar };
  }
  return out;
}

/** A piece of a description: text to render as written, or a bar */
export type DescriptionPart =
  | { kind: "text"; text: string }
  | { kind: "bar"; bar: TextBar };

/**
 * Splits a bot's description around its text bars. Lines inside fenced
 * code blocks are left alone. With `hideBars` (the card has a live bar)
 * the text bars and their times lines are left out.
 */
export function splitDescription(
  description: string,
  hideBars = false,
): DescriptionPart[] {
  const lines = description.split("\n");
  let fenced = false;
  const plain = lines.map((line) => {
    const isFence = /^\s*(```|~~~)/.test(line);
    const inside = fenced || isFence;
    if (isFence) fenced = !fenced;
    return inside ? null : line;
  });
  const kinds = classifyLines(plain);
  if (!kinds.some((k) => k.kind !== "text"))
    return [{ kind: "text", text: description }];

  const parts: DescriptionPart[] = [];
  let buffer: string[] = [];
  const flush = () => {
    // a blank line left beside a bar would only add space
    while (buffer.length && buffer[buffer.length - 1].trim() === "")
      buffer.pop();
    while (buffer.length && buffer[0].trim() === "") buffer.shift();
    if (buffer.length) parts.push({ kind: "text", text: buffer.join("\n") });
    buffer = [];
  };
  kinds.forEach((k, i) => {
    if (k.kind === "text") buffer.push(lines[i]);
    else if (k.kind === "bar") {
      flush();
      if (!hideBars) parts.push({ kind: "bar", bar: k.bar });
    }
  });
  flush();
  return parts;
}

/**
 * The segments in reading order (from the start side): filled ones first.
 * With `dir` set on the bar, the browser lays them out from the right in
 * Arabic, so the fill grows right to left there.
 */
export function segmentsFromStart(ratio: number): boolean[] {
  const on = filledSegments(ratio);
  return Array.from({ length: SEGMENTS }, (_, i) => i < on);
}

/** Milliseconds to the next whole second of a moving bar */
export function nextTickIn(progress: LiveProgress, now: number) {
  const into = (((now - progress.startedAt) % 1000) + 1000) % 1000;
  return 1000 - into + 5;
}

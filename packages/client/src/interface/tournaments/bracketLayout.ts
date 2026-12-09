import type { Match, MatchSlot, RawBracket } from "./tournamentApi";

/**
 * Drawing a bracket: pure functions, no Solid, unit-tested
 * (bracket.test.ts). The server makes the bracket (proposal 0006,
 * "Brackets"); here it is only placed on the page.
 */

export type BracketKind =
  | "Winners"
  | "Losers"
  | "GrandFinal"
  | "League"
  | "Group";

/** A bracket as one shape, however the API spelled it */
export type BracketPart = { kind: BracketKind; index: number };

/** Reads `Winners`, `{Group: 2}`, `{Group: {index: 2}}`, `{type, index}`, `Group2` */
export function bracketOf(raw: RawBracket | undefined | null): BracketPart {
  if (typeof raw === "string") {
    const group = /^Group[\s:_-]?(\d+)$/.exec(raw);
    if (group) return { kind: "Group", index: Number(group[1]) };
    if (["Winners", "Losers", "GrandFinal", "League"].includes(raw))
      return { kind: raw as BracketKind, index: 0 };
    return { kind: "Winners", index: 0 };
  }
  if (raw && typeof raw === "object") {
    if ("Group" in raw) {
      const inner = raw.Group;
      return {
        kind: "Group",
        index: typeof inner === "number" ? inner : (inner?.index ?? 0),
      };
    }
    if ("type" in raw) {
      const kind = raw.type === "Group" ? "Group" : bracketOf(raw.type).kind;
      return { kind, index: raw.index ?? 0 };
    }
  }
  return { kind: "Winners", index: 0 };
}

/** One key per bracket part: `Winners`, `Group:2` */
export const partKey = (part: BracketPart) =>
  part.kind === "Group" ? `Group:${part.index}` : part.kind;

/** The order the parts are shown in */
const PART_ORDER: Record<BracketKind, number> = {
  Group: 0,
  League: 1,
  Winners: 2,
  Losers: 3,
  GrandFinal: 4,
};

export type BracketSection = {
  part: BracketPart;
  key: string;
  /** Columns, first round first; each in its position order */
  rounds: Match[][];
};

/** The matches split into their parts and rounds, in reading order */
export function sections(matches: Match[]): BracketSection[] {
  const byKey = new Map<string, { part: BracketPart; list: Match[] }>();
  for (const match of matches) {
    const part = bracketOf(match.bracket);
    const key = partKey(part);
    if (!byKey.has(key)) byKey.set(key, { part, list: [] });
    byKey.get(key)!.list.push(match);
  }
  return [...byKey.entries()]
    .map(([key, { part, list }]) => ({ key, part, rounds: roundsOf(list) }))
    .sort(
      (a, b) =>
        PART_ORDER[a.part.kind] - PART_ORDER[b.part.kind] ||
        a.part.index - b.part.index,
    );
}

/** Matches grouped by round (ascending), each round by position */
export function roundsOf(matches: Match[]): Match[][] {
  const rounds = new Map<number, Match[]>();
  for (const match of matches) {
    if (!rounds.has(match.round)) rounds.set(match.round, []);
    rounds.get(match.round)!.push(match);
  }
  return [...rounds.keys()]
    .sort((a, b) => a - b)
    .map((round) => rounds.get(round)!.sort((a, b) => a.position - b.position));
}

export type TreeSize = {
  /** Width of a match card */
  card: number;
  /** Height of a match card */
  height: number;
  /** Room between two columns (the connectors run in it) */
  gapX: number;
  /** Room between two cards of one column */
  gapY: number;
};

/** Narrower than this (a phone), a tree that does not fit is a list of rounds */
export const STACK_BELOW = 640;

/**
 * Whether a tree `treeWidth` wide is shown round under round instead of
 * side by side: only on a narrow screen, and only when it would not fit, so
 * a phone never has to scroll a tree sideways and wider screens keep it.
 * `available` is 0 before anything was measured (and in tests): a tree.
 */
export function stacks(available: number, treeWidth: number) {
  return available > 0 && available < STACK_BELOW && treeWidth > available;
}

export const TREE_SIZE: TreeSize = {
  card: 208,
  height: 64,
  gapX: 40,
  gapY: 16,
};

export type TreeNode = {
  match: Match;
  column: number;
  /** From the start edge (left in LTR, right in RTL: drawn with inset-inline-start) */
  x: number;
  y: number;
};

export type TreeEdge = {
  from: string;
  to: string;
  /** SVG path, in start-edge coordinates; mirrored as a whole in RTL */
  d: string;
};

export type TreeLayout = {
  nodes: TreeNode[];
  edges: TreeEdge[];
  width: number;
  height: number;
};

/**
 * Where the winner of each match goes inside the same part: the API's
 * `next_win` when it names a match of the part; otherwise the usual
 * halving (match p of a column feeds match ⌊p/2⌋ of the next) when the
 * next column has half as many matches.
 */
export function feeds(rounds: Match[][]): Map<string, string> {
  const ids = new Set(rounds.flat().map((match) => match._id));
  const out = new Map<string, string>();
  rounds.forEach((column, c) => {
    const next = rounds[c + 1];
    column.forEach((match, i) => {
      const target = match.next_win?.match;
      if (target && ids.has(target)) {
        out.set(match._id, target);
      } else if (!match.next_win && next && next.length * 2 === column.length) {
        out.set(match._id, next[Math.floor(i / 2)]._id);
      }
    });
  });
  return out;
}

/**
 * Places a knockout part: one column per round, the first round stacked,
 * every later match centred on the matches that feed it, never closer to
 * the one above than the gap. Connectors are elbows from the middle of a
 * card's end edge to the middle of its next match's start edge.
 */
export function layoutTree(
  rounds: Match[][],
  size: TreeSize = TREE_SIZE,
): TreeLayout {
  const into = feeds(rounds);
  const fedBy = new Map<string, string[]>();
  for (const [from, to] of into) {
    if (!fedBy.has(to)) fedBy.set(to, []);
    fedBy.get(to)!.push(from);
  }
  const step = size.height + size.gapY;
  const placed = new Map<string, TreeNode>();
  const nodes: TreeNode[] = [];

  rounds.forEach((column, c) => {
    const x = c * (size.card + size.gapX);
    let floor = 0;
    column.forEach((match, i) => {
      const sources = (fedBy.get(match._id) ?? [])
        .map((id) => placed.get(id))
        .filter((node): node is TreeNode => !!node && node.column < c);
      let y =
        sources.length > 0
          ? sources.reduce((sum, node) => sum + node.y, 0) / sources.length
          : c === 0
            ? i * step
            : // nothing feeds it from here (a losers' drop-in): keep the order
              Math.max(floor, i * step);
      y = Math.max(y, floor);
      floor = y + step;
      const node = { match, column: c, x, y };
      placed.set(match._id, node);
      nodes.push(node);
    });
  });

  const edges: TreeEdge[] = [];
  for (const [from, to] of into) {
    const a = placed.get(from);
    const b = placed.get(to);
    if (!a || !b || b.column <= a.column) continue;
    const x1 = a.x + size.card;
    const y1 = a.y + size.height / 2;
    const x2 = b.x;
    const y2 = b.y + size.height / 2;
    const mid = x1 + (x2 - x1) / 2;
    edges.push({
      from,
      to,
      d: `M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`,
    });
  }

  const columns = rounds.length;
  return {
    nodes,
    edges,
    width: columns ? columns * size.card + (columns - 1) * size.gapX : 0,
    height: nodes.reduce(
      (most, node) => Math.max(most, node.y + size.height),
      0,
    ),
  };
}

/** Which side of a match a participant is on */
export function sideOf(
  match: Match,
  participant?: string,
): MatchSlot | undefined {
  if (!participant) return undefined;
  if (match.a === participant) return "a";
  if (match.b === participant) return "b";
  return undefined;
}

/** The match of a participant that waits for them now (ready or running first) */
export function currentMatchOf(
  matches: Match[],
  participant?: string,
): Match | undefined {
  if (!participant) return undefined;
  const theirs = matches.filter((match) => sideOf(match, participant));
  const rank = (match: Match) =>
    ({ Disputed: 0, Running: 1, Ready: 2, Pending: 3, Done: 4 })[
      match.status
    ] ?? 5;
  return theirs
    .filter((match) => match.status !== "Done")
    .sort((a, b) => rank(a) - rank(b) || a.round - b.round)[0];
}

/**
 * Round names counted from the end: the last column is the final, the one
 * before the semi-finals, then the quarter-finals; earlier ones by number.
 */
export type RoundName =
  | { kind: "final" }
  | { kind: "semi" }
  | { kind: "quarter" }
  | { kind: "round"; number: number };

export function roundName(column: number, columns: number): RoundName {
  const fromEnd = columns - 1 - column;
  if (fromEnd === 0) return { kind: "final" };
  if (fromEnd === 1) return { kind: "semi" };
  if (fromEnd === 2) return { kind: "quarter" };
  return { kind: "round", number: column + 1 };
}

/** A knockout drawn from both sides towards the final in the middle */
export type Road = {
  /** Columns from the first round inwards: the top half of each round */
  left: Match[][];
  /** The same columns for the bottom half, drawn mirrored on the other side */
  right: Match[][];
  final: Match;
};

/**
 * The road to the final of a knockout (single elimination, or the
 * knockout of groups → knockout): each round before the final split in
 * halves, top half on one side, bottom half on the other. Undefined when
 * there is no such knockout to draw (leagues, groups still playing, a
 * losers' bracket, or rounds that do not halve).
 */
export function roadOf(matches: Match[]): Road | undefined {
  const parts = sections(matches);
  if (parts.some((part) => part.part.kind === "Losers")) return undefined;
  const winners = parts.find((part) => part.part.kind === "Winners");
  if (!winners || winners.rounds.length < 2) return undefined;
  const rounds = winners.rounds;
  const last = rounds[rounds.length - 1];
  if (last.length !== 1) return undefined;
  for (let index = 0; index < rounds.length - 1; index++) {
    const count = rounds[index].length;
    if (count % 2 || count !== rounds[index + 1].length * 2) return undefined;
  }
  const before = rounds.slice(0, -1);
  return {
    left: before.map((round) => round.slice(0, round.length / 2)),
    right: before.map((round) => round.slice(round.length / 2)),
    final: last[0],
  };
}

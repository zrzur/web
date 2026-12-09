import { describe, expect, it } from "vitest";

import {
  TREE_SIZE,
  bracketOf,
  currentMatchOf,
  feeds,
  layoutTree,
  partKey,
  roadOf,
  roundName,
  roundsOf,
  sections,
  stacks,
} from "./bracketLayout";
import type { Match, RawBracket } from "./tournamentApi";

let next = 0;
function match(partial: Partial<Match> & { round: number; position: number }) {
  next += 1;
  return {
    _id: partial._id ?? `m${next}`,
    tournament: "t",
    bracket: "Winners" as RawBracket,
    best_of: 1,
    status: "Pending",
    ...partial,
  } as Match;
}

/** A single elimination bracket of `size` players, linked by next_win */
function single(size: number): Match[][] {
  const rounds: Match[][] = [];
  let count = size / 2;
  let round = 1;
  while (count >= 1) {
    rounds.push(
      Array.from({ length: count }, (_, position) =>
        match({ _id: `r${round}p${position}`, round, position }),
      ),
    );
    count /= 2;
    round += 1;
  }
  rounds.forEach((column, c) => {
    const after = rounds[c + 1];
    if (!after) return;
    column.forEach((m, i) => {
      m.next_win = {
        match: after[Math.floor(i / 2)]._id,
        slot: i % 2 ? "b" : "a",
      };
    });
  });
  return rounds;
}

describe("bracketOf", () => {
  it("reads every spelling of a bracket part", () => {
    expect(bracketOf("Winners")).toEqual({ kind: "Winners", index: 0 });
    expect(bracketOf("GrandFinal")).toEqual({ kind: "GrandFinal", index: 0 });
    expect(bracketOf({ Group: { index: 2 } } as RawBracket)).toEqual({
      kind: "Group",
      index: 2,
    });
    expect(bracketOf({ Group: 1 } as RawBracket)).toEqual({
      kind: "Group",
      index: 1,
    });
    expect(bracketOf("Group3" as RawBracket)).toEqual({
      kind: "Group",
      index: 3,
    });
    expect(bracketOf(undefined)).toEqual({ kind: "Winners", index: 0 });
  });

  it("keys groups apart", () => {
    expect(partKey({ kind: "Group", index: 0 })).toBe("Group:0");
    expect(partKey({ kind: "Losers", index: 0 })).toBe("Losers");
  });
});

describe("sections", () => {
  it("orders groups, then winners, losers and the grand final", () => {
    const list = [
      match({ round: 1, position: 0, bracket: "GrandFinal" }),
      match({ round: 1, position: 0, bracket: "Losers" }),
      match({ round: 1, position: 0, bracket: "Winners" }),
      match({
        round: 1,
        position: 0,
        bracket: { Group: { index: 1 } } as RawBracket,
      }),
      match({
        round: 1,
        position: 0,
        bracket: { Group: { index: 0 } } as RawBracket,
      }),
    ];
    expect(sections(list).map((s) => s.key)).toEqual([
      "Group:0",
      "Group:1",
      "Winners",
      "Losers",
      "GrandFinal",
    ]);
  });

  it("puts each round in its own column, in position order", () => {
    const list = [
      match({ _id: "b", round: 1, position: 1 }),
      match({ _id: "c", round: 2, position: 0 }),
      match({ _id: "a", round: 1, position: 0 }),
    ];
    expect(roundsOf(list).map((col) => col.map((m) => m._id))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
  });
});

describe("layoutTree", () => {
  it("places an 8 player bracket without overlaps, finals centred", () => {
    const rounds = single(8);
    const tree = layoutTree(rounds);
    expect(tree.nodes).toHaveLength(7);
    // no two cards of a column overlap
    for (let c = 0; c < rounds.length; c++) {
      const column = tree.nodes
        .filter((n) => n.column === c)
        .sort((a, b) => a.y - b.y);
      for (let i = 1; i < column.length; i++)
        expect(column[i].y - column[i - 1].y).toBeGreaterThanOrEqual(
          TREE_SIZE.height + TREE_SIZE.gapY,
        );
    }
    // a match sits midway between the two that feed it
    const at = (id: string) => tree.nodes.find((n) => n.match._id === id)!;
    expect(at("r2p0").y).toBe((at("r1p0").y + at("r1p1").y) / 2);
    expect(at("r3p0").y).toBe((at("r2p0").y + at("r2p1").y) / 2);
    expect(tree.edges).toHaveLength(6);
    expect(tree.width).toBe(3 * TREE_SIZE.card + 2 * TREE_SIZE.gapX);
    expect(tree.height).toBe(4 * TREE_SIZE.height + 3 * TREE_SIZE.gapY);
  });

  it("draws elbows from a card's end edge to the next card's start edge", () => {
    const tree = layoutTree(single(4));
    const edge = tree.edges[0];
    expect(edge.d).toMatch(/^M \d+ [\d.]+ H [\d.]+ V [\d.]+ H \d+$/);
    expect(edge.d.startsWith(`M ${TREE_SIZE.card} `)).toBe(true);
  });

  it("infers where winners go when the server sent no links", () => {
    const rounds = single(4);
    for (const column of rounds) for (const m of column) m.next_win = null;
    const into = feeds(rounds);
    expect(into.get("r1p0")).toBe("r2p0");
    expect(into.get("r1p1")).toBe("r2p0");
  });

  it("handles an empty bracket", () => {
    expect(layoutTree([])).toEqual({
      nodes: [],
      edges: [],
      width: 0,
      height: 0,
    });
  });
});

describe("stacks", () => {
  const twoRounds = 2 * TREE_SIZE.card + TREE_SIZE.gapX;
  it("lists the rounds on a phone when the tree does not fit", () => {
    expect(stacks(327, twoRounds)).toBe(true);
  });
  it("keeps the tree when it fits, on wide screens and before measuring", () => {
    expect(stacks(600, twoRounds)).toBe(false);
    expect(stacks(900, 5 * TREE_SIZE.card)).toBe(false);
    expect(stacks(0, twoRounds)).toBe(false);
  });
});

describe("round names", () => {
  it("names rounds from the end", () => {
    expect(roundName(3, 4)).toEqual({ kind: "final" });
    expect(roundName(2, 4)).toEqual({ kind: "semi" });
    expect(roundName(1, 4)).toEqual({ kind: "quarter" });
    expect(roundName(0, 5)).toEqual({ kind: "round", number: 1 });
  });
});

describe("currentMatchOf", () => {
  it("finds the match waiting for a participant, a dispute first", () => {
    const list = [
      match({ _id: "done", round: 1, position: 0, a: "p", status: "Done" }),
      match({ _id: "later", round: 3, position: 0, b: "p", status: "Pending" }),
      match({ _id: "now", round: 2, position: 0, a: "p", status: "Ready" }),
    ];
    expect(currentMatchOf(list, "p")?._id).toBe("now");
    expect(currentMatchOf(list, "nobody")).toBeUndefined();
  });
});

describe("the road to the final", () => {
  it("splits each round in halves, top half on one side", () => {
    const road = roadOf(single(16).flat())!;
    expect(road.final._id).toBe("r4p0");
    expect(road.left.map((c) => c.map((m) => m._id))).toEqual([
      ["r1p0", "r1p1", "r1p2", "r1p3"],
      ["r2p0", "r2p1"],
      ["r3p0"],
    ]);
    expect(road.right.map((c) => c.map((m) => m._id))).toEqual([
      ["r1p4", "r1p5", "r1p6", "r1p7"],
      ["r2p2", "r2p3"],
      ["r3p1"],
    ]);
  });

  it("is a final and its two semi-finals for four players", () => {
    const road = roadOf(single(4).flat())!;
    expect(road.left).toHaveLength(1);
    expect(road.left[0][0]._id).toBe("r1p0");
    expect(road.right[0][0]._id).toBe("r1p1");
  });

  it("draws the knockout of groups → knockout, not the groups", () => {
    const groups = [
      match({ round: 1, position: 0, bracket: { Group: 0 } as RawBracket }),
      match({ round: 1, position: 0, bracket: { Group: 1 } as RawBracket }),
    ];
    expect(roadOf([...groups, ...single(8).flat()])?.final._id).toBe("r3p0");
  });

  it("has none for a league, a losers' bracket or a lone final", () => {
    expect(
      roadOf([match({ round: 1, position: 0, bracket: "League" })]),
    ).toBeUndefined();
    expect(
      roadOf([
        ...single(4).flat(),
        match({ round: 1, position: 0, bracket: "Losers" }),
      ]),
    ).toBeUndefined();
    expect(roadOf(single(2).flat())).toBeUndefined();
  });
});

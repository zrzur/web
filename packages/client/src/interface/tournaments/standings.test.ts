import { describe, expect, it } from "vitest";

import { signed, standings } from "./standings";
import type { Match } from "./tournamentApi";

let n = 0;
function played(a: string, b: string, scoreA: number, scoreB: number): Match {
  n += 1;
  return {
    _id: `m${n}`,
    tournament: "t",
    bracket: "League",
    round: 1,
    position: n,
    best_of: 1,
    a,
    b,
    status: "Done",
    result: {
      score_a: scoreA,
      score_b: scoreB,
      winner: scoreA > scoreB ? a : b,
      decided: "Agreed",
    },
  } as Match;
}

describe("standings", () => {
  it("ranks by wins, then score difference", () => {
    const rows = standings([
      played("a", "b", 2, 0),
      played("a", "c", 2, 1),
      played("b", "c", 2, 0),
    ]);
    expect(rows.map((r) => [r.participant, r.rank, r.won, r.diff])).toEqual([
      ["a", 1, 2, 3],
      ["b", 2, 1, 0],
      ["c", 3, 0, -3],
    ]);
  });

  it("leaves a three-way circle to the next rule", () => {
    const rows = standings([
      played("b", "a", 1, 0),
      played("a", "c", 1, 0),
      played("c", "b", 1, 0),
    ]);
    // all three: 1 win, diff 0 — a circle, head-to-head can't settle it
    expect(rows.every((r) => r.won === 1)).toBe(true);
    const two = standings([played("b", "a", 2, 1), played("a", "b", 2, 1)]);
    expect(two[0].won).toBe(1);
  });

  it("puts head-to-head first when only two are tied", () => {
    const rows = standings([
      played("a", "c", 3, 0),
      played("b", "c", 3, 0),
      played("b", "a", 1, 0),
      played("a", "d", 1, 0),
      played("d", "b", 1, 0),
    ]);
    // a and b: 2 wins; a diff +3, b diff +3; b beat a
    const a = rows.find((r) => r.participant === "a")!;
    const b = rows.find((r) => r.participant === "b")!;
    expect(a.won).toBe(b.won);
    expect(a.diff).toBe(b.diff);
    expect(b.rank).toBeLessThan(a.rank);
  });

  it("keeps players with no match yet and skips byes", () => {
    const bye = { ...played("a", "x", 1, 0), b: null } as Match;
    const pending = {
      ...played("c", "d", 0, 0),
      status: "Pending",
      result: null,
    } as Match;
    const rows = standings([bye, pending, played("a", "c", 1, 0)]);
    expect(rows.find((r) => r.participant === "a")!.played).toBe(1);
    expect(rows.find((r) => r.participant === "d")!.played).toBe(0);
    // no wins either way: the one who lost nothing ranks above the loser
    expect(rows.map((r) => r.participant)).toEqual(["a", "d", "c"]);
  });

  it("records the form, oldest first", () => {
    const rows = standings([
      played("a", "b", 1, 0),
      played("b", "a", 1, 0),
      played("a", "c", 1, 0),
    ]);
    expect(rows.find((r) => r.participant === "a")!.form).toEqual([
      "W",
      "L",
      "W",
    ]);
  });

  it("orders a full tie by name and shares the rank", () => {
    const rows = standings([], (p) => ({ z: "Zed", y: "Amy" })[p] ?? p);
    expect(rows).toEqual([]);
    const tie = standings(
      [{ ...played("z", "y", 0, 0), status: "Pending", result: null } as Match],
      (p) => ({ z: "Zed", y: "Amy" })[p] ?? p,
    );
    expect(tie.map((r) => r.participant)).toEqual(["y", "z"]);
    expect(tie[0].rank).toBe(tie[1].rank);
  });
});

describe("signed", () => {
  it("shows the sign of a difference", () => {
    expect(signed(3)).toBe("+3");
    expect(signed(0)).toBe("0");
    expect(signed(-2)).toBe("−2");
  });
});

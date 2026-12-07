import { describe, expect, it } from "vitest";

import {
  CLOSING_NOTICE_MS,
  canReopen,
  clockOf,
  closedReason,
  minutesLeft,
  onAirOf,
} from "./commentaryTime";
import { readEvent } from "./live";
import { limitOf, perksOf } from "./serverSettings";
import { finalStandings } from "./standings";
import type { Participant, Tournament } from "./tournamentApi";

/** Proposal 0007, "Server cost": the client side of the free limits */

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-12-07T20:00:00Z");

function tournament(commentary: Partial<Tournament["commentary"]> = {}) {
  return {
    _id: "T1",
    server: "S1",
    referees: ["ref"],
    status: "Running",
    commentary: {
      enabled: true,
      commentators: ["com"],
      channel: "C1",
      ...commentary,
    },
  } as unknown as Tournament;
}

describe("on air", () => {
  it("counts the time on air and, on a free server, the time left", () => {
    const since = new Date(NOW - HOUR).toISOString();
    const air = onAirOf(
      tournament({
        on_air_since: since,
        closes_at: new Date(NOW + 2 * HOUR).toISOString(),
      }),
      3,
      NOW,
    );
    expect(air.elapsed).toBe(HOUR);
    expect(air.closesAt).toBe(NOW + 2 * HOUR);
    expect(air.left).toBe(2 * HOUR);
    expect(air.closing).toBe(false);
    expect(air.ended).toBe(false);
  });

  it("has no time left on Level 3 (0 hours = no limit)", () => {
    const air = onAirOf(tournament({ on_air_since: NOW - HOUR }), 0, NOW);
    expect(air.elapsed).toBe(HOUR);
    expect(air.left).toBeUndefined();
    expect(air.closing).toBe(false);
  });

  it("warns ten minutes before the server's close", () => {
    const closes = new Date(NOW + CLOSING_NOTICE_MS).toISOString();
    const t = tournament({ on_air_since: NOW - HOUR, closes_at: closes });
    expect(onAirOf(t, 3, NOW).closing).toBe(true);
    expect(onAirOf(t, 3, NOW - 2000).closing).toBe(false);
  });

  // the server's day is shared by its rooms: on_air_since + hours is wrong
  it("never adds the hours to on_air_since", () => {
    const air = onAirOf(tournament({ on_air_since: NOW - HOUR }), 3, NOW);
    expect(air.closesAt).toBeUndefined();
    expect(air.left).toBeUndefined();
  });

  it("names why a room closed", () => {
    expect(closedReason(true, undefined)).toBe("daily_limit");
    expect(closedReason(false, undefined)).toBe("instance_busy");
    expect(closedReason(true, "instance_busy")).toBe("instance_busy");
    // what the server recorded wins over the guess
    expect(closedReason(true, undefined, "InstanceBusy")).toBe("instance_busy");
    expect(closedReason(false, undefined, "DailyLimit")).toBe("daily_limit");
    expect(closedReason(true, undefined, "Organiser")).toBe("organiser");
    expect(closedReason(true, undefined, "TournamentOver")).toBe(
      "tournament_over",
    );
  });

  it("follows the server's closing event", () => {
    const air = onAirOf(
      tournament({ on_air_since: NOW - HOUR }),
      undefined,
      NOW,
      NOW + 5 * 60 * 1000,
    );
    expect(air.closing).toBe(true);
    expect(air.left).toBe(5 * 60 * 1000);
  });

  it("knows the close from closed_at, and behaves as before without the fields", () => {
    const ended = onAirOf(
      tournament({ on_air_since: NOW - 3 * HOUR, closed_at: NOW }),
      3,
      NOW,
    );
    expect(ended.ended).toBe(true);
    expect(ended.closing).toBe(false);
    const old = onAirOf(tournament(), 3, NOW);
    expect(old).toEqual({
      since: undefined,
      elapsed: undefined,
      closesAt: undefined,
      left: undefined,
      closing: false,
      ended: false,
      limited: false,
    });
  });

  it("takes the server's closes_at over on_air_since + hours (a day's time)", () => {
    // on air for an hour, but the day's free time ends in five minutes
    const air = onAirOf(
      tournament({
        on_air_since: NOW - HOUR,
        closes_at: new Date(NOW + 5 * 60_000).toISOString(),
      }),
      3,
      NOW,
    );
    expect(air.closesAt).toBe(NOW + 5 * 60_000);
    expect(air.left).toBe(5 * 60_000);
    expect(air.closing).toBe(true);
    expect(air.limited).toBe(true);
    // without the hours the server's time still counts
    expect(
      onAirOf(
        tournament({ on_air_since: NOW - HOUR, closes_at: NOW + HOUR }),
        undefined,
        NOW,
      ).left,
    ).toBe(HOUR);
  });

  it("writes a running clock and whole minutes", () => {
    expect(clockOf(0)).toBe("0:00");
    expect(clockOf(65_000)).toBe("1:05");
    expect(clockOf(HOUR + 5 * 60_000 + 9_000)).toBe("1:05:09");
    expect(clockOf(-5)).toBe("0:00");
    expect(minutesLeft(9.6 * 60_000)).toBe(10);
    expect(minutesLeft(10 * 60_000 + 900)).toBe(10);
    expect(minutesLeft(0)).toBe(1);
  });

  it("lets organisers, referees and the commentators reopen", () => {
    const t = tournament();
    expect(canReopen(t, "com", {})).toBe(true);
    expect(canReopen(t, "ref", {})).toBe(true);
    expect(canReopen(t, "boss", { organiser: true })).toBe(true);
    expect(canReopen(t, "listener", {})).toBe(false);
    expect(canReopen(t, undefined, { organiser: true })).toBe(false);
  });
});

describe("closing event", () => {
  it("reads TournamentCommentaryClosing", () => {
    expect(
      readEvent({
        type: "TournamentCommentaryClosing",
        id: "T1",
        server: "S1",
        closes_at: "2026-12-07T20:10:00Z",
      }),
    ).toEqual({
      kind: "closing",
      tournament: "T1",
      server: "S1",
      closesAt: Date.parse("2026-12-07T20:10:00Z"),
    });
    expect(
      readEvent({ type: "TournamentCommentaryClosing", id: "T1" }),
    ).toMatchObject({ kind: "closing", closesAt: undefined });
  });
});

describe("cost perks", () => {
  it("reads the new keys and the listeners 25 / 1000", () => {
    const perks = perksOf({
      level: 0,
      limits: {
        tournament_listeners: 25,
        tournament_screen_quality: 720,
        tournament_commentary_hours: 3,
        tournament_history_days: 90,
      },
      top: { tournament_listeners: 1000, tournament_screen_quality: 1080 },
    });
    expect(perks.tournament_screen_quality).toBe(720);
    expect(perks.tournament_commentary_hours).toBe(3);
    expect(perks.tournament_history_days).toBe(90);
    expect(limitOf(perks, "tournament_listeners")).toEqual({
      max: 25,
      top: 1000,
      raised: true,
    });
    expect(
      limitOf(
        perksOf({ level: 3, limits: { tournament_listeners: 1000 } }),
        "tournament_listeners",
      ),
    ).toEqual({ max: 1000, top: undefined, raised: false });
  });
});

describe("archived standings", () => {
  const entry = (id: string, partial: Partial<Participant> = {}) =>
    ({
      _id: id,
      tournament: "T1",
      name: id,
      captain: id,
      members: [id],
      invited: [],
      status: "Eliminated",
      ...partial,
    }) as Participant;

  it("puts the champion first and keeps who played, without places", () => {
    const tables = finalStandings(
      "B",
      [
        entry("A", { seed: 2 }),
        entry("B", { seed: 1 }),
        entry("C", { status: "Disqualified", seed: 0 }),
        entry("D", { status: "Withdrawn" }),
        entry("E", { status: "Waitlisted" }),
        entry("F", { seed: 3 }),
      ],
      [],
    );
    expect(tables).toEqual([
      {
        rows: [
          { participant: "B", place: 1 },
          { participant: "A" },
          { participant: "F" },
          { participant: "C" },
        ],
      },
    ]);
    expect(finalStandings(undefined, [], [])).toEqual([]);
  });

  const row = (
    participant: string,
    wins: number,
    forA: number,
    against: number,
  ) => ({
    participant,
    played: 2,
    wins,
    losses: 2 - wins,
    score_for: forA,
    score_against: against,
  });

  it("keeps the server's order of a league's table (head-to-head ties)", () => {
    const tables = finalStandings(
      "B",
      [],
      [[row("B", 1, 3, 3), row("A", 2, 4, 1), row("C", 1, 2, 3)]],
    );
    expect(tables).toHaveLength(1);
    expect(tables[0].group).toBeUndefined();
    expect(tables[0].rows.map((r) => [r.participant, r.place, r.won])).toEqual([
      ["B", 1, 1],
      ["A", 2, 2],
      ["C", 3, 1],
    ]);
  });

  it("keeps each group's table on its own (a list of tables, not rows)", () => {
    const tables = finalStandings(
      "D",
      [],
      [
        [row("A", 2, 4, 1), row("B", 1, 3, 3)],
        [row("D", 2, 4, 1), row("C", 0, 1, 4)],
      ],
    );
    expect(tables.map((t) => t.group)).toEqual([0, 1]);
    expect(tables[0].rows.map((r) => [r.participant, r.place])).toEqual([
      ["A", 1],
      ["B", 2],
    ]);
    expect(tables[1].rows.map((r) => [r.participant, r.place])).toEqual([
      ["D", 1],
      ["C", 2],
    ]);
  });
});

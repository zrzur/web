import { describe, expect, it } from "vitest";

import {
  CLOSING_NOTICE_MS,
  canReopen,
  clockOf,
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
    const air = onAirOf(tournament({ on_air_since: since }), 3, NOW);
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

  it("warns ten minutes before the close, locally", () => {
    const since = NOW - 3 * HOUR + CLOSING_NOTICE_MS;
    expect(onAirOf(tournament({ on_air_since: since }), 3, NOW).closing).toBe(
      true,
    );
    expect(
      onAirOf(tournament({ on_air_since: since - 1000 }), 3, NOW - 2000)
        .closing,
    ).toBe(false);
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
    });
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
    const rows = finalStandings(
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
    expect(rows).toEqual([
      { participant: "B", place: 1 },
      { participant: "A" },
      { participant: "F" },
      { participant: "C" },
    ]);
  });

  it("uses the server's table when it still sent one", () => {
    const rows = finalStandings(
      "B",
      [],
      [
        [
          {
            participant: "A",
            played: 2,
            wins: 2,
            losses: 0,
            score_for: 4,
            score_against: 1,
          },
          {
            participant: "B",
            played: 2,
            wins: 1,
            losses: 1,
            score_for: 3,
            score_against: 3,
          },
          {
            participant: "C",
            played: 2,
            wins: 1,
            losses: 1,
            score_for: 2,
            score_against: 3,
          },
        ],
      ],
    );
    expect(rows.map((r) => [r.participant, r.place, r.won])).toEqual([
      ["B", 1, 1],
      ["A", 2, 2],
      ["C", 3, 1],
    ]);
  });
});

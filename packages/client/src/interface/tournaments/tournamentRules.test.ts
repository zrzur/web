import { describe, expect, it } from "vitest";

import { readEvent } from "./live";
import { levelRequired, limitOf, perkLocked, perksOf } from "./serverSettings";
import { tournamentKindOf } from "./systemKinds";
import type { Participant, Tournament } from "./tournamentApi";
import {
  LIMITS,
  bodyOf,
  checkInWindow,
  clock,
  defaultDraft,
  draftProblems,
  entryOf,
  listOf,
  moveSeed,
  nextSteps,
  registrationOpen,
  scoreProblem,
  waitlistPosition,
} from "./tournamentRules";

const NOW = new Date("2026-12-07T12:00:00Z");

function entry(partial: Partial<Participant>): Participant {
  return {
    _id: partial._id ?? "p",
    tournament: "t",
    name: "Team",
    captain: "c",
    members: [partial.captain ?? "c"],
    invited: [],
    status: "Registered",
    ...partial,
  } as Participant;
}

describe("lists and windows", () => {
  it("puts each status in its list", () => {
    expect(listOf("Draft")).toBe("upcoming");
    expect(listOf("CheckIn")).toBe("upcoming");
    expect(listOf("Running")).toBe("live");
    expect(listOf("Cancelled")).toBe("finished");
  });

  it("opens check-in its minutes before the start", () => {
    const window = checkInWindow({
      starts_at: "2026-12-07T20:00:00Z",
      checkin_minutes: 30,
    } as Tournament);
    expect(window!.closes - window!.opens).toBe(30 * 60_000);
    expect(
      checkInWindow({ starts_at: "x", checkin_minutes: 0 } as Tournament),
    ).toBeUndefined();
  });

  it("takes entries only while registration is open", () => {
    const t = {
      status: "Registration",
      registration_closes_at: "2026-12-07T13:00:00Z",
    } as Tournament;
    expect(registrationOpen(t, NOW.getTime())).toBe(true);
    expect(registrationOpen(t, NOW.getTime() + 2 * 3600_000)).toBe(false);
    expect(registrationOpen({ ...t, status: "CheckIn" }, NOW.getTime())).toBe(
      false,
    );
  });

  it("shows a countdown as a clock", () => {
    expect(clock(65_000)).toMatch(/1:05$/);
    expect(clock(3 * 3600_000 + 61_000)).toMatch(/^0?3:01:01$/);
  });
});

describe("entries", () => {
  it("finds your own entry, as captain or member, never a withdrawn one", () => {
    const list = [
      entry({ _id: "gone", captain: "me", status: "Withdrawn" }),
      entry({ _id: "team", captain: "x", members: ["x", "me"] }),
    ];
    expect(entryOf(list, "me")?._id).toBe("team");
    expect(entryOf(list, "nobody")).toBeUndefined();
  });

  it("counts the place on the waitlist", () => {
    const list = [
      entry({ _id: "a", status: "Waitlisted", created_at: "2026-12-01" }),
      entry({ _id: "b", status: "Waitlisted", created_at: "2026-12-02" }),
    ] as Participant[];
    expect(waitlistPosition(list, list[1])).toBe(2);
  });
});

describe("the form", () => {
  it("starts from the server's defaults", () => {
    const draft = defaultDraft(NOW, {
      announce_channel: "ch",
      participant_role: "r1",
      public_by_default: true,
    });
    expect(draft.announceChannel).toBe("ch");
    expect(draft.participantRole).toBe("r1");
    expect(draft.championRole).toBeUndefined();
    expect(draft.public).toBe(true);
    expect(draft.startsAt.getTime()).toBeGreaterThan(draft.closesAt.getTime());
  });

  it("names every problem", () => {
    const draft = {
      ...defaultDraft(NOW),
      teamSize: 0,
      maxParticipants: LIMITS.maxParticipants[1] + 1,
      commentary: true,
      commentators: [],
    };
    draft.closesAt = new Date(draft.opensAt.getTime() - 1);
    const problems = draftProblems(draft);
    expect(problems.name).toBe("name");
    expect(problems.game).toBe("game");
    expect(problems.teamSize).toBe("teamSize");
    expect(problems.maxParticipants).toBe("maxParticipants");
    expect(problems.closesAt).toBe("closesBeforeOpens");
    expect(problems.commentators).toBe("commentators");
  });

  it("needs room for two per group", () => {
    const draft = {
      ...defaultDraft(NOW),
      name: "Cup",
      game: "Chess",
      format: "GroupsKnockout" as const,
      maxParticipants: 8,
      groupCount: 8,
    };
    expect(draftProblems(draft).groupCount).toBe("groupsTooMany");
    expect(draftProblems({ ...draft, groupCount: 4 })).toEqual({});
  });

  it("sends the contract's field names, the prize only when set", () => {
    const body = bodyOf({
      ...defaultDraft(NOW),
      name: " Cup ",
      game: "Chess",
      commentary: true,
      commentators: ["u1"],
    });
    expect(body.name).toBe("Cup");
    expect(body.game_name).toBe("Chess");
    expect("prize" in body).toBe(false);
    expect("groups" in body).toBe(false);
    expect(body.commentary).toEqual({ enabled: true, commentators: ["u1"] });
  });
});

describe("organiser steps and seeding", () => {
  it("offers the steps a status allows", () => {
    expect(nextSteps("Draft", 30)).toEqual(["open", "cancel"]);
    expect(nextSteps("Registration", 0)).toEqual(["start", "cancel"]);
    expect(nextSteps("Registration", 30)).toContain("checkin");
    expect(nextSteps("Finished", 0)).toEqual([]);
  });

  it("moves a seed and leaves the list alone at an edge", () => {
    expect(moveSeed(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveSeed(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

describe("scores", () => {
  it("checks a report as the API does", () => {
    expect(scoreProblem(1, 13, 7)).toBeUndefined();
    expect(scoreProblem(1, 2, 2)).toBe("tie");
    expect(scoreProblem(1, 1000, 0)).toBe("tooMany");
    expect(scoreProblem(3, 2, 1)).toBeUndefined();
    expect(scoreProblem(3, 1, 0)).toBe("short");
    expect(scoreProblem(3, 3, 0)).toBe("tooMany");
    expect(scoreProblem(5, 3, 2)).toBeUndefined();
    expect(scoreProblem(3, -1, 2)).toBe("negative");
  });
});

describe("perks", () => {
  it("reads the perks route's flat answer", () => {
    const perks = perksOf({
      level: 0,
      tournament_participants: 16,
      tournament_formats: ["SingleElimination", "RoundRobin"],
      ticket_bot: false,
    });
    expect(perks.level).toBe(0);
    expect(perks.tournament_participants).toBe(16);
    expect(perks.tournament_formats).toEqual([
      "SingleElimination",
      "RoundRobin",
    ]);
    expect(perkLocked(perks, "ticket_bot")).toBe(true);
    expect(perkLocked(perks, "ticket_forms")).toBe(false);
  });

  it("says when level 3 raises a limit, with the number when sent", () => {
    expect(
      limitOf({ level: 0, tournament_referees: 1 }, "tournament_referees"),
    ).toEqual({ max: 1, top: undefined, raised: true });
    expect(
      limitOf(
        { level: 0, tournament_referees: 1, top: { tournament_referees: 20 } },
        "tournament_referees",
      ),
    ).toEqual({ max: 1, top: 20, raised: true });
    expect(
      limitOf({ level: 3, tournament_referees: 20 }, "tournament_referees")
        .raised,
    ).toBe(false);
    expect(limitOf({}, "ticket_panels").max).toBeUndefined();
  });

  it("reads LevelRequired errors", () => {
    expect(
      levelRequired({ type: "LevelRequired", level: 3, feature: "ticket_bot" }),
    ).toEqual({ level: 3, feature: "ticket_bot" });
    expect(levelRequired({ type: "NotFound" })).toBeUndefined();
  });
});

describe("gateway events", () => {
  it("reads the four tournament events", () => {
    const update = readEvent({
      type: "TournamentUpdate",
      _id: "t1",
      server: "s",
      name: "Cup",
      format: "RoundRobin",
      status: "Running",
    });
    expect(update).toMatchObject({
      kind: "tournament",
      tournament: "t1",
      server: "s",
    });
    expect(update?.kind === "tournament" && update.object?.name).toBe("Cup");
    expect(
      readEvent({ type: "TournamentDelete", id: "t1", server: "s" }),
    ).toEqual({ kind: "delete", tournament: "t1", server: "s" });
    expect(
      readEvent({
        type: "TournamentMatchUpdate",
        server: "s",
        match: { _id: "m", tournament: "t1", round: 1 },
      }),
    ).toMatchObject({ kind: "match", tournament: "t1", server: "s" });
    expect(
      readEvent({
        type: "TournamentParticipantUpdate",
        server: "s",
        participant: { _id: "p", tournament: "t1", captain: "u" },
      }),
    ).toMatchObject({ kind: "participant", tournament: "t1" });
    expect(readEvent({ type: "Message" })).toBeUndefined();
  });
});

describe("system messages", () => {
  it("finds the tournament kinds the SDK turned into text", () => {
    expect(tournamentKindOf("tournament_champion is not supported.")).toBe(
      "tournament_champion",
    );
    expect(tournamentKindOf("poll_ended is not supported.")).toBeUndefined();
    expect(tournamentKindOf("Welcome!")).toBeUndefined();
  });
});

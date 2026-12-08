import { describe, expect, it } from "vitest";

import { readEvent } from "./live";
import { levelRequired, limitOf, perkLocked, perksOf } from "./serverSettings";
import { tournamentKindOf } from "./systemKinds";
import type { Match, Participant, Tournament } from "./tournamentApi";
import {
  LIMITS,
  answersOf,
  awaitingApproval,
  bodyOf,
  canInvite,
  canSetResult,
  checkInWindow,
  clock,
  defaultDraft,
  draftProblems,
  entryOf,
  keepOrder,
  keepTimeTogether,
  listOf,
  mapsOf,
  moveSeed,
  mvpCandidates,
  mvpOpen,
  newQuestionId,
  nextSteps,
  nextWeekly,
  noShowFrom,
  ownEntry,
  registrationMissing,
  registrationOpen,
  roundWindow,
  schedulable,
  scoreProblem,
  seriesMaps,
  vetoRemaining,
  vetoTurn,
  waitlistPosition,
  withInvitingTeam,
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
      true,
    );
    expect(registrationOpen({ ...t, status: "Running" }, NOW.getTime())).toBe(
      false,
    );
  });

  it("shows a countdown as a clock", () => {
    expect(clock(65_000)).toMatch(/1:05$/);
    expect(clock(3 * 3600_000 + 61_000)).toMatch(/^0?3:01:01$/);
  });

  // the days are words of the reader's language (labels.countdown), never "7d"
  it("leaves the days out of the clock", () => {
    expect(clock(7 * 86_400_000 + 9 * 3600_000 + 50 * 60_000)).toBe("09:50");
  });

  it("keeps a time and its period on one line", () => {
    const parts = new Intl.DateTimeFormat("ar", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }).formatToParts(new Date("2026-12-07T19:00:00Z"));
    const text = keepTimeTogether(parts);
    const time = parts.findIndex((part) => part.type === "hour");
    const tail = text.slice(text.indexOf(parts[time].value));
    expect(tail).not.toContain(" ");
    expect(tail).toMatch(/[\u00a0\u202f]/);
    expect(keepTimeTogether(parts).replace(/\u00a0/g, " ")).toBe(
      parts
        .map((part) => part.value)
        .join("")
        .replace(/\u00a0/g, " "),
    );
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

  // the server refuses a commentary room without commentators
  it("leaves the commentary out when it is off", () => {
    const body = bodyOf({
      ...defaultDraft(NOW),
      name: "Cup",
      game: "Chess",
      commentary: false,
      commentators: ["u1"],
    });
    expect("commentary" in body).toBe(false);
  });

  it("sends a catalogue game as {id, source}, with its name as the fallback", () => {
    const game = {
      id: "steam:252950",
      name: "Rocket League",
      cover: "https://media.test/proxy?url=x",
      source: "Steam" as const,
    };
    const body = bodyOf({
      ...defaultDraft(NOW),
      name: "Cup",
      game: "Rocket League",
      gameRef: game,
    });
    expect(body.game_ref).toEqual({ id: "steam:252950", source: "Steam" });
    expect(body.game_name).toBe("Rocket League");
    expect("game_ref" in bodyOf({ ...defaultDraft(NOW), game: "Chess" })).toBe(
      false,
    );
  });
});

describe("registration questions", () => {
  const questions = [
    { id: "q1", label: "Name", required: true },
    { id: "q2", label: "Rank", required: false },
  ];

  it("sends filled answers only, trimmed and in order", () => {
    expect(answersOf(questions, { q2: " Gold ", q1: "x".repeat(120) })).toEqual(
      [
        { question: "q1", value: "x".repeat(100) },
        { question: "q2", value: "Gold" },
      ],
    );
    expect(answersOf(questions, { q1: "   " })).toEqual([]);
  });

  it("waits for required answers and the rules' tick", () => {
    const t = { questions, rules_acceptance: true };
    expect(registrationMissing(t, { q1: "a" }, false)).toBe(true);
    expect(registrationMissing(t, { q1: " " }, true)).toBe(true);
    expect(registrationMissing(t, { q1: "a" }, true)).toBe(false);
    expect(registrationMissing({}, {}, false)).toBe(false);
  });

  it("gives new questions ids of their own", () => {
    expect(newQuestionId([])).toBe("q1");
    expect(newQuestionId([{ id: "q1", label: "", required: true }])).toBe("q2");
    expect(
      newQuestionId([
        { id: "q2", label: "", required: true },
        { id: "q3", label: "", required: true },
      ]),
    ).toBe("q1");
  });

  it("checks questions, the rules, the veto and round days in the form", () => {
    const d = defaultDraft(NOW);
    expect(
      draftProblems({
        ...d,
        questions: [{ id: "q1", label: " ", required: true }],
      }).questions,
    ).toBe("questions");
    expect(draftProblems({ ...d, rulesAcceptance: true }).rulesAcceptance).toBe(
      "rulesAcceptance",
    );
    expect(
      draftProblems({ ...d, veto: true, vetoMaps: ["A", "a"] }).vetoMaps,
    ).toBe("vetoMaps");
    // best of 3 in the final: 3 maps and 1 ban do not fit
    expect(
      draftProblems({
        ...d,
        finalBestOf: 3,
        veto: true,
        vetoMaps: ["A", "B", "C"],
        vetoBans: 1,
      }).vetoBans,
    ).toBe("vetoBans");
    expect(
      draftProblems({
        ...d,
        finalBestOf: 3,
        veto: true,
        vetoMaps: ["A", "B", "C", "D"],
        vetoBans: 1,
      }),
    ).toEqual({ name: "name", game: "game" });
    expect(
      draftProblems({ ...d, format: "RoundRobin", roundDays: 20 }).roundDays,
    ).toBe("roundDays");
  });

  it("sends questions, the veto and round days by the contract's names", () => {
    const body = bodyOf({
      ...defaultDraft(NOW),
      format: "RoundRobin",
      questions: [{ id: "q1", label: " Name ", required: true }],
      rulesAcceptance: true,
      veto: true,
      vetoMaps: ["A", " B ", ""],
      vetoBans: 0,
      roundDays: 3,
      repeatWeekly: true,
    });
    expect(body).toMatchObject({
      questions: [{ id: "q1", label: "Name", required: true }],
      rules_acceptance: true,
      veto: { maps: ["A", "B"], bans: 0 },
      round_days: 3,
      repeat_weekly: true,
    });
    // knockouts have no round days, and no veto when it is off
    const knockout = bodyOf({ ...defaultDraft(NOW), roundDays: 3 });
    expect(knockout.round_days).toBeUndefined();
    expect(knockout.veto).toBeUndefined();
  });

  it("reads maps one per line or with commas", () => {
    expect(mapsOf("Ascent\n Bind ,Haven،Split\n\n")).toEqual([
      "Ascent",
      "Bind",
      "Haven",
      "Split",
    ]);
  });
});

describe("organiser steps and seeding", () => {
  it("offers the steps a status allows", () => {
    expect(nextSteps("Draft", 30)).toEqual(["open", "cancel"]);
    expect(nextSteps("Registration", 0)).toEqual(["start", "cancel"]);
    expect(nextSteps("Registration", 30)).toContain("checkin");
    expect(nextSteps("Finished", 0)).toEqual([]);
    // the server finishes a tournament by itself: no "Finish" by hand
    expect(nextSteps("Running", 0)).toEqual(["cancel"]);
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

  it("reads the limits nested as the backend sends them", () => {
    const perks = perksOf({
      level: 1,
      limits: { tournaments_active: 1, tournament_repeat: false },
    });
    expect(perks.level).toBe(1);
    expect(perks.tournaments_active).toBe(1);
    expect(perkLocked(perks, "tournament_repeat")).toBe(true);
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

  it("knows the check-in, schedule, waitlist and referee notices", () => {
    for (const kind of [
      "tournament_checkin_open",
      "tournament_checkin_reminder",
      "tournament_checkin_missed",
      "tournament_cancelled",
      "tournament_rescheduled",
      "tournament_promoted",
      "tournament_waitlisted",
      "tournament_match_disputed",
      "tournament_result_reported",
    ])
      expect(tournamentKindOf(`${kind} is not supported.`)).toBe(kind);
  });
});

describe("map veto", () => {
  const veto = { maps: ["A", "B", "C", "D", "E"], bans: 2 };
  const m = (steps: Match["veto"], best_of = 3) =>
    ({ best_of, veto: steps }) as Match;

  it("bans in turn from side A, then picks, as the API does", () => {
    expect(vetoTurn(veto, m([]))).toEqual({ slot: "a", action: "Ban" });
    expect(vetoTurn(veto, m([{ slot: "a", action: "Ban", map: "A" }]))).toEqual(
      { slot: "b", action: "Ban" },
    );
    const twoBans = m([
      { slot: "a", action: "Ban", map: "A" },
      { slot: "b", action: "Ban", map: "B" },
    ]);
    expect(vetoTurn(veto, twoBans)).toEqual({ slot: "a", action: "Pick" });
    expect(vetoRemaining(veto, twoBans)).toEqual(["C", "D", "E"]);
  });

  it("is over once every game has a map", () => {
    const done = m([
      { slot: "a", action: "Ban", map: "A" },
      { slot: "b", action: "Ban", map: "B" },
      { slot: "a", action: "Pick", map: "D" },
      { slot: "b", action: "Pick", map: "C" },
      { action: "Decider", map: "E" },
    ]);
    expect(vetoTurn(veto, done)).toBeUndefined();
    expect(seriesMaps(done)).toEqual(["D", "C", "E"]);
  });
});

describe("league scheduling", () => {
  const t = { round_days: 3, starts_at: "2026-12-10T00:00:00Z" };

  it("schedules league and group matches only, with round days", () => {
    const league = { bracket: "League" } as Match;
    expect(schedulable(t, league)).toBe(true);
    expect(schedulable(t, { bracket: { Group: { index: 0 } } } as Match)).toBe(
      true,
    );
    expect(schedulable(t, { bracket: "Winners" } as Match)).toBe(false);
    expect(schedulable({ round_days: null }, league)).toBe(false);
  });

  it("gives each round its days", () => {
    const day = 24 * 60 * 60_000;
    const start = Date.parse(t.starts_at);
    expect(roundWindow(t, 1)).toEqual({ from: start, until: start + 3 * day });
    expect(roundWindow(t, 3)).toEqual({
      from: start + 6 * day,
      until: start + 9 * day,
    });
    expect(roundWindow({ ...t, round_days: 0 }, 1)).toBeUndefined();
  });
});

describe("editions and the MVP vote", () => {
  it("runs again on the same weekday and time, after now", () => {
    const week = 7 * 24 * 60 * 60_000;
    const start = Date.parse("2026-11-28T18:00:00Z");
    const now = Date.parse("2026-12-07T12:00:00Z");
    const next = nextWeekly("2026-11-28T18:00:00Z", now).getTime();
    expect(next).toBe(start + 2 * week);
    expect(nextWeekly("2027-01-01T18:00:00Z", now).toISOString()).toBe(
      "2027-01-01T18:00:00.000Z",
    );
  });

  it("lets everyone who played vote, once the final is over", () => {
    const list = [
      entry({ _id: "a", members: ["u1", "u2"], status: "CheckedIn" }),
      entry({ _id: "b", members: ["u3"], status: "Eliminated" }),
      entry({ _id: "c", members: ["u4"], status: "Withdrawn" }),
      entry({ _id: "d", members: ["u2"], status: "Registered" }),
    ];
    expect(mvpCandidates(list)).toEqual(["u1", "u2", "u3"]);
    const t = { status: "Finished" as const, mvp: null, mvp_closed: false };
    const vote = { closes_at: "2026-12-10T00:00:00Z", mvp: null };
    const now = Date.parse("2026-12-08T00:00:00Z");
    expect(mvpOpen(t, vote, now)).toBe(true);
    expect(mvpOpen({ ...t, mvp_closed: true }, vote, now)).toBe(false);
    expect(mvpOpen(t, vote, Date.parse("2026-12-11T00:00:00Z"))).toBe(false);
    expect(mvpOpen({ ...t, status: "Running" }, vote, now)).toBe(false);
  });
});

describe("your entry", () => {
  const team = {
    _id: "T",
    captain: "cap",
    members: ["cap"],
    invited: ["me"],
    status: "Pending",
  } as unknown as Participant;

  it("is not the team that only invited you", () => {
    expect(ownEntry([], team, "me")).toBeUndefined();
    expect(ownEntry([], { ...team, members: ["cap", "me"] }, "me")?._id).toBe(
      "T",
    );
  });

  it("shows the invitation of a team that is not in the list yet", () => {
    expect(withInvitingTeam([], team, "me").map((p) => p._id)).toEqual(["T"]);
    expect(withInvitingTeam([team], team, "me")).toHaveLength(1);
    expect(withInvitingTeam([], team, "other")).toEqual([]);
    expect(
      withInvitingTeam([], { ...team, members: ["cap", "me"] }, "me"),
    ).toEqual([]);
    expect(
      withInvitingTeam(
        [],
        { ...team, invited: [], invited_substitutes: ["me"] },
        "me",
      ).map((p) => p._id),
    ).toEqual(["T"]);
  });
});

describe("review fixes", () => {
  it("keeps an unsaved seeding order when entries come and go", () => {
    expect(keepOrder(["c", "a", "b"], ["a", "b", "d"])).toEqual([
      "a",
      "b",
      "d",
    ]);
    expect(keepOrder(["b", "a"], ["a", "b", "c"])).toEqual(["b", "a", "c"]);
  });

  it("asks for approval only where it is needed and not given", () => {
    const entries = [
      { _id: "1", status: "Pending", approved: false },
      { _id: "2", status: "Pending", approved: true },
      { _id: "3", status: "Registered" },
    ] as unknown as Participant[];
    const on = { eligibility: { approval_required: true } } as Tournament;
    const off = { eligibility: { approval_required: false } } as Tournament;
    expect(awaitingApproval(on, entries).map((p) => p._id)).toEqual(["1"]);
    expect(awaitingApproval(off, entries)).toEqual([]);
  });

  it("counts the no-show wait from the later of ready and the agreed time", () => {
    const ready = "2026-12-07T18:00:00Z";
    expect(noShowFrom({ ready_at: ready })).toBe(Date.parse(ready));
    expect(
      noShowFrom({ ready_at: ready, scheduled_at: "2026-12-07T19:00:00Z" }),
    ).toBe(Date.parse("2026-12-07T19:00:00Z"));
    expect(noShowFrom({})).toBeUndefined();
    // a league match with round days and no agreed time: the round's end
    const league = { round_days: 2, starts_at: "2026-12-14T19:00:00Z" };
    expect(
      noShowFrom({ ready_at: ready, bracket: "League", round: 1 }, league),
    ).toBe(Date.parse("2026-12-16T19:00:00Z"));
    // started early: the round's days count from when it was ready
    const early = "2026-12-07T12:00:00Z";
    expect(
      noShowFrom({ ready_at: early, bracket: "League", round: 1 }, league),
    ).toBe(Date.parse("2026-12-16T19:00:00Z"));
    expect(
      roundWindow(
        { round_days: 2, starts_at: "2026-12-07T00:00:00Z" },
        1,
        "2026-12-08T00:00:00Z",
      ),
    ).toEqual({
      from: Date.parse("2026-12-08T00:00:00Z"),
      until: Date.parse("2026-12-10T00:00:00Z"),
    });
  });

  it("invites while registration is open, past the team size up to the cap", () => {
    const t = {
      status: "Registration",
      registration_closes_at: "2026-12-30T10:00:00Z",
      team_size: 2,
    } as Tournament;
    const now = Date.parse("2026-12-07T10:00:00Z");
    const team = { members: ["a"], invited: ["b", "c"] };
    expect(canInvite(t, team, now)).toBe(true);
    // the server takes entries and invitations through check-in
    expect(canInvite({ ...t, status: "CheckIn" }, team, now)).toBe(true);
    expect(canInvite({ ...t, status: "Running" }, team, now)).toBe(false);
    expect(canInvite(t, { members: ["a", "b"], invited: [] }, now)).toBe(false);
    expect(
      canInvite(t, { members: ["a"], invited: Array(10).fill("x") }, now),
    ).toBe(false);
  });

  it("sets a decided result only while what it fed is undecided", () => {
    const done = {
      _id: "m1",
      status: "Done",
      next_win: { match: "m2", slot: "a" },
    } as unknown as Match;
    const next = (status: string) =>
      [{ _id: "m2", status }] as unknown as Match[];
    expect(canSetResult(done, next("Ready"))).toBe(true);
    expect(canSetResult(done, next("Done"))).toBe(false);
    expect(canSetResult({ ...done, status: "Running" }, next("Done"))).toBe(
      true,
    );
  });
});

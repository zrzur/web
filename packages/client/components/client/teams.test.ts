import { describe, expect, it } from "vitest";

import {
  FREE_LOGO_SIZE,
  FREE_TEAM_LIMITS,
  PLUS_TEAM_LIMITS,
  TAG_PATTERN,
  canRecruit,
  canRemove,
  logoLimit,
  logoRefusal,
  logoTooLarge,
  memberOf,
  normaliseTag,
  sizeLabel,
  sortMembers,
  teamDraftProblems,
  teamLimits,
  teamOf,
} from "./teams";

describe("team limits", () => {
  it("are the free ones without Plus and the Plus ones with it", () => {
    expect(teamLimits(undefined)).toEqual(FREE_TEAM_LIMITS);
    expect(teamLimits({ plus: true })).toEqual(PLUS_TEAM_LIMITS);
    expect(teamLimits(undefined, true)).toEqual(PLUS_TEAM_LIMITS);
    expect(FREE_TEAM_LIMITS.members).toBe(10);
    expect(PLUS_TEAM_LIMITS.members).toBe(50);
  });

  it("take what the server sent first", () => {
    expect(teamLimits({ plus: false, limits: { members: 12 } }).members).toBe(
      12,
    );
  });
});

describe("tags", () => {
  it("take 2 to 4 capitals, Arabic letters or digits", () => {
    for (const tag of ["ZRZ", "AB", "A1B2", "زرز", "ف1"])
      expect(TAG_PATTERN.test(tag)).toBe(true);
    for (const tag of ["A", "ABCDE", "ab", "A B", "Z-R"])
      expect(TAG_PATTERN.test(tag)).toBe(false);
    expect(normaliseTag(" zr z ")).toBe("ZRZ");
  });
});

describe("a team draft", () => {
  const draft = {
    name: "Falcons",
    tag: "FLC",
    description: "",
    games: ["FC"],
  };
  it("is fine as it is", () => {
    expect(teamDraftProblems(draft)).toEqual({});
  });
  it("names each problem", () => {
    expect(
      teamDraftProblems({
        ...draft,
        name: "F",
        tag: "F",
        description: "x".repeat(501),
        games: ["1", "2", "3", "4", "5", "6"],
        questions: ["q".repeat(101)],
      }),
    ).toEqual({
      name: "name_length",
      tag: "tag_format",
      description: "description_length",
      games: "games_count",
      questions: "question_length",
    });
  });
});

describe("roles", () => {
  it("let captains and co-captains recruit", () => {
    expect(canRecruit("Captain")).toBe(true);
    expect(canRecruit("CoCaptain")).toBe(true);
    expect(canRecruit("Member")).toBe(false);
  });
  it("let co-captains remove members only", () => {
    expect(canRemove("CoCaptain", "Member")).toBe(true);
    expect(canRemove("CoCaptain", "CoCaptain")).toBe(false);
    expect(canRemove("CoCaptain", "Captain")).toBe(false);
    expect(canRemove("Captain", "CoCaptain")).toBe(true);
    expect(canRemove("Member", "Member")).toBe(false);
  });
  it("sort the captain first, then co-captains, then by who came first", () => {
    const sorted = sortMembers([
      { id: "m2", role: "Member" as const, joined_at: 5 },
      { id: "c", role: "CoCaptain" as const, joined_at: 9 },
      { id: "m1", role: "Member" as const, joined_at: 2 },
      { id: "cap", role: "Captain" as const, joined_at: 7 },
    ]);
    expect(sorted.map((member) => member.id)).toEqual(["cap", "c", "m1", "m2"]);
  });
});

describe("answers", () => {
  it("fill every field a team page reads", () => {
    const team = teamOf({ team: { _id: "T", name: "N", tag: "TG" } });
    expect(team._id).toBe("T");
    expect(team.games).toEqual([]);
    expect(team.recruiting).toEqual({ open: false, games: [], questions: [] });
    expect(team.record.wins).toBe(0);
    expect(team.trophies).toEqual([]);
  });
  it("read a member with a compound or a flat id", () => {
    expect(
      memberOf({ _id: { team: "T", user: "U" }, role: "CoCaptain" }, "X"),
    ).toEqual({
      _id: { team: "T", user: "U" },
      role: "CoCaptain",
      joined_at: undefined,
    });
    expect(memberOf({ user: "U", role: "Member" }, "T")._id).toEqual({
      team: "T",
      user: "U",
    });
  });
});

describe("logo size (team_logo_size)", () => {
  it("reads the team's size, 0 meaning no limit", () => {
    expect(teamLimits({ perks: { team_logo_size: 2_500_000 } }).logo_size).toBe(
      2_500_000,
    );
    expect(logoLimit({ perks: { team_logo_size: 1_048_576 } })).toBe(1_048_576);
    expect(logoLimit({ perks: { plus: true, team_logo_size: 0 } })).toBe(
      undefined,
    );
  });

  it("takes the free 1 MB only for a new team without Plus", () => {
    expect(FREE_LOGO_SIZE).toBe(1_048_576);
    expect(logoLimit(undefined)).toBe(FREE_LOGO_SIZE);
    expect(logoLimit(undefined, true)).toBeUndefined();
    // an older server that does not send it: as before, no client check
    expect(logoLimit({ plus: false })).toBeUndefined();
  });

  it("refuses only what is over the limit", () => {
    expect(logoTooLarge({ size: 1_048_577 }, 1_048_576)).toBe(true);
    expect(logoTooLarge({ size: 1_048_576 }, 1_048_576)).toBe(false);
    expect(logoTooLarge({ size: 9e9 }, undefined)).toBe(false);
  });

  it("names sizes as people read them", () => {
    expect(sizeLabel(1_048_576, "en")).toBe("1 MB");
    expect(sizeLabel(2_500_000, "en")).toBe("2.5 MB");
    expect(sizeLabel(2_500_000, "de")).toBe("2,5 MB");
    expect(sizeLabel(2_000_000, "ar")).toBe("2 MB");
    expect(sizeLabel(512_000, "en")).toBe("512 KB");
  });

  it("reads the server's TeamLogoTooLarge", () => {
    expect(
      logoRefusal({
        type: "TeamLogoTooLarge",
        max: 1_048_576,
        plus_max: 2_500_000,
      }),
    ).toEqual({ max: 1_048_576, plusMax: 2_500_000 });
    expect(logoRefusal({ type: "TeamLogoTooLarge", max: 5 })).toEqual({
      max: 5,
      plusMax: undefined,
    });
    expect(logoRefusal({ type: "PlusRequired" })).toBeUndefined();
  });
});

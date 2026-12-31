import { describe, expect, it } from "vitest";

import { initialsText } from "../common/lib/initials";

import {
  FREE_LOGO_SIZE,
  FREE_TEAM_LIMITS,
  TAG_PATTERN,
  TEAM_BADGES,
  TEAM_CREST_CROSS_SYMBOLS,
  TEAM_CREST_FIGURES,
  TEAM_LEVELS,
  TOP_TEAM_LIMITS,
  canRecruit,
  canRemove,
  logoLimit,
  logoRefusal,
  logoTooLarge,
  memberOf,
  nextTeamLevel,
  normaliseTag,
  pickableCrestSymbols,
  readTeamPerks,
  sizeLabel,
  sortMembers,
  teamBadgeOf,
  teamColour,
  teamDraftProblems,
  teamLevelWings,
  teamLimits,
  teamLook,
  teamMonogram,
  teamOf,
  unlockLevel,
} from "./teams";

describe("team limits", () => {
  it("follow the team's Wings level", () => {
    expect(teamLimits({ level: 0 })).toEqual(FREE_TEAM_LIMITS);
    expect(teamLimits({ level: 1 })).toEqual(TOP_TEAM_LIMITS);
    // a level from before (2 or 3) is the same: everything
    expect(teamLimits({ level: 3 })).toEqual(TOP_TEAM_LIMITS);
    expect(FREE_TEAM_LIMITS.members).toBe(10);
    expect(TOP_TEAM_LIMITS.members).toBe(50);
    // 2 Wings unlock every team feature at once (owner, 2026-12-10)
    const one = teamLimits({ level: 1 });
    expect([
      one.banner,
      one.tag_colour,
      one.animated_logo,
      one.featured,
    ]).toEqual([true, true, true, true]);
    // the team tag beside names is gone (server tags, proposal 0025)
    expect("tag" in one).toBe(false);
    expect("badge" in one).toBe(false);
    expect([one.members, one.cocaptains, one.questions]).toEqual([50, 5, 3]);
    expect(TEAM_LEVELS.map((entry) => entry.wings)).toEqual([2]);
    expect(teamLevelWings(1)).toBe(2);
    expect(teamLevelWings(3)).toBe(2);
  });

  it("read the server's perks, flat or under limits", () => {
    expect(teamLimits({ perks: { level: 0, team_banner: true } }).banner).toBe(
      true,
    );
    // the old tag switches are ignored
    expect("tag" in teamLimits({ perks: { level: 0, team_tag: true } })).toBe(
      false,
    );
    expect(
      teamLimits({ perks: { level: 3, limits: { team_banner: false } } })
        .banner,
    ).toBe(false);
    // an older answer (the captain's Plus, no level) keeps its banner
    expect(teamLimits(undefined).banner).toBe(true);
    expect(teamLimits({ plus: true })).toEqual(TOP_TEAM_LIMITS);
  });

  it("name the level that unlocks a look", () => {
    expect(unlockLevel("tag_colour")).toBe(1);
    expect(unlockLevel("banner")).toBe(1);
    expect(unlockLevel("featured")).toBe(1);
    expect(
      unlockLevel("banner", [
        { level: 1, limits: { banner: true } },
        { level: 2, limits: { banner: true } },
      ]),
    ).toBe(1);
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
    expect(logoLimit({ perks: { level: 3, team_logo_size: 0 } })).toBe(
      undefined,
    );
  });

  it("takes the free 1 MB only for a new team", () => {
    expect(FREE_LOGO_SIZE).toBe(1_048_576);
    expect(logoLimit(undefined)).toBe(FREE_LOGO_SIZE);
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
    expect(sizeLabel(2_000_000, "ar")).toBe("2 م.ب");
    expect(sizeLabel(512_000, "en")).toBe("512 KB");
  });

  it("reads the server's TeamLogoTooLarge", () => {
    expect(
      logoRefusal({
        type: "TeamLogoTooLarge",
        max: 1_048_576,
        plus_max: 2_500_000,
      }),
    ).toEqual({ max: 1_048_576, higherMax: 2_500_000, level: undefined });
    expect(
      logoRefusal({ type: "TeamLogoTooLarge", max: 5, level_max: 9, level: 2 }),
    ).toEqual({ max: 5, higherMax: 9, level: 2 });
    expect(logoRefusal({ type: "TeamLogoTooLarge", max: 5 })).toEqual({
      max: 5,
      higherMax: undefined,
      level: undefined,
    });
    expect(logoRefusal({ type: "PlusRequired" })).toBeUndefined();
  });
});

describe("team Wings (GET /teams/<t>/perks)", () => {
  it("reads the level, the Wings and every level", () => {
    const perks = readTeamPerks({
      level: 1,
      wings: 3,
      limits: { team_animated_logo: true, team_banner: false },
      levels: [
        { level: 2, wings: 7, limits: { team_banner: true } },
        { level: 1, wings: 2, limits: { team_tag: true } },
      ],
    });
    expect(perks.level).toBe(1);
    expect(perks.wings).toBe(3);
    expect(perks.limits.animated_logo).toBe(true);
    expect(perks.limits.banner).toBe(false);
    expect(perks.levels.map((entry) => entry.level)).toEqual([1, 2]);
    expect(nextTeamLevel(perks)?.level).toBe(2);
  });

  it("falls back to the default levels", () => {
    const perks = readTeamPerks({ supercharge: { count: 14, level: 3 } });
    expect(perks.wings).toBe(14);
    expect(perks.levels.map((entry) => entry.wings)).toEqual([2]);
    expect(nextTeamLevel(perks)).toBeUndefined();
    const one = readTeamPerks({ level: 0, wings: 1 });
    expect(nextTeamLevel(one)).toEqual(
      expect.objectContaining({ level: 1, wings: 2 }),
    );
  });
});

describe("team looks", () => {
  it("keeps a team's colour, or gives it its own tone", () => {
    expect(teamColour({ _id: "T", tag_colour: "#112233" })).toBe("#112233");
    expect(teamColour({ _id: "T", tag_colour: "#112233" }, false)).not.toBe(
      "#112233",
    );
    expect(teamColour({ _id: "T" })).toBe(teamColour({ _id: "T" }));
  });

  it("draws a monogram from the name, by the app's initials rule", () => {
    expect(teamMonogram("night owls")).toBe("NO");
    expect(teamMonogram("Zrzur")).toBe("Z");
    // the article is skipped and the letters stay apart, as the team's chat
    // draws them: «ص‌ش», never «صا»
    expect(teamMonogram("صقور الشمال R4")).toBe("ص‌ش");
    expect(teamMonogram("صقور الشمال R4")).toBe(
      initialsText("صقور الشمال R4", 2),
    );
    expect(teamMonogram("  ")).toBe("?");
  });

  it("looks the same wherever the team is drawn", () => {
    const page = {
      _id: "T",
      name: "صقور الشمال R4",
      tag_colour: "#C0392B",
      level: 2,
    };
    // an invite carries the team as the server sends it, without the perks
    // the team page loads: the colour and the letters must still agree
    const invite = { ...page };
    expect(teamLook(invite)).toEqual(teamLook(page, true));
    expect(teamLook(page).colour).toBe("#C0392B");
    // a level that does not allow a colour: the same tone everywhere
    expect(teamLook({ ...page, level: 0 }).colour).toBe(
      teamColour({ _id: "T" }, false),
    );
    // no level known: the server only sends a colour while it may show
    expect(
      teamLook({ _id: "T", name: "x", tag_colour: "#112233" }).colour,
    ).toBe("#112233");
  });

  it("knows its badges", () => {
    expect(teamBadgeOf("crown")).toBe("crown");
    expect(teamBadgeOf("nope")).toBe("shield");
    expect(teamBadgeOf(null)).toBe("shield");
  });
});

describe("crest symbols to pick", () => {
  it("leave out cross shapes, but keep the team's own", () => {
    expect(
      pickableCrestSymbols(["gamepad", "headset", "crossed-swords", "bow"]),
    ).toEqual(["headset"]);
    expect(
      pickableCrestSymbols(["sword", "shield", "controller"], "sword"),
    ).toEqual(["sword", "shield"]);
    for (const id of TEAM_CREST_CROSS_SYMBOLS)
      expect([...TEAM_CREST_FIGURES, ...TEAM_BADGES]).toContain(id);
  });
});

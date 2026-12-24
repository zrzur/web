import { describe, expect, it } from "vitest";

import {
  type DiscordMove,
  type DiscordMovePreview,
  activeMoveId,
  botReturnMove,
  buildRequest,
  creationResetsAt,
  defaultChoices,
  formatResetTime,
  isOpen,
  mergeMove,
  moveAvailability,
  moveFailure,
  moveOfEvent,
  moveSession,
  moveToResume,
  movingCount,
  overallProgress,
  phaseStates,
  returnFields,
  skippedGroups,
  stepOf,
  trimStructure,
} from "./discordMove";

const move = (over: Partial<DiscordMove> = {}): DiscordMove =>
  ({
    _id: "M1",
    guild_id: "900000000000000001",
    guild_name: "Arabic Gamers",
    guild_icon_url: null,
    role: "owner",
    manage_server: false,
    state: "preview_ready",
    phase: null,
    progress: { done: 0, total: 0 },
    error: null,
    server: null,
    created_at: "2026-12-15T19:00:00Z",
    updated_at: "2026-12-15T19:00:00Z",
    bot_in_guild: true,
    preview: null,
    result: null,
    ...over,
  }) as DiscordMove;

const preview = (): DiscordMovePreview =>
  ({
    name: "Arabic Gamers — a very long server name over the limit",
    structure: {
      channels: [
        {
          key: "c1",
          name: "welcome",
          role_permissions: { r2: { allow: 1, deny: 0 } },
        },
      ],
      categories: [
        {
          title: "Info",
          channels: [
            { key: "c2", name: "rules" },
            {
              key: "c3",
              name: "news",
              role_permissions: {
                r1: { allow: 1, deny: 0 },
                r2: { allow: 2, deny: 0 },
              },
            },
          ],
          role_permissions: { r2: { allow: 4, deny: 0 } },
        },
        { title: "Staff", channels: [{ key: "c4", name: "staff" }] },
        { title: "Empty from the start", channels: [] },
      ],
      roles: [
        { key: "r1", name: "Admin", hoist: true, allow: 0 },
        { key: "r2", name: "Mods", hoist: true, allow: 0 },
        { key: "r3", name: "Members", hoist: false, allow: 0 },
      ],
      system_channel: "c4",
    },
    report: {},
    groups: {
      channels: { count: 4, items: [] },
      roles: {
        count: 3,
        items: [
          { id: "r1", name: "Admin", held_back: true, moderation: true },
          { id: "r2", name: "Mods", moderation: true },
          { id: "r3", name: "Members" },
        ],
      },
      emoji: {
        count: 3,
        fits: 2,
        items: [
          { id: "e1", name: "a" },
          { id: "e2", name: "b" },
          { id: "e3", name: "c" },
        ],
      },
      stickers: { count: 1, fits: 1, items: [{ id: "s1", name: "wave" }] },
      look: { icon: true, banner: false, description: true },
      welcome: {
        rules_channel: "c2",
        welcome_screen: false,
        onboarding_questions: 1,
      },
      safety: { automod_rules: 2, read: true },
      events: { count: 1, items: [{ id: "v1", name: "Game night" }] },
    },
    warnings: [],
  }) as unknown as DiscordMovePreview;

describe("discord move: availability", () => {
  it("is open only when the server says so", () => {
    expect(moveAvailability(undefined)).toEqual({
      open: false,
      carryOver: false,
    });
    const client = {
      configuration: {
        features: { discord_move: true, discord_move_carry_over: false },
      },
    } as never;
    expect(moveAvailability(client)).toEqual({ open: true, carryOver: false });
  });
});

describe("discord move: return addresses", () => {
  it("reads the code, state and server, nothing else", () => {
    expect(
      returnFields("?code=abc&state=xyz&guild_id=9&permissions=19456&extra=1"),
    ).toEqual({ code: "abc", state: "xyz", guildId: "9", denied: false });
  });
  it("knows a refusal at Discord", () => {
    expect(returnFields("?error=access_denied&state=xyz").denied).toBe(true);
  });
});

describe("discord move: states", () => {
  it("maps every state to a step", () => {
    const table: [DiscordMove["state"], string][] = [
      ["awaiting_bot", "bot"],
      ["queued", "reading"],
      ["reading", "reading"],
      ["preview_ready", "preview"],
      ["building", "building"],
      ["announcing", "announce"],
      ["done", "done"],
      ["failed", "failed"],
      ["cancelled", "cancelled"],
    ];
    for (const [state, step] of table) expect(stepOf({ state })).toBe(step);
  });
  it("carries on with the open move only", () => {
    expect(isOpen({ state: "building" })).toBe(true);
    expect(isOpen({ state: "failed" })).toBe(false);
    const moves = [
      move({ _id: "a", state: "done" }),
      move({ _id: "b", state: "awaiting_bot" }),
    ];
    expect(moveToResume(moves)?._id).toBe("b");
    expect(moveToResume([move({ state: "cancelled" })])).toBeUndefined();
    expect(
      moveToResume([
        move({
          state: "failed",
          error: { code: "build_failed", resumable: false },
        }),
      ]),
    ).toBeUndefined();
    expect(
      moveToResume([
        move({
          _id: "f",
          state: "failed",
          error: { code: "build_failed", resumable: true },
        }),
      ])?._id,
    ).toBe("f");
  });
  it("keeps the preview an event leaves out", () => {
    const held = move({ preview: preview() });
    const update = move({ state: "building", phase: "emoji" });
    const merged = mergeMove(held, update);
    expect(merged.state).toBe("building");
    expect(merged.preview).toBe(held.preview);
    // another move replaces it whole
    expect(mergeMove(held, move({ _id: "M2" })).preview).toBeNull();
  });
});

describe("discord move: progress", () => {
  it("counts finished phases and the part of the current one", () => {
    const value = overallProgress(
      move({
        state: "building",
        phase: "emoji",
        progress: { done: 5, total: 10 },
      }),
    );
    // emoji is the third of eight build phases
    expect(value).toBeCloseTo((2 + 0.5) / 8);
    expect(overallProgress(move({ state: "announcing" }))).toBe(1);
    expect(overallProgress(move({ state: "reading", phase: "unknown" }))).toBe(
      0,
    );
    expect(
      overallProgress(
        move({
          state: "reading",
          phase: "channels",
          progress: { done: 0, total: 0 },
        }),
      ),
    ).toBeCloseTo(1 / 6);
  });
  it("marks each build phase done, now or next", () => {
    const states = phaseStates({ state: "building", phase: "stickers" });
    expect(states.slice(0, 5).map((entry) => entry.state)).toEqual([
      "done",
      "done",
      "done",
      "now",
      "next",
    ]);
    expect(
      phaseStates({ state: "done", phase: null }).every(
        (entry) => entry.state === "done",
      ),
    ).toBe(true);
  });
});

describe("discord move: the build request", () => {
  it("opens with everything on, the name cut to 32 characters", () => {
    const choices = defaultChoices(preview(), {
      manageServer: false,
      carryOver: true,
    });
    expect(Array.from(choices.name).length).toBe(32);
    // AutoMod needs Manage Server for the bot
    expect(choices.safety).toBe(false);
    expect(
      defaultChoices(preview(), { manageServer: true, carryOver: true }).safety,
    ).toBe(true);
  });

  it("drops unticked channels, empty categories and the rights of unticked roles", () => {
    const trimmed = trimStructure(
      preview().structure,
      new Set(["c4", "c3", "r2"]),
    );
    expect(trimmed.channels?.map((channel) => channel.key)).toEqual(["c1"]);
    expect(trimmed.channels?.[0].role_permissions).toEqual({});
    // Staff lost its only channel; a category empty from the start stays
    expect(trimmed.categories?.map((category) => category.title)).toEqual([
      "Info",
      "Empty from the start",
    ]);
    expect(trimmed.categories?.[0].role_permissions).toEqual({});
    expect(trimmed.roles?.map((role) => role.key)).toEqual(["r1", "r3"]);
    expect(trimmed.system_channel).toBeNull();
  });

  it("sends the groups, the skipped items and the roles never carried", () => {
    const choices = defaultChoices(preview(), {
      manageServer: true,
      carryOver: true,
    });
    choices.stickers = false;
    choices.skip = new Set(["e2", "v1", "r3"]);
    // a held-back role and a removed role are not sent
    choices.noCarry = new Set(["r1", "r2", "r3"]);
    const request = buildRequest(preview(), choices);
    expect(request.groups).toEqual({
      look: true,
      emoji: true,
      stickers: false,
      welcome: true,
      safety: true,
      events: true,
    });
    expect(request.skip).toEqual({
      emoji: ["e2"],
      stickers: [],
      events: ["v1"],
    });
    expect(request.no_carry).toEqual(["r2"]);
    expect(request.carry_over).toBe(true);
    // moderation roles start off
    expect(request.carry).toEqual([]);
    expect(request.into).toBeNull();
    expect(request.structure.roles?.map((role) => role.key)).toEqual([
      "r1",
      "r2",
    ]);
  });

  it("counts what moves, within what fits", () => {
    const emoji = preview().groups.emoji;
    expect(movingCount(emoji, new Set())).toBe(2);
    expect(movingCount(emoji, new Set(["e1", "e2"]))).toBe(1);
    expect(movingCount(emoji, new Set(), false)).toBe(0);
  });
});

describe("discord move: failures", () => {
  it("names each error of the contract", () => {
    expect(moveFailure({ type: "DiscordGuildNotAllowed" })).toBe(
      "guild_not_allowed",
    );
    expect(moveFailure({ type: "DiscordWrongGuild" })).toBe("wrong_guild");
    expect(moveFailure({ type: "DiscordCannotPost" })).toBe("cannot_post");
    expect(moveFailure({ type: "DiscordUnavailable" })).toBe("unavailable");
    expect(moveFailure({ type: "LinkedSignInFailed" })).toBe("link_failed");
    expect(
      moveFailure({ type: "FeatureDisabled", feature: "discord_move" }),
    ).toBe("disabled");
    expect(
      moveFailure({ cause: { type: "DiscordMoveState", state: "done" } }),
    ).toBe("move_state");
    expect(moveFailure(new Error("network"))).toBe("other");
  });
  it("finds the open move named by DiscordMoveActive", () => {
    expect(activeMoveId({ type: "DiscordMoveActive", id: "M9" })).toBe("M9");
    expect(activeMoveId({ type: "DiscordMoveActive" })).toBeUndefined();
  });
});

describe("discord move: this tab's memory", () => {
  const storage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    } as unknown as Storage;
  };

  it("keeps the sign-in for 30 minutes, then forgets it", () => {
    const store = storage();
    const link = {
      discord_user: { id: "1", name: "maher" },
      guilds: [],
      hidden: 0,
    };
    moveSession.setLink(link as never, store);
    expect(moveSession.link(Date.now(), store)).toEqual(link);
    expect(
      moveSession.link(Date.now() + 31 * 60 * 1000, store),
    ).toBeUndefined();
    // and it was removed
    expect(moveSession.link(Date.now(), store)).toBeUndefined();
  });

  it("finds the move a bot return belongs to", () => {
    const moves = [
      move({ _id: "old", state: "done" }),
      move({ _id: "wait", state: "awaiting_bot", guild_id: "9" }),
    ];
    expect(botReturnMove(moves, "old", "9")?._id).toBe("old");
    expect(botReturnMove(moves, undefined, "9")?._id).toBe("wait");
    expect(botReturnMove(moves, undefined, "8")).toBeUndefined();
  });
});

describe("discord move: the result", () => {
  it("groups skipped files by kind and reason", () => {
    expect(
      skippedGroups([
        { kind: "emoji", name: "big", reason: "too_large" },
        { kind: "emoji", name: "huge", reason: "too_large" },
        { kind: "sticker", name: "dance", reason: "lottie" },
      ]),
    ).toEqual([
      { kind: "emoji", reason: "too_large", names: ["big", "huge"] },
      { kind: "sticker", reason: "lottie", names: ["dance"] },
    ]);
  });
});

describe("server creation pace", () => {
  it("reads the reset time from a stopped move or a refused build", () => {
    expect(
      creationResetsAt({
        error: {
          code: "server_creation_limit",
          resumable: true,
          resets_at: 1797461727998,
        },
      }),
    ).toBe(1797461727998);
    expect(
      creationResetsAt({
        type: "TooManyServerCreations",
        max: 1,
        days: 1,
        resets_at: 1797461727998,
      }),
    ).toBe(1797461727998);
    expect(
      creationResetsAt({ error: { code: "build_failed" } }),
    ).toBeUndefined();
    expect(
      moveFailure({ type: "TooManyServerCreations", max: 1, days: 1 }),
    ).toBe("creation_limit");
  });

  it("names the day and the hour", () => {
    const text = formatResetTime(Date.UTC(2026, 11, 17, 9, 30), "en-GB");
    expect(text).toMatch(/2026/);
    expect(text).toMatch(/:/);
  });

  it("carries a moderation role only when switched on, never a held-back one", () => {
    const choices = defaultChoices(preview(), {
      manageServer: true,
      carryOver: true,
    });
    // r1 is held back, r3 is not a moderation role (no switch needed)
    choices.carry = new Set(["r1", "r2", "r3"]);
    expect(buildRequest(preview(), choices).carry).toEqual(["r2"]);
    // a role left out of the move is not sent either
    choices.skip = new Set(["r2"]);
    expect(buildRequest(preview(), choices).carry).toEqual([]);
  });
});

describe("what is kept in the tab", () => {
  it("another account never sees the last one's Discord servers", () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    } as unknown as Storage;
    const link = {
      discord_user: { id: "1", name: "a" },
      guilds: [],
      hidden: 0,
    };
    moveSession.claim("me", storage);
    moveSession.setLink(link, storage);
    moveSession.claim("me", storage);
    expect(moveSession.link(Date.now(), storage)).toEqual(link);
    moveSession.claim("someone else", storage);
    expect(moveSession.link(Date.now(), storage)).toBeUndefined();
  });

  it("only a move's own event carries a move", () => {
    expect(moveOfEvent({ type: "Message" })).toBeUndefined();
    expect(moveOfEvent(undefined)).toBeUndefined();
    expect(moveOfEvent({ type: "DiscordMoveUpdate", move: move() })?._id).toBe(
      "M1",
    );
  });
});

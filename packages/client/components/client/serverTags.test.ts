import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_PERKS,
  SERVER_TAG_BADGES,
  SERVER_TAG_BASE_BADGES,
  SERVER_TAG_GROUPS,
  cooldownMinutes,
  installServerTagCapture,
  movePerk,
  normaliseServerTag,
  notEnoughWings,
  noteServerTagUser,
  perkRequired,
  perkWings,
  readPerkState,
  readServerTagEvent,
  resetServerTags,
  serverTagApi,
  serverTagBadgeOf,
  serverTagBadges,
  serverTagOf,
  serverTagOfServer,
  serverTagProblem,
  tagCooldown,
  tagInvalid,
} from "./serverTags";
import { TEAM_BADGES } from "./teams";

afterEach(() => resetServerTags());

describe("server tag badges (proposal 0025)", () => {
  it("keeps the team badge ids as the base badges", () => {
    expect([...SERVER_TAG_BASE_BADGES]).toEqual([...TEAM_BADGES]);
    expect(SERVER_TAG_BADGES).toHaveLength(84);
    expect(new Set(SERVER_TAG_BADGES).size).toBe(84);
  });

  it("groups the other badges for the picker", () => {
    expect(SERVER_TAG_GROUPS.map((group) => group.id)).toEqual([
      "animals",
      "food",
      "things",
      "sky",
    ]);
    const grouped = SERVER_TAG_GROUPS.flatMap((group) => group.badges);
    expect(grouped).toHaveLength(60);
    for (const badge of grouped)
      expect(TEAM_BADGES as readonly string[]).not.toContain(badge);
  });

  it("allows every badge: they come free with the tag", () => {
    expect(serverTagBadges([])).toEqual([...SERVER_TAG_BADGES]);
    expect(serverTagBadges(["server_tag"])).toContain("fox");
  });

  it("draws the shield for a badge it does not know", () => {
    expect(serverTagBadgeOf("parrot")).toBe("parrot");
    expect(serverTagBadgeOf("unicorn")).toBe("shield");
    expect(serverTagBadgeOf(null)).toBe("shield");
  });
});

describe("tag text", () => {
  it("is 1 to 4 characters, in capitals, without spaces", () => {
    expect(normaliseServerTag(" z rz ")).toBe("ZRZ");
    expect(serverTagProblem("a")).toBeUndefined();
    expect(serverTagProblem("zrzr")).toBeUndefined();
    expect(serverTagProblem("")).toBe("length");
    expect(serverTagProblem("ZRZUR")).toBe("length");
  });

  it("takes Arabic letters and digits and the listed symbols, no emoji", () => {
    expect(serverTagProblem("زرزر")).toBeUndefined();
    expect(serverTagProblem("٢٠٢٦")).toBeUndefined();
    expect(serverTagProblem("A&B!")).toBeUndefined();
    expect(serverTagProblem("#1:~")).toBeUndefined();
    expect(serverTagProblem("A😀")).toBe("characters");
    expect(serverTagProblem("A/B")).toBe("characters");
  });
});

describe("perks (GET /servers/:id/perks)", () => {
  it("reads the chosen and active perks, the catalog and the Wings", () => {
    const state = readPerkState({
      level: 1,
      chosen: ["server_tag"],
      active: ["server_tag"],
      catalog: [{ id: "server_tag", wings: 1, badges: TEAM_BADGES }],
      wings: { count: 4, used: 1, free: 3 },
    });
    expect(state.chosen).toEqual(["server_tag"]);
    expect(state.active).toEqual(["server_tag"]);
    expect(state.wings).toEqual({ count: 4, used: 1, free: 3 });
    expect(perkWings(state, "server_tag")).toBe(1);
  });

  it("leaves out the old badge packs an older server still sends", () => {
    const state = readPerkState({
      chosen: ["server_tag", "badges_pets"],
      active: ["server_tag", "badges_pets"],
      catalog: [
        { id: "server_tag", wings: 1 },
        { id: "badges_pets", wings: 3, badges: ["cat"] },
      ],
    });
    expect(state.chosen).toEqual(["server_tag"]);
    expect(state.active).toEqual(["server_tag"]);
    expect(state.catalog.map((perk) => perk.id)).toEqual(["server_tag"]);
  });

  it("falls back to the default prices from an older server", () => {
    const state = readPerkState({ level: 0 });
    expect(state.chosen).toEqual([]);
    expect(state.catalog).toEqual(DEFAULT_PERKS);
    expect(DEFAULT_PERKS).toEqual([{ id: "server_tag", wings: 1 }]);
    expect(perkWings(state, "server_tag")).toBe(1);
  });

  it("moves a perk one place up or down", () => {
    const order = ["server_tag", "badges_pets", "badges_flex"];
    expect(movePerk(order, "badges_flex", -1)).toEqual([
      "server_tag",
      "badges_flex",
      "badges_pets",
    ]);
    expect(movePerk(order, "server_tag", -1)).toBe(order);
    expect(movePerk(order, "badges_flex", 1)).toBe(order);
  });
});

describe("errors", () => {
  it("reads the feature's errors by their names", () => {
    expect(
      tagCooldown({ type: "ServerTagCooldown", retry_after_secs: 61 }),
    ).toBe(61);
    expect(cooldownMinutes(61)).toBe(2);
    expect(cooldownMinutes(5)).toBe(1);
    expect(perkRequired({ type: "PerkRequired", perk: "server_tag" })).toBe(
      "server_tag",
    );
    expect(
      notEnoughWings({ type: "NotEnoughWings", needed: 3, free: 1 }),
    ).toEqual({ needed: 3, free: 1 });
    expect(
      tagInvalid({
        type: "ServerTagInvalid",
        field: "tag",
        reason: "reserved",
      }),
    ).toEqual({ field: "tag", reason: "reserved" });
    expect(tagCooldown({ type: "NotFound" })).toBeUndefined();
  });
});

describe("the routes", () => {
  it("calls the contract's routes and bodies", async () => {
    const raw = vi.fn(async () => ({}));
    const api = serverTagApi({ api: { raw } } as never);
    await api.setTag("S1", { tag: "ZRZ", badge: "bee", colour: "#e0195f" });
    await api.removeTag("S1");
    await api.perkOn("S1", "server_tag");
    await api.perkOff("S1", "server_tag");
    await api.reorder("S1", ["server_tag"]);
    await api.profile("S1");
    await api.wearable();
    await api.wear("S1");
    await api.wear(null);
    expect(raw.mock.calls).toEqual([
      [
        "patch",
        "/servers/S1",
        { tag: { tag: "ZRZ", badge: "bee", colour: "#e0195f" } },
      ],
      ["patch", "/servers/S1", { remove: ["Tag"] }],
      ["put", "/servers/S1/perks/server_tag", undefined],
      ["delete", "/servers/S1/perks/server_tag", undefined],
      ["put", "/servers/S1/perks", { order: ["server_tag"] }],
      ["get", "/servers/S1/profile", undefined],
      ["get", "/users/@me/server_tags", undefined],
      ["patch", "/users/@me", { server_tag: "S1" }],
      ["patch", "/users/@me", { remove: ["ServerTag"] }],
    ]);
  });

  it("reads a server's stored tag", () => {
    expect(
      serverTagOfServer({
        _id: "S1",
        tag: { tag: "ZRZ", badge: "cat", colour: "#112233", changed_at: 5 },
      }),
    ).toEqual({ tag: "ZRZ", badge: "cat", colour: "#112233", changed_at: 5 });
    expect(serverTagOfServer({ _id: "S1" })).toBeNull();
  });
});

describe("the tag a person wears", () => {
  const look = { server: "S1", tag: "ZRZ", badge: "bee", colour: "#e0195f" };

  it("is read from users and from UserUpdate, set and cleared", () => {
    noteServerTagUser("U1", { _id: "U1", username: "maher" });
    expect(serverTagOf("U1")).toBeNull();
    readServerTagEvent({
      type: "UserUpdate",
      id: "U1",
      data: { server_tag: look },
    });
    expect(serverTagOf("U1")).toEqual(look);
    // a later whole copy without the field does not undo the update
    noteServerTagUser("U1", { _id: "U1", username: "maher" });
    expect(serverTagOf("U1")).toEqual(look);
    readServerTagEvent({
      type: "UserUpdate",
      id: "U1",
      data: {},
      clear: ["ServerTag"],
    });
    expect(serverTagOf("U1")).toBeNull();
  });

  it("is read from Ready and lost when the server is deleted", () => {
    readServerTagEvent({
      type: "Ready",
      users: [{ _id: "U2", username: "sara", server_tag: look }],
    });
    expect(serverTagOf("U2")?.tag).toBe("ZRZ");
    readServerTagEvent({ type: "ServerDelete", id: "S1" });
    expect(serverTagOf("U2")).toBeNull();
  });

  it("is captured from every user the client takes in", () => {
    const seen: string[] = [];
    const fake = {
      users: {
        getOrCreate: (id: string, _data?: unknown) => {
          seen.push(id);
          return { id };
        },
        hydrateIfNotHas: (id: string, _data?: unknown) => {
          seen.push(id);
        },
      },
      events: { on: vi.fn() },
    };
    installServerTagCapture(fake as never);
    installServerTagCapture(fake as never);
    fake.users.getOrCreate("U3", { _id: "U3", server_tag: look } as never);
    fake.users.hydrateIfNotHas("U4", { _id: "U4", server_tag: null } as never);
    expect(seen).toEqual(["U3", "U4"]);
    expect(serverTagOf("U3")?.server).toBe("S1");
    expect(serverTagOf("U4")).toBeNull();
    expect(fake.events.on).toHaveBeenCalledTimes(1);
  });
});

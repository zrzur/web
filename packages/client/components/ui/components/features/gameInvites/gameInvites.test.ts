import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  current: undefined as
    | {
        joinSecret?: (id: string) => Promise<string | null>;
        join?: (target: object) => Promise<string>;
      }
    | undefined,
}));

vi.mock("@revolt/client/ActivityWorker", () => ({
  desktopActivity: () => bridge.current,
}));

import {
  canAskToJoin,
  followJoin,
  inviteExpired,
  minutesLeft,
  ownGame,
  ownJoinSecret,
} from "./gameInvites";

const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
const at = (ms: number) => new Date(NOW + ms).toISOString();

beforeEach(() => {
  bridge.current = undefined;
});

describe("expiry", () => {
  it("an invite is valid until its time, then expired", () => {
    expect(inviteExpired({ expires_at: at(1) }, NOW)).toBe(false);
    expect(inviteExpired({ expires_at: at(0) }, NOW)).toBe(true);
    expect(inviteExpired({ expires_at: "not a date" }, NOW)).toBe(true);
  });

  it("minutes left round up and never show 0 while valid", () => {
    expect(minutesLeft({ expires_at: at(15 * 60_000) }, NOW)).toBe(15);
    expect(minutesLeft({ expires_at: at(61_000) }, NOW)).toBe(2);
    expect(minutesLeft({ expires_at: at(5_000) }, NOW)).toBe(1);
  });
});

describe("Ask to join", () => {
  it("is offered only where the person allows it for you", () => {
    expect(canAskToJoin(undefined, true, false)).toBe(false);
    expect(canAskToJoin(null, true, false)).toBe(false);
    expect(canAskToJoin("Friends", false, false)).toBe(false);
    expect(canAskToJoin("Friends", true, false)).toBe(true);
    expect(canAskToJoin("Mutual", false, false)).toBe(true);
    expect(canAskToJoin("Mutual", true, true)).toBe(false);
  });
});

describe("the game to invite to", () => {
  it("prefers what an app reports, with its group and whether it takes people in", () => {
    expect(
      ownGame({
        rpc: {
          type: "Playing",
          name: "Moon Cats",
          application_id: "123",
          party: { size: 2, max: 4 },
          joinable: true,
        },
        rpcGameId: "game.moon-cats",
        desktop: { name: "Other", type: "Playing" },
        desktopGameId: "game.other",
      }),
    ).toEqual({
      game: {
        name: "Moon Cats",
        application_id: "123",
        game_id: "game.moon-cats",
      },
      party: { size: 2, max: 4 },
      joinable: true,
    });
  });

  it("falls back to a game on Zrzur's list that is running", () => {
    expect(
      ownGame({
        rpc: null,
        desktop: { name: "Chess Club", type: "Playing" },
        desktopGameId: "game.chess-club",
      }),
    ).toEqual({
      game: { name: "Chess Club", game_id: "game.chess-club" },
      joinable: false,
    });
  });

  it("offers nothing for music, apps or programs not on the list", () => {
    expect(ownGame({ rpc: { type: "Listening", name: "Song" } })).toBe(
      undefined,
    );
    expect(ownGame({ desktop: { name: "Editor", type: "Playing" } })).toBe(
      undefined,
    );
    expect(ownGame(undefined)).toBe(undefined);
  });
});

describe("joining", () => {
  const join = {
    game: { name: "Moon Cats", application_id: "123", game_id: "game.moon" },
    secret: "party:77",
    voice_channel: "01VOICE",
  };

  it("hands the secret to the desktop app", async () => {
    const calls: object[] = [];
    bridge.current = {
      join: async (target) => {
        calls.push(target);
        return "sent";
      },
    };
    await expect(followJoin(join)).resolves.toBe("sent");
    expect(calls).toEqual([
      {
        applicationId: "123",
        gameId: "game.moon",
        name: "Moon Cats",
        secret: "party:77",
      },
    ]);
  });

  it("meets in voice when the desktop app can't, or there is none", async () => {
    bridge.current = { join: async () => "unavailable" };
    await expect(followJoin(join)).resolves.toBe("voice");
    bridge.current = {
      join: async () => {
        throw new Error("closed");
      },
    };
    await expect(followJoin(join)).resolves.toBe("voice");
    bridge.current = undefined;
    await expect(followJoin(join)).resolves.toBe("voice");
    await expect(followJoin({ game: { name: "Moon Cats" } })).resolves.toBe(
      "unavailable",
    );
  });

  it("reads your own secret only from the desktop app", async () => {
    await expect(ownJoinSecret("123")).resolves.toBe(undefined);
    bridge.current = { joinSecret: async () => "lobby:1" };
    await expect(ownJoinSecret("123")).resolves.toBe("lobby:1");
    await expect(ownJoinSecret(undefined)).resolves.toBe(undefined);
    bridge.current = { joinSecret: async () => null };
    await expect(ownJoinSecret("123")).resolves.toBe(undefined);
  });
});

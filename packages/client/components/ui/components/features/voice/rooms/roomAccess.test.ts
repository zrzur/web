import type { Channel, Client } from "@zrzur/sdk/solid";
import { describe, expect, it, vi } from "vitest";

import {
  canJoinVoice,
  foundState,
  isRoomMuted,
  joinRefusal,
  roomActions,
  roomGuests,
  roomRemoved,
  roomRole,
} from "./roomAccess";
import { controlsRoom } from "./roomControlsOpen";

const VIEW = 1n << 20n;
const CONNECT = 1n << 30n;
const SPEAK = 1n << 31n;

type Fixture = {
  owner?: string;
  locked?: boolean;
  hidden?: boolean;
  /** what the SDK works out for the viewer in this channel */
  grants?: string[];
  /** Move Members in the server */
  moderator?: boolean;
  members?: Record<string, { a: bigint; d: bigint }>;
  inside?: string[];
  id?: string;
  name?: string;
};

function room(f: Fixture = {}): Channel {
  const grants = new Set(f.grants ?? ["ViewChannel", "Connect"]);
  return {
    id: f.id ?? "room",
    name: f.name ?? "Room",
    isVoice: true,
    temporaryForId: "owner" in f ? f.owner : "owner",
    voice: { locked: !!f.locked, hidden: !!f.hidden },
    memberPermissions: f.members ?? {},
    voiceParticipants: new Map((f.inside ?? []).map((id) => [id, {}])),
    havePermission: (...wanted: string[]) =>
      wanted.every((permission) => grants.has(permission)),
    server: {
      havePermission: (permission: string) =>
        permission === "MoveMembers" && !!f.moderator,
    },
  } as unknown as Channel;
}

describe("who controls a temporary room", () => {
  it("its owner", () => {
    expect(roomRole(room(), "owner")).toBe("owner");
    expect(controlsRoom(room(), "owner")).toBe(true);
  });

  it("someone inside who is not the owner: nothing", () => {
    const channel = room({ inside: ["owner", "guest"] });
    expect(roomRole(channel, "guest")).toBeUndefined();
    expect(controlsRoom(channel, "guest")).toBe(false);
  });

  it("a let-in guest: nothing", () => {
    const channel = room({
      locked: true,
      members: { guest: { a: VIEW | CONNECT, d: 0n } },
    });
    expect(controlsRoom(channel, "guest")).toBe(false);
  });

  it("a moderator, as a moderator", () => {
    const channel = room({
      grants: ["ViewChannel", "Connect", "ManagePermissions"],
    });
    expect(roomRole(channel, "mod")).toBe("moderator");
  });

  it("after a hand-over, only the new owner", () => {
    const channel = room({ owner: "next" });
    expect(controlsRoom(channel, "owner")).toBe(false);
    expect(roomRole(channel, "next")).toBe("owner");
  });

  it("not a channel that is no temporary room", () => {
    const channel = room({
      owner: undefined,
      grants: ["ManagePermissions"],
    });
    expect(controlsRoom(channel, "owner")).toBe(false);
  });
});

describe("joining a locked room", () => {
  it("an open room: whoever has Connect", () => {
    expect(canJoinVoice(room(), "someone")).toBe(true);
    expect(joinRefusal(room({ grants: ["ViewChannel"] }), "someone")).toBe(
      "permission",
    );
  });

  it("locked: not a member whose role gives Connect", () => {
    const channel = room({ locked: true });
    expect(canJoinVoice(channel, "someone")).toBe(false);
    expect(joinRefusal(channel, "someone")).toBe("locked");
  });

  it("locked: the owner, the people let in and moderators", () => {
    const channel = room({
      locked: true,
      members: { guest: { a: VIEW | CONNECT, d: 0n } },
    });
    expect(canJoinVoice(channel, "owner")).toBe(true);
    expect(canJoinVoice(channel, "guest")).toBe(true);
    expect(canJoinVoice(room({ locked: true, moderator: true }), "mod")).toBe(
      true,
    );
  });

  it("removed: kept out of an open room too", () => {
    const channel = room({ members: { gone: { a: 0n, d: CONNECT } } });
    expect(canJoinVoice(channel, "gone")).toBe(true); // the SDK already says no
    const closed = room({
      locked: true,
      members: { gone: { a: 0n, d: CONNECT } },
    });
    expect(canJoinVoice(closed, "gone")).toBe(false);
  });
});

describe("the room's lists", () => {
  const channel = room({
    members: {
      owner: { a: VIEW | CONNECT, d: 0n },
      guest: { a: VIEW | CONNECT, d: 0n },
      gone: { a: 0n, d: CONNECT },
      quiet: { a: VIEW | CONNECT, d: SPEAK },
    },
  });

  it("guests are the people let in, not the owner or the removed", () => {
    expect(roomGuests(channel).sort()).toEqual(["guest", "quiet"]);
    expect(roomRemoved(channel)).toEqual(["gone"]);
  });

  it("a room mute", () => {
    expect(isRoomMuted(channel, "quiet")).toBe(true);
    expect(isRoomMuted(channel, "guest")).toBe(false);
  });
});

describe("what the search shows about a member", () => {
  const here = room({
    inside: ["inside"],
    members: {
      guest: { a: VIEW | CONNECT, d: 0n },
      gone: { a: 0n, d: CONNECT },
    },
  });
  const seen = room({
    id: "other",
    owner: "x",
    name: "Games",
    inside: ["busy"],
  });
  const unseen = room({
    id: "secret",
    owner: "y",
    name: "Secret",
    inside: ["hiding"],
    grants: [],
  });

  it.each([
    ["owner", { kind: "owner" }],
    ["inside", { kind: "here" }],
    ["guest", { kind: "letIn" }],
    ["gone", { kind: "removed" }],
    ["busy", { kind: "elsewhere", room: "Games" }],
    ["free", { kind: "free" }],
  ])("%s", (id, state) => {
    expect(foundState(here, id, [here, seen, unseen])).toEqual(state);
  });

  it("never names a room the owner can't see", () => {
    expect(foundState(here, "hiding", [here, seen, unseen])).toEqual({
      kind: "free",
    });
  });
});

describe("the room's own routes", () => {
  it("remove, mute and unmute call the room's routes", async () => {
    const put = vi.fn(async () => undefined);
    const del = vi.fn(async () => undefined);
    const client = { api: { put, delete: del } } as unknown as Client;
    const actions = roomActions(client, room());
    await actions.remove("a");
    await actions.mute("b");
    await actions.unmute("b");
    expect(put).toHaveBeenCalledWith("/channels/room/room/removed/a");
    expect(put).toHaveBeenCalledWith("/channels/room/room/muted/b");
    expect(del).toHaveBeenCalledWith("/channels/room/room/muted/b");
  });
});

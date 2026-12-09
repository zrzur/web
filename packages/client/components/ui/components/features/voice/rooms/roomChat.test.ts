import type { Channel } from "@zrzur/sdk/solid";
import { describe, expect, it } from "vitest";

import {
  chatChoices,
  hasChatSetting,
  isChatCandidate,
  linkedChatId,
  roomChat,
} from "./roomChat";

type Fixture = {
  id: string;
  type?: string;
  serverId?: string;
  voice?: Record<string, unknown>;
  thread?: boolean;
  forum?: boolean;
  /** the reader can see it */
  visible?: boolean;
  temporaryForId?: string;
};

function channel(f: Fixture): Channel {
  return {
    id: f.id,
    type: f.type ?? "TextChannel",
    serverId: "serverId" in f ? f.serverId : "server",
    voice: f.voice,
    isVoice: !!f.voice,
    isThread: !!f.thread,
    isForum: !!f.forum,
    temporaryForId: f.temporaryForId,
    havePermission: (permission: string) =>
      permission === "ViewChannel" && f.visible !== false,
  } as unknown as Channel;
}

const room = (
  voice: Record<string, unknown> = {},
  more: Partial<Fixture> = {},
) => channel({ id: "room", voice, ...more });

describe("linkedChatId", () => {
  it("reads the linked channel", () => {
    expect(linkedChatId(room({ chat: "general" }))).toBe("general");
  });

  it("treats missing, empty and null as the room's own messages", () => {
    expect(linkedChatId(room())).toBeUndefined();
    expect(linkedChatId(room({ chat: "" }))).toBeUndefined();
    expect(linkedChatId(room({ chat: null }))).toBeUndefined();
    expect(linkedChatId(channel({ id: "text" }))).toBeUndefined();
  });
});

describe("isChatCandidate", () => {
  const voiceRoom = room();

  it("takes a text channel of the same server", () => {
    expect(isChatCandidate(voiceRoom, channel({ id: "general" }))).toBe(true);
  });

  it("refuses voice rooms, threads, forums and the room itself", () => {
    expect(isChatCandidate(voiceRoom, room({}, { id: "other" }))).toBe(false);
    expect(isChatCandidate(voiceRoom, channel({ id: "t", thread: true }))).toBe(
      false,
    );
    expect(isChatCandidate(voiceRoom, channel({ id: "f", forum: true }))).toBe(
      false,
    );
    expect(isChatCandidate(voiceRoom, voiceRoom)).toBe(false);
  });

  it("refuses other servers and other kinds of channel", () => {
    expect(
      isChatCandidate(voiceRoom, channel({ id: "x", serverId: "elsewhere" })),
    ).toBe(false);
    expect(
      isChatCandidate(
        voiceRoom,
        channel({ id: "dm", type: "DirectMessage", serverId: undefined }),
      ),
    ).toBe(false);
  });
});

describe("chatChoices", () => {
  it("lists the visible text channels in order", () => {
    const voiceRoom = room();
    const list = [
      channel({ id: "general" }),
      room({}, { id: "lounge" }),
      channel({ id: "staff", visible: false }),
      channel({ id: "thread", thread: true }),
      channel({ id: "forum", forum: true }),
      voiceRoom,
      channel({ id: "game-ids" }),
    ];
    expect(chatChoices(voiceRoom, list).map((c) => c.id)).toEqual([
      "general",
      "game-ids",
    ]);
  });
});

describe("roomChat", () => {
  const general = channel({ id: "general" });
  const staff = channel({ id: "staff", visible: false });
  const lookup = (id: string) =>
    [general, staff, room({}, { id: "lounge" })].find((c) => c.id === id);

  it("shows the room's own messages by default", () => {
    const voiceRoom = room();
    expect(roomChat(voiceRoom, lookup)).toEqual({
      channel: voiceRoom,
      linked: false,
      fallback: false,
    });
  });

  it("shows the linked channel", () => {
    expect(roomChat(room({ chat: "general" }), lookup)).toEqual({
      channel: general,
      linked: true,
      fallback: false,
    });
  });

  it("falls back when the linked channel is unknown, hidden or not a chat", () => {
    for (const chat of ["gone", "staff", "lounge"]) {
      const voiceRoom = room({ chat });
      expect(roomChat(voiceRoom, lookup)).toEqual({
        channel: voiceRoom,
        linked: false,
        fallback: true,
      });
    }
  });
});

describe("hasChatSetting", () => {
  it("is offered on voice rooms and room makers, not temporary rooms", () => {
    expect(hasChatSetting(room())).toBe(true);
    expect(hasChatSetting(room({ maker: true }))).toBe(true);
    expect(hasChatSetting(room({}, { temporaryForId: "member" }))).toBe(false);
    expect(hasChatSetting(channel({ id: "general" }))).toBe(false);
  });
});

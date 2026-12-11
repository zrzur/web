import type { Client, Server } from "@zrzur/sdk/solid";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchStickers = vi.fn();
vi.mock("@zrzur/sdk/solid/stickers", async (original) => ({
  ...(await original<object>()),
  fetchStickers: (...args: unknown[]) => fetchStickers(...args),
}));

import {
  type Sticker,
  followStickerEvents,
  matchStickers,
  stickersOf,
} from "./stickerStore";

/** A client with only the event methods the store uses */
function fakeClient() {
  const handlers = new Map<string, ((...args: unknown[]) => void)[]>();
  return {
    on(name: string, fn: (...args: unknown[]) => void) {
      handlers.set(name, [...(handlers.get(name) ?? []), fn]);
    },
    emit(name: string, ...args: unknown[]) {
      for (const fn of handlers.get(name) ?? []) fn(...args);
    },
  } as unknown as Client & { emit(name: string, ...args: unknown[]): void };
}

const sticker = (id: string, name: string, extra: Partial<Sticker> = {}) =>
  ({
    _id: id,
    server: "srv",
    creator_id: "u",
    name,
    ...extra,
  }) as Sticker;

beforeEach(() => fetchStickers.mockReset());

describe("sticker store", () => {
  it("loads once and follows the gateway", async () => {
    const client = fakeClient();
    const server = { id: "srv" } as Server;
    fetchStickers.mockResolvedValue({
      stickers: [sticker("a", "wave")],
      limit: 5,
    });
    const entry = stickersOf(client, server);
    await entry.load();
    await entry.load();
    expect(fetchStickers).toHaveBeenCalledTimes(1);
    expect(entry.limit()).toBe(5);

    client.emit("stickerEvent", {
      type: "StickerCreate",
      ...sticker("b", "cat"),
    });
    client.emit("stickerEvent", {
      type: "StickerUpdate",
      ...sticker("a", "wave hello"),
    });
    expect([...entry.stickers.values()].map((s) => s.name)).toEqual([
      "wave hello",
      "cat",
    ]);
    // the event's own "type" is not kept on the sticker
    expect("type" in entry.stickers.get("b")!).toBe(false);

    client.emit("stickerEvent", {
      type: "StickerDelete",
      id: "a",
      server: "srv",
    });
    expect([...entry.stickers.keys()]).toEqual(["b"]);
  });

  it("keeps no list for a server nobody opened", () => {
    const client = fakeClient();
    followStickerEvents(client);
    client.emit("stickerEvent", {
      type: "StickerCreate",
      ...sticker("c", "late", { server: "other" }),
    });
    fetchStickers.mockResolvedValue({ stickers: [], limit: 5 });
    expect(stickersOf(client, { id: "other" } as Server).stickers.size).toBe(0);
  });

  it("may try again after a failed load", async () => {
    const client = fakeClient();
    const server = { id: "flaky" } as Server;
    fetchStickers.mockRejectedValueOnce(new Error("offline"));
    await expect(stickersOf(client, server).load()).rejects.toThrow();
    fetchStickers.mockResolvedValue({
      stickers: [sticker("d", "ok")],
      limit: 15,
    });
    await stickersOf(client, server).load();
    expect(stickersOf(client, server).limit()).toBe(15);
  });

  it("shows nothing of the last account after signing in as another", async () => {
    const first = fakeClient();
    const server = { id: "shared" } as Server;
    fetchStickers.mockResolvedValue({
      stickers: [sticker("e", "x")],
      limit: 5,
    });
    await stickersOf(first, server).load();
    const second = fakeClient();
    fetchStickers.mockResolvedValue({ stickers: [], limit: 5 });
    const entry = stickersOf(second, server);
    expect(entry.stickers.size).toBe(0);
  });
});

describe("matching stickers", () => {
  const list = [
    sticker("1", "Café time", { emoji: "☕" }),
    sticker("2", "Wave", { description: "a hand waving hello" }),
    sticker("3", "قطة"),
  ];
  it("finds by name without case or accents", () => {
    expect(matchStickers(list, "cafe").map((s) => s._id)).toEqual(["1"]);
    expect(matchStickers(list, "WAVE").map((s) => s._id)).toEqual(["2"]);
  });
  it("finds by emoji, description and Arabic names", () => {
    expect(matchStickers(list, "☕").map((s) => s._id)).toEqual(["1"]);
    expect(matchStickers(list, "hello").map((s) => s._id)).toEqual(["2"]);
    expect(matchStickers(list, "قط").map((s) => s._id)).toEqual(["3"]);
  });
  it("an empty search shows them all", () => {
    expect(matchStickers(list, "  ")).toHaveLength(3);
  });
});

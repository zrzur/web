/**
 * Server stickers, fetched when a screen first needs them (the picker, the
 * settings page) and kept current from the gateway's `stickerEvent`. Not in
 * the app's first download: only those screens import this file.
 */
import { createRoot, createSignal } from "solid-js";

import { ReactiveMap } from "@solid-primitives/map";
import type { Client, Server } from "@zrzur/sdk/solid";
import {
  type Sticker,
  type UserSticker,
  fetchOwnStickers,
  fetchStickers,
} from "@zrzur/sdk/solid/stickers";

export {
  type Sticker,
  type UserSticker,
  createOwnSticker,
  createSticker,
  deleteOwnSticker,
  deleteSticker,
  editSticker,
  saveStickerFromMessage,
  stickerUrl,
} from "@zrzur/sdk/solid/stickers";

/** What a server's sticker and one of your own have alike */
export type StickerLike = Pick<
  Sticker,
  "_id" | "name" | "description" | "emoji" | "animated"
>;

/** One server's stickers, or your own */
export type StickerEntry<T extends StickerLike = Sticker> = {
  stickers: ReactiveMap<string, T>;
  /** Most stickers the server may have (0 until loaded) */
  limit: () => number;
  /** The first fetch (later calls share it) */
  load: () => Promise<void>;
};

const servers = new Map<string, StickerEntry & { loading?: Promise<void> }>();
const listening = new WeakSet<Client>();
let currentClient: Client | undefined;

/** A server's stickers, fetched once */
export function stickersOf(client: Client, server: Server): StickerEntry {
  followStickerEvents(client);
  let entry = servers.get(server.id);
  if (!entry) {
    const stickers = new ReactiveMap<string, Sticker>();
    const [limit, setLimit] = createRoot(() => {
      const [get, set] = createSignal(0);
      return [get, set] as const;
    });
    const created: StickerEntry & { loading?: Promise<void> } = {
      stickers,
      limit,
      load: () =>
        (created.loading ??= fetchStickers(client, server).then(
          (list) => {
            stickers.clear();
            for (const sticker of list.stickers)
              stickers.set(sticker._id, sticker);
            setLimit(list.limit);
          },
          (error) => {
            // a failed load may be tried again
            created.loading = undefined;
            throw error;
          },
        )),
    };
    entry = created;
    servers.set(server.id, entry);
  }
  return entry;
}

let own:
  | (StickerEntry<UserSticker> & { loading?: Promise<void>; client: Client })
  | undefined;

/**
 * Your own stickers (owner, 2026-12-12), fetched once. There is no gateway
 * event for them: the screens that change them change this list too.
 */
export function ownStickers(client: Client): StickerEntry<UserSticker> {
  followStickerEvents(client);
  if (!own || own.client !== client) {
    const stickers = new ReactiveMap<string, UserSticker>();
    const [limit, setLimit] = createRoot(() => {
      const [get, set] = createSignal(0);
      return [get, set] as const;
    });
    const created: NonNullable<typeof own> = {
      client,
      stickers,
      limit,
      load: () =>
        (created.loading ??= fetchOwnStickers(client).then(
          (list) => {
            stickers.clear();
            for (const sticker of list.stickers)
              stickers.set(sticker._id, sticker);
            setLimit(list.limit);
          },
          (error) => {
            created.loading = undefined;
            throw error;
          },
        )),
    };
    own = created;
  }
  return own;
}

/** Start following the client's sticker events (once per client) */
export function followStickerEvents(client: Client) {
  // another account's client: nothing of the last one may show
  if (currentClient !== client) {
    servers.clear();
    own = undefined;
    currentClient = client;
  }
  if (listening.has(client)) return;
  listening.add(client);
  client.on("logout", () => {
    servers.clear();
    own = undefined;
  });
  client.on("stickerEvent", (event) => {
    switch (event.type) {
      case "StickerCreate":
      case "StickerUpdate": {
        const { type: _type, ...sticker } = event;
        // only a list fetched already is kept current
        if (servers.get(sticker.server)?.loading)
          servers.get(sticker.server)!.stickers.set(sticker._id, sticker);
        break;
      }
      case "StickerDelete":
        servers.get(event.server)?.stickers.delete(event.id);
        break;
    }
  });
}

/**
 * Stickers whose name or related emoji matches what was typed (case and
 * accents ignored), in their order
 */
export function matchStickers<T extends StickerLike>(
  stickers: T[],
  query: string,
): T[] {
  const fold = (text: string) =>
    text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const wanted = fold(query.trim());
  if (!wanted) return stickers;
  return stickers.filter(
    (sticker) =>
      fold(sticker.name).includes(wanted) ||
      (!!sticker.emoji && sticker.emoji === query.trim()) ||
      (!!sticker.description && fold(sticker.description).includes(wanted)),
  );
}

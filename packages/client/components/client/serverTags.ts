import { createStore, reconcile } from "solid-js/store";

import type { Client } from "@zrzur/sdk/solid";

import { TEAM_BADGES } from "./teams";

/**
 * Server tags (proposal 0025, like Discord's Server Tags): a short label of
 * up to 4 characters, one badge and one colour, that a server turns on with
 * Wings and any member wears after their name.
 *
 * The SDK keeps only the user fields it knows, so `server_tag` is read on
 * the way in, as `teamTags.ts` did for the team tag: every user the client
 * takes in passes `users.getOrCreate` or `users.hydrateIfNotHas`, and
 * changes come as `UserUpdate` (set, or cleared with `ServerTag`).
 */

type Raw = Record<string, unknown>;

/** The copy of a tag a person wears (`User.server_tag`) */
export type WornServerTag = {
  server: string;
  tag: string;
  badge: string;
  colour: string;
};

/** A server's own tag (`Server.tag`) */
export type ServerTag = {
  tag: string;
  badge: string;
  /** `#rrggbb` */
  colour: string;
  changed_at?: string | number | null;
};

/** One tag you can wear (`GET /users/@me/server_tags`) */
export type WearableServerTag = WornServerTag & {
  server_name: string;
  server_icon?: ServerFile | null;
};

export type ServerFile = { _id: string; tag?: string } | string;

/** How people get into a server */
export type ServerAccessMode = "Open" | "Approval" | "Locked";

/** A server's public card (`GET /servers/:id/profile`) */
export type ServerProfile = {
  _id: string;
  name: string;
  icon?: ServerFile | null;
  banner?: ServerFile | null;
  description?: string | null;
  member_count?: number;
  /** Members online now (cached; missing for very large servers) */
  online_count?: number;
  /** Its custom link name (zrzur.cc/<link>) */
  link?: string;
  /** Its Discover keywords, while it is listed */
  tags?: string[];
  access?: ServerAccessMode | string;
  tag?: ServerTag | null;
  member: boolean;
};

// ---------------------------------------------------------------- badges

/** The base badges: the same ids as the team badges (`v0::TEAM_BADGES`) */
export const SERVER_TAG_BASE_BADGES = TEAM_BADGES;

/** The perk ids (`features.billing.perks`): only the tag itself */
export type PerkId = "server_tag";

/**
 * The badges beyond the base ones, in groups for the picker
 * (`v0::SERVER_TAG_MORE_BADGES`). Every badge is free once the tag is on:
 * only what costs Zrzur resources is paid, simple things are not.
 */
export const SERVER_TAG_GROUPS = [
  {
    id: "animals",
    badges: [
      "cat",
      "dog",
      "rabbit",
      "hamster",
      "fox",
      "panda",
      "owl",
      "parrot",
      "duck",
      "penguin",
      "frog",
      "turtle",
      "fish",
      "whale",
      "shark",
      "octopus",
      "beetle",
      "spider",
      "butterfly",
      "snail",
      "bee",
      "ant",
    ],
  },
  {
    id: "food",
    badges: [
      "rose",
      "tulip",
      "cactus",
      "mushroom",
      "clover",
      "tree",
      "apple",
      "cherry",
      "watermelon",
      "pizza",
      "burger",
      "donut",
      "cake",
      "icecream",
      "coffee",
    ],
  },
  {
    id: "things",
    badges: [
      "medal",
      "laurel",
      "ring",
      "coin",
      "key",
      "sparkles",
      "dice",
      "note",
      "headphones",
      "guitar",
      "book",
      "camera",
      "palette",
      "balloon",
      "bulb",
      "hourglass",
      "bell",
      "feather",
    ],
  },
  {
    id: "sky",
    badges: ["planet", "comet", "rainbow", "cloud", "umbrella"],
  },
] as const;

export type BadgeGroupId = (typeof SERVER_TAG_GROUPS)[number]["id"];
export type MoreBadgeName =
  (typeof SERVER_TAG_GROUPS)[number]["badges"][number];
export type ServerTagBadgeName =
  | (typeof SERVER_TAG_BASE_BADGES)[number]
  | MoreBadgeName;

/** Every badge, base first, then the groups in order */
export const SERVER_TAG_BADGES: readonly ServerTagBadgeName[] = [
  ...SERVER_TAG_BASE_BADGES,
  ...SERVER_TAG_GROUPS.flatMap((group) => group.badges),
];

/** A badge the client can draw, else the shield (as the server falls back) */
export const serverTagBadgeOf = (value?: string | null): ServerTagBadgeName =>
  (SERVER_TAG_BADGES as readonly string[]).includes(value ?? "")
    ? (value as ServerTagBadgeName)
    : "shield";

/** The badges allowed by these active perks (`server_tag_badges`): all of them */
export function serverTagBadges(_active?: readonly string[]): string[] {
  return [...SERVER_TAG_BADGES];
}

// ------------------------------------------------------------------ perks

/** One perk and its price (`features.billing.perks`) */
export type PerkPrice = { id: string; wings: number; badges?: string[] };

/** The prices when the server sends none (the code default, proposal 0025) */
// as the server's default: the tag is free for now (Maher, 2026-12-12)
export const DEFAULT_PERKS: PerkPrice[] = [{ id: "server_tag", wings: 0 }];

/** The perks this app knows; the old badge packs are left out */
const KNOWN_PERKS: readonly string[] = ["server_tag"];

/** A server's perks as `GET /servers/:id/perks` adds them */
export type ServerPerkState = {
  /** The perks turned on, in order */
  chosen: string[];
  /** The ones the Wings pay for now */
  active: string[];
  catalog: PerkPrice[];
  wings: { count: number; used: number; free: number };
};

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
const num = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** The perk part of `GET /servers/:id/perks`, whatever is missing */
export function readPerkState(answer: unknown): ServerPerkState {
  const raw = (answer && typeof answer === "object" ? answer : {}) as Raw;
  const catalog = Array.isArray(raw.catalog)
    ? (raw.catalog as Raw[])
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            KNOWN_PERKS.includes(item.id),
        )
        .map((item) => ({
          id: item.id as string,
          wings: num(item.wings),
          badges: strings(item.badges),
        }))
    : DEFAULT_PERKS;
  const wings = (
    raw.wings && typeof raw.wings === "object" ? raw.wings : {}
  ) as Raw;
  const supercharge = (
    raw.supercharge && typeof raw.supercharge === "object"
      ? raw.supercharge
      : {}
  ) as Raw;
  const count = num(wings.count, num(supercharge.count));
  const used = num(wings.used);
  const known = (ids: string[]) => ids.filter((id) => KNOWN_PERKS.includes(id));
  return {
    chosen: known(strings(raw.chosen)),
    active: known(strings(raw.active)),
    catalog: catalog.length ? catalog : DEFAULT_PERKS,
    wings: { count, used, free: num(wings.free, Math.max(0, count - used)) },
  };
}

/** The Wings a perk costs */
export const perkWings = (
  state: Pick<ServerPerkState, "catalog">,
  id: string,
) =>
  state.catalog.find((perk) => perk.id === id)?.wings ??
  DEFAULT_PERKS.find((perk) => perk.id === id)?.wings ??
  0;

/** Move a perk one place up (-1) or down (+1) in the chosen order */
export function movePerk(order: string[], id: string, by: -1 | 1): string[] {
  const at = order.indexOf(id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

// -------------------------------------------------------------- tag text

/** The longest tag */
export const SERVER_TAG_MAX = 4;

/** The symbols a tag may use beside letters and digits */
const SYMBOLS = "!?&+\\-_.#@$*^~=:";
/** ASCII and Arabic letters and digits, and the symbols (no spaces, no emoji) */
const TAG_CHAR = new RegExp(`^[A-Z0-9ء-ي٠-٩${SYMBOLS}]$`, "u");

/** As the server keeps it: trimmed, no spaces, capitals */
export const normaliseServerTag = (value: string) =>
  value.replace(/\s+/g, "").toUpperCase();

/** What is wrong with a tag text, or nothing */
export function serverTagProblem(
  value: string,
): "length" | "characters" | undefined {
  const chars = [...normaliseServerTag(value)];
  if (chars.length < 1 || chars.length > SERVER_TAG_MAX) return "length";
  if (!chars.every((char) => TAG_CHAR.test(char))) return "characters";
  return undefined;
}

/** `#rrggbb`, or nothing */
export const isTagColour = (value?: string | null): value is string =>
  !!value && /^#[0-9a-f]{6}$/i.test(value);

/**
 * The colours offered after the badge's own one (soft tones that keep the
 * pixel badges readable, as on Discord); any `#rrggbb` works
 */
export const SERVER_TAG_COLOURS = [
  "#ff6fae",
  "#ff9a3c",
  "#ffc531",
  "#57c28b",
  "#6aa7c4",
  "#8a6cff",
  "#b07cff",
  "#d68fc9",
  "#ef7a6e",
  "#c49a6c",
  "#a8ad7e",
  "#b89aa8",
  "#a9a9b3",
];

// ----------------------------------------------------------------- errors

const typeOf = (error: unknown) =>
  (error as { type?: string } | undefined)?.type;

/** `ServerTagCooldown { retry_after_secs }`: seconds until it may change */
export function tagCooldown(error: unknown): number | undefined {
  if (typeOf(error) !== "ServerTagCooldown") return undefined;
  return num((error as Raw).retry_after_secs);
}

/** `PerkRequired { perk }`: the perk that must be on first */
export function perkRequired(error: unknown): string | undefined {
  if (typeOf(error) !== "PerkRequired") return undefined;
  const perk = (error as Raw).perk;
  return typeof perk === "string" ? perk : "server_tag";
}

/** `NotEnoughWings { needed, free }` */
export function notEnoughWings(
  error: unknown,
): { needed: number; free: number } | undefined {
  if (typeOf(error) !== "NotEnoughWings") return undefined;
  return {
    needed: num((error as Raw).needed),
    free: num((error as Raw).free),
  };
}

/** `ServerTagInvalid { field, reason }` */
export function tagInvalid(
  error: unknown,
): { field?: string; reason?: string } | undefined {
  if (typeOf(error) !== "ServerTagInvalid") return undefined;
  const value = error as Raw;
  return {
    field: typeof value.field === "string" ? value.field : undefined,
    reason: typeof value.reason === "string" ? value.reason : undefined,
  };
}

/** Minutes, rounded up, of a cooldown in seconds */
export const cooldownMinutes = (seconds: number) =>
  Math.max(1, Math.ceil(seconds / 60));

// ------------------------------------------------------------------- api

const enc = encodeURIComponent;

/** A server file's address (icon, banner) */
export function serverFileUrl(
  mediaUrl: string | undefined,
  file: ServerFile | null | undefined,
  tag: "icons" | "banners",
) {
  const id = !file ? undefined : typeof file === "string" ? file : file._id;
  if (!id || !mediaUrl) return undefined;
  const kind = typeof file === "object" && file?.tag ? file.tag : tag;
  return `${mediaUrl}/${kind}/${enc(id)}`;
}

/** A server's tag as stored, or none */
export function serverTagOfServer(value: unknown): ServerTag | null {
  const raw = (value && typeof value === "object" ? value : {}) as Raw;
  const tag = raw.tag as Raw | null | undefined;
  if (!tag || typeof tag !== "object" || typeof tag.tag !== "string")
    return null;
  return {
    tag: tag.tag,
    badge: typeof tag.badge === "string" ? tag.badge : "shield",
    colour: typeof tag.colour === "string" ? tag.colour : "",
    changed_at: (tag.changed_at as string | number | null) ?? null,
  };
}

/** The routes of the feature (proposal 0025, API) */
export function serverTagApi(client: Client) {
  const call = <T>(
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ) => client.api.raw<T>(method, path, body);
  const server = (id: string) => `/servers/${enc(id)}`;

  return {
    /** The server as stored, with its tag and chosen perks */
    server: (id: string) => call<Raw>("get", server(id)),
    /** Set the tag (ManageServer, `server_tag` active) */
    setTag: (id: string, tag: { tag: string; badge: string; colour: string }) =>
      call<Raw>("patch", server(id), { tag }),
    /** Remove the tag */
    removeTag: (id: string) =>
      call<Raw>("patch", server(id), { remove: ["Tag"] }),
    /** The server's perks, prices and Wings */
    perks: (id: string) =>
      call<unknown>("get", `${server(id)}/perks`).then((answer) => ({
        answer,
        state: readPerkState(answer),
      })),
    /** Turn a perk on */
    perkOn: (id: string, perk: string) =>
      call<unknown>("put", `${server(id)}/perks/${enc(perk)}`),
    /** Turn a perk off */
    perkOff: (id: string, perk: string) =>
      call<unknown>("delete", `${server(id)}/perks/${enc(perk)}`),
    /** Put the chosen perks in a new order */
    reorder: (id: string, order: string[]) =>
      call<unknown>("put", `${server(id)}/perks`, { order }),
    /** The public card of a server */
    profile: (id: string) =>
      call<ServerProfile>("get", `${server(id)}/profile`),
    /** The tags you can wear */
    wearable: () =>
      call<WearableServerTag[]>("get", "/users/@me/server_tags").then((list) =>
        Array.isArray(list) ? list : [],
      ),
    /** Wear a server's tag, or (null) none */
    wear: (serverId: string | null) =>
      call<Raw>(
        "patch",
        "/users/@me",
        serverId ? { server_tag: serverId } : { remove: ["ServerTag"] },
      ),
  };
}

// --------------------------------------------------------- worn by people

/**
 * user id → the tag they wear (null: none; missing: not known yet)
 */
const [worn, setWorn] = createStore<Record<string, WornServerTag | null>>({});

const idOf = (value: unknown): string | undefined =>
  typeof value === "string"
    ? value
    : value &&
        typeof value === "object" &&
        typeof (value as Raw)._id === "string"
      ? ((value as Raw)._id as string)
      : undefined;

/** A worn tag from the wire, or null */
export function wornOf(value: unknown): WornServerTag | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Raw;
  if (typeof raw.server !== "string" || typeof raw.tag !== "string")
    return null;
  return {
    server: raw.server,
    tag: raw.tag,
    badge: typeof raw.badge === "string" ? raw.badge : "shield",
    colour: typeof raw.colour === "string" ? raw.colour : "",
  };
}

/** Take note of the tag a user wears, from any copy of the user */
export function noteServerTagUser(id: string, data: unknown) {
  if (!id || !data || typeof data !== "object") return;
  const raw = data as Raw;
  if ("server_tag" in raw) {
    setWorn(id, wornOf(raw.server_tag));
    return;
  }
  // a whole copy of the user without the field wears none, unless a newer
  // word (an update) already said otherwise
  if (typeof raw.username === "string" && worn[id] === undefined)
    setWorn(id, null);
}

/** The tag beside a user's name (reactive): null or undefined for none */
export const serverTagOf = (user: string): WornServerTag | null | undefined =>
  worn[user];

/** Say which tag a user wears now (after you chose it in settings) */
export function setServerTagOf(user: string, tag: WornServerTag | null) {
  setWorn(user, tag ? { ...tag } : null);
}

/** Take the tag off everyone wearing this server's (it changed, or went) */
export function forgetServerTag(server: string) {
  for (const [user, value] of Object.entries(worn))
    if (value?.server === server) setWorn(user, null);
}

/** One gateway event, keeping the worn tags current */
export function readServerTagEvent(event: unknown) {
  const e = (event ?? {}) as Raw;
  const data = (e.data && typeof e.data === "object" ? e.data : undefined) as
    | Raw
    | undefined;
  switch (e.type) {
    case "Ready": {
      for (const user of (e.users as Raw[] | undefined) ?? [])
        if (typeof user?._id === "string") noteServerTagUser(user._id, user);
      return;
    }
    case "UserUpdate": {
      const id = idOf(e.id);
      if (!id) return;
      if (data && "server_tag" in data) noteServerTagUser(id, data);
      if (Array.isArray(e.clear) && e.clear.includes("ServerTag"))
        setWorn(id, null);
      return;
    }
    case "ServerDelete": {
      const id = idOf(e.id);
      if (id) forgetServerTag(id);
      return;
    }
  }
}

const installed = new WeakSet<object>();

/**
 * Read `server_tag` from every user the client takes in, and from the
 * gateway's updates. Once per client, as it is made.
 */
export function installServerTagCapture(client: Client) {
  if (installed.has(client)) return;
  installed.add(client);

  // a stand-in client (tests, an early start) may lack either part
  const users = client.users as typeof client.users | undefined;
  if (typeof users?.getOrCreate === "function") {
    const getOrCreate = users.getOrCreate.bind(users);
    users.getOrCreate = ((id, data, source) => {
      noteServerTagUser(id, data);
      return getOrCreate(id, data, source);
    }) as typeof users.getOrCreate;
  }
  if (typeof users?.hydrateIfNotHas === "function") {
    const hydrateIfNotHas = users.hydrateIfNotHas.bind(users);
    users.hydrateIfNotHas = ((id, data, stamp) => {
      noteServerTagUser(id, data);
      return hydrateIfNotHas(id, data, stamp);
    }) as typeof users.hydrateIfNotHas;
  }

  client.events?.on?.("event", (event: unknown) => readServerTagEvent(event));
}

/** Tests: start from nothing */
export function resetServerTags() {
  setWorn(reconcile({}));
}

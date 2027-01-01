/**
 * What the page of an activity may be told, in the shapes of Discord's
 * Embedded App SDK, and what it may say about itself. Plain functions: no
 * window, no server. The same rules as in the desktop app.
 */
import { Permission } from "@zrzur/sdk";

export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

/** Somebody in the activity: by number, never by account */
export type Person = { id: string; name: string };

export type VoiceFacts = { muted: boolean; deaf: boolean };

/** What the app knows of the people and the place */
export type Facts = {
  nick: string | null;
  colour: string | null;
  account: {
    username: string;
    name: string | null;
    avatar: string | null;
  } | null;
  /** the person's rights in the room, in Discord's bits */
  rights: bigint;
  serverName: string;
  topic: string | null;
  voice: ReadonlyMap<string, VoiceFacts>;
  /** numbers of those who have a picture */
  faces: ReadonlySet<string>;
};

export const noFacts = (): Facts => ({
  nick: null,
  colour: null,
  account: null,
  rights: 0n,
  serverName: "",
  topic: null,
  voice: new Map(),
  faces: new Set(),
});

export function userOf(p: Person, faces: ReadonlySet<string>) {
  const user: Record<string, Json> = {
    id: p.id,
    username: p.name,
    global_name: p.name,
    discriminator: "0",
    avatar: null,
    avatar_decoration_data: null,
    flags: 0,
    public_flags: 0,
    bot: false,
  };
  // a path in the activity's own address, never the file server's
  if (faces.has(p.id)) user.avatar_url = `/.zrzur/avatar/${p.id}`;
  return user;
}

export function voiceStateOf(user: Json, name: string, v: VoiceFacts): Json {
  return {
    mute: false,
    nick: name,
    user,
    volume: 100,
    pan: { left: 1, right: 1 },
    voice_state: {
      mute: false,
      deaf: false,
      self_mute: v.muted,
      self_deaf: v.deaf,
      suppress: false,
    },
  };
}

export function memberOf(user: string, server: string, nick: string | null) {
  return {
    user_id: user,
    guild_id: server || null,
    nick,
    avatar: null,
    avatar_decoration_data: null,
    banner: null,
    roles: [],
    joined_at: null,
    premium_since: null,
    communication_disabled_until: null,
    pending: false,
    flags: 0,
  } as Record<string, Json>;
}

/** Our rights that mean the same at Discord, with its bit */
export const SAME_RIGHTS: readonly (readonly [string, number])[] = [
  ["InviteOthers", 0],
  ["KickMembers", 1],
  ["BanMembers", 2],
  ["Administrator", 3],
  ["ManageChannel", 4],
  ["ManageServer", 5],
  ["React", 6],
  ["ViewAuditLogs", 7],
  ["Video", 9],
  ["ViewChannel", 10],
  ["SendMessage", 11],
  ["ManageMessages", 13],
  ["SendEmbeds", 14],
  ["UploadFiles", 15],
  ["ReadMessageHistory", 16],
  ["MentionEveryone", 17],
  ["UseExternalEmojis", 18],
  ["Connect", 20],
  ["Speak", 21],
  ["MuteMembers", 22],
  ["DeafenMembers", 23],
  ["MoveMembers", 24],
  ["ChangeNickname", 26],
  ["ManageNicknames", 27],
  ["ManageRole", 28],
  ["ManageWebhooks", 29],
  ["ManageCustomisation", 30],
  ["ManageEvents", 33],
  ["CreateThreads", 35],
  ["SendMessageInThreads", 38],
  ["TimeoutMembers", 40],
  ["UseSoundboard", 42],
  ["CreatePolls", 49],
];

export function rightsOf(ours: bigint): bigint {
  const bits = Permission as unknown as Record<string, bigint | number>;
  return SAME_RIGHTS.reduce((all, [name, bit]) => {
    const has = bits[name] !== undefined && (ours & BigInt(bits[name])) !== 0n;
    return has ? all | (1n << BigInt(bit)) : all;
  }, 0n);
}

/**
 * Control characters and line separators become spaces; format characters
 * (turned text, zero-width spaces, tags) go, the joiners of some scripts stay
 */
export function cleanText(text: string) {
  return text
    .replace(/[\p{Cc}\u2028\u2029]/gu, " ")
    .replace(/(?![\u200c\u200d])\p{Cf}/gu, "")
    .trim();
}

/** `site.example/x`: what a chat may make a link of; "3.5" is none */
function isAddress(word: string) {
  const host = word
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .split(/[/?#:]/)[0];
  const dot = host.lastIndexOf(".");
  if (dot < 1 || host[dot - 1] === ".") return false;
  return /^\p{L}{2,}$/u.test(host.slice(dot + 1));
}

/**
 * Text of a page that others will see: one plain line, without addresses,
 * mentions or marks of a link. Whole words go, nothing is rewritten.
 */
export function plain(text: string, max: number): string | null {
  const bad = (word: string) => {
    const low = word.toLowerCase();
    return (
      low.includes("://") ||
      low.includes("www.") ||
      low.includes("](") ||
      /[@<>]/.test(word) ||
      isAddress(low)
    );
  };
  const kept = text
    .split(/\p{White_Space}+/u)
    .filter((word) => word && !bad(cleanText(word)));
  const line = [...cleanText(kept.join(" "))].slice(0, max).join("").trim();
  return line || null;
}

/** What a page says the person does in it, as a profile may show it */
export type Playing = {
  details: string | null;
  state: string | null;
  /** milliseconds since 1970 */
  start: number | null;
  end: number | null;
  /** how many, of how many */
  party: [number, number] | null;
};

const LINE = 128;
const WEEK = 7 * 24 * 3600 * 1000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * `SET_ACTIVITY`'s `activity`. Pictures, buttons, addresses, secrets and
 * everything else are left out.
 * @returns undefined when it is not one
 */
export function playingOf(
  activity: unknown,
  now: number,
): Playing | null | undefined {
  if (activity === null || activity === undefined) return null;
  if (!isObject(activity)) return undefined;
  for (const key of ["details", "state"]) {
    const v = activity[key];
    if (v !== undefined && v !== null && typeof v !== "string")
      return undefined;
  }
  const line = (key: string) =>
    typeof activity[key] === "string"
      ? plain(activity[key] as string, LINE)
      : null;
  const time = (key: string) => {
    const times = activity.timestamps;
    const t = isObject(times) ? times[key] : undefined;
    if (typeof t !== "number" || !Number.isFinite(t)) return null;
    const whole = Math.trunc(t);
    // seconds are taken as well
    const ms = whole < 100_000_000_000 ? whole * 1000 : whole;
    return ms > 0 ? ms : null;
  };
  const begun = time("start");
  const start = begun !== null && begun <= now ? begun : null;
  const until = time("end");
  const end =
    until !== null && until > (start ?? now) && until <= now + WEEK
      ? until
      : null;
  const size = isObject(activity.party) ? activity.party.size : undefined;
  const count = (n: unknown): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 9999;
  const party: [number, number] | null =
    Array.isArray(size) &&
    size.length === 2 &&
    count(size[0]) &&
    count(size[1]) &&
    size[0] <= size[1]
      ? [size[0], size[1]]
      : null;
  return { details: line("details"), state: line("state"), start, end, party };
}

/** The answer to the page: what of it was taken */
export function playingAnswer(p: Playing, app: string, name: string): Json {
  const v: Record<string, Json> = { name, type: 0, application_id: app };
  if (p.details) v.details = p.details;
  if (p.state) v.state = p.state;
  const times: Record<string, Json> = {};
  if (p.start !== null) times.start = p.start;
  if (p.end !== null) times.end = p.end;
  if (Object.keys(times).length) v.timestamps = times;
  if (p.party) v.party = { size: p.party };
  return v;
}

/**
 * What a shared link says to the page that opens by it. Anybody can write
 * such a link: the page is told, nothing here goes by it.
 */
export type Came = { custom?: string; referrer?: string };

export const isCustom = (c: string) => /^[A-Za-z0-9._~-]{1,64}$/.test(c);
export const isSealed = (n: string) => /^[A-Za-z0-9._-]{1,256}$/.test(n);
/** An id of ours: 26 of digits and capitals without I L O U */
export const isId = (id: string) => /^[0-9A-HJKMNP-TV-Z]{26}$/.test(id);

/** The rest of a link behind the bot: in this order, each once, or nothing */
export function readCame(rest: string): Came | undefined {
  const parts = rest.split("&").slice(1);
  const out: Came = {};
  if (parts[0]?.startsWith("custom=")) {
    const custom = parts.shift()!.slice("custom=".length);
    if (!isCustom(custom)) return undefined;
    out.custom = custom;
  }
  if (parts[0]?.startsWith("referrer=")) {
    const referrer = parts.shift()!.slice("referrer=".length);
    if (!isSealed(referrer)) return undefined;
    out.referrer = referrer;
  }
  return parts.length ? undefined : out;
}

export function writeCame(came: Came) {
  return (
    (came.custom && isCustom(came.custom) ? `&custom=${came.custom}` : "") +
    (came.referrer && isSealed(came.referrer)
      ? `&referrer=${came.referrer}`
      : "")
  );
}

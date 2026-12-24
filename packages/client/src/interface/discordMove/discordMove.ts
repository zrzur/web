import type { API, Client } from "@zrzur/sdk/solid";

import { apiError } from "../../../components/modal/lib/serverImport";

import type {
  DataDiscordMoveBuild,
  DataDiscordRolesEdit,
  DiscordAnnounceChannel,
  DiscordCarriedServer,
  DiscordGuildChoice,
  DiscordMove,
  DiscordMoveCreated,
  DiscordMoveLink,
  DiscordMovePreview,
  DiscordMoveState,
  DiscordRolesSettings,
} from "./types";

/**
 * "Move your server from Discord" (proposal 0047): the owner signs in with
 * Discord, picks a server they own or run, adds a read-only Zrzur bot to it,
 * checks a preview and Zrzur builds the server here. Nothing about people is
 * ever moved. The pure parts of the flow live here, so they can be tested
 * without a browser; the screens are in `DiscordMovePage.tsx`.
 */
export type {
  DiscordAnnounceChannel,
  DiscordCarriedServer,
  DiscordGuildChoice,
  DiscordMove,
  DiscordMoveLink,
  DiscordMovePreview,
  DiscordMoveState,
  DiscordRolesSettings,
};
export type DiscordMoveBuild = DataDiscordMoveBuild;
type Structure = API.DataServerStructure;

/** Where Discord sends the owner back to, in this app */
export const RETURN_PATH = "/discord-move/return";
export const BOT_RETURN_PATH = "/discord-move/bot-return";
export const MOVE_PATH = "/discord-move";

export { moveAvailability } from "./availability";

const base = "/servers/import/discord";
const moveUrl = (id: string) => `${base}/moves/${encodeURIComponent(id)}`;

/** The calls of the move, as the API contract (v1.3) names them */
export const discordMoveApi = {
  linkStart: (client: Client, origin: string) =>
    client.api.raw<{ url: string }>("post", `${base}/link/start`, { origin }),
  linkFinish: (client: Client, code: string, state: string) =>
    client.api.raw<DiscordMoveLink>("post", `${base}/link/finish`, {
      code,
      state,
    }),
  list: (client: Client) =>
    client.api.raw<DiscordMove[]>("get", `${base}/moves`),
  create: (
    client: Client,
    data: { guild_id: string; origin: string; manage_server: boolean },
  ) => client.api.raw<DiscordMoveCreated>("post", `${base}/moves`, data),
  fetch: (client: Client, id: string) =>
    client.api.raw<DiscordMove>("get", moveUrl(id)),
  bot: (
    client: Client,
    id: string,
    data: { code: string; state: string; guild_id: string },
  ) => client.api.raw<DiscordMove>("post", `${moveUrl(id)}/bot`, data),
  build: (client: Client, id: string, data: DiscordMoveBuild) =>
    client.api.raw<DiscordMove>("post", `${moveUrl(id)}/build`, data),
  channels: (client: Client, id: string) =>
    client.api.raw<DiscordAnnounceChannel[]>("get", `${moveUrl(id)}/channels`),
  announce: (
    client: Client,
    id: string,
    data: { channel_id: string; text: string },
  ) => client.api.raw<DiscordMove>("post", `${moveUrl(id)}/announce`, data),
  finish: (client: Client, id: string) =>
    client.api.raw<DiscordMove>("post", `${moveUrl(id)}/finish`),
  cancel: (client: Client, id: string) =>
    client.api.raw<DiscordMove>("post", `${moveUrl(id)}/cancel`),
  resume: (client: Client, id: string) =>
    client.api.raw<DiscordMove>("post", `${moveUrl(id)}/resume`),
  roles: (client: Client, server: string) =>
    client.api.raw<DiscordRolesSettings>(
      "get",
      `/servers/${encodeURIComponent(server)}/discord_roles`,
    ),
  editRoles: (
    client: Client,
    server: string,
    /** `carry_days`: carry-over ends that many days from now (0–90) */
    change: DataDiscordRolesEdit,
  ) =>
    client.api.raw<DiscordRolesSettings>(
      "patch",
      `/servers/${encodeURIComponent(server)}/discord_roles`,
      change,
    ),
  /** For a member: the moved servers they are in and the roles they bring */
  carried: (client: Client) =>
    client.api.raw<DiscordCarriedServer[]>("get", "/users/@me/discord_roles"),
};

/** The move in a gateway event, when it is one (sent to its owner only) */
export function moveOfEvent(event: unknown): DiscordMove | undefined {
  const found = event as { type?: string; move?: DiscordMove } | undefined;
  return found?.type === "DiscordMoveUpdate" ? found.move : undefined;
}

/**
 * What Discord put in a return address: the code and state, the server the
 * bot was added to, or that the person said no. Nothing else is read.
 */
export function returnFields(search: string) {
  const query = new URLSearchParams(search);
  return {
    code: query.get("code") ?? "",
    state: query.get("state") ?? "",
    guildId: query.get("guild_id") ?? "",
    denied: query.has("error"),
  };
}

/** A move that can still go on (not finished, failed for good or cancelled) */
export const isOpen = (move: Pick<DiscordMove, "state">) =>
  !["done", "failed", "cancelled"].includes(move.state);

/** The step of the flow a move is on, as the page shows it */
export type MoveStep =
  | "bot"
  | "reading"
  | "preview"
  | "building"
  | "announce"
  | "done"
  | "failed"
  | "cancelled";

export function stepOf(move: Pick<DiscordMove, "state">): MoveStep {
  switch (move.state) {
    case "awaiting_bot":
      return "bot";
    case "queued":
    case "reading":
      return "reading";
    case "preview_ready":
      return "preview";
    case "building":
      return "building";
    case "announcing":
      return "announce";
    case "done":
      return "done";
    case "cancelled":
      return "cancelled";
    default:
      return "failed";
  }
}

/**
 * The newest move to carry on with: an open one first (one at most), else
 * none. Finished moves are history, not a place to land.
 */
export function moveToResume<T extends Pick<DiscordMove, "state" | "error">>(
  moves: readonly T[],
): T | undefined {
  // a stop that can go on is shown again, so it can be resumed or cancelled
  return moves.find(
    (move) =>
      isOpen(move) || (move.state === "failed" && !!move.error?.resumable),
  );
}

/**
 * An update for the move on screen. Events leave the preview out once it
 * was sent, so the one already held stays.
 */
export function mergeMove(
  current: DiscordMove | undefined,
  incoming: DiscordMove,
): DiscordMove {
  if (!current || current._id !== incoming._id) return incoming;
  return {
    ...incoming,
    preview: incoming.preview ?? current.preview,
    result: incoming.result ?? current.result,
  };
}

/** The steps the move goes through, in order, as the backend names them */
export const READ_PHASES = [
  "guild",
  "channels",
  "onboarding",
  "welcome",
  "automod",
  "events",
] as const;
export const BUILD_PHASES = [
  "structure",
  "look",
  "emoji",
  "stickers",
  "rules",
  "events_build",
  "automod_build",
  "carry_over",
] as const;
export type BuildPhase = (typeof BUILD_PHASES)[number];

/**
 * How far the current stage is, 0 to 1: the finished phases, plus the part
 * of the current one its counts show. An unknown phase counts as the start.
 */
export function overallProgress(
  move: Pick<DiscordMove, "state" | "phase" | "progress">,
) {
  if (move.state === "announcing" || move.state === "done") return 1;
  const phases: readonly string[] =
    move.state === "building" ? BUILD_PHASES : READ_PHASES;
  const index = phases.indexOf(move.phase ?? "");
  if (index < 0) return 0;
  const { done, total } = move.progress ?? { done: 0, total: 0 };
  const part = total > 0 ? Math.min(1, done / total) : 0;
  return Math.min(1, (index + part) / phases.length);
}

/** Each build phase: finished, running now, or still to come */
export function phaseStates(
  move: Pick<DiscordMove, "state" | "phase">,
): { phase: BuildPhase; state: "done" | "now" | "next" }[] {
  const finished = move.state === "announcing" || move.state === "done";
  const index = BUILD_PHASES.indexOf((move.phase ?? "") as BuildPhase);
  return BUILD_PHASES.map((phase, at) => ({
    phase,
    state:
      finished || (index >= 0 && at < index)
        ? "done"
        : at === index
          ? "now"
          : "next",
  }));
}

/** What the owner chose on the preview */
export type MoveChoices = {
  name: string;
  /** groups switched off */
  look: boolean;
  emoji: boolean;
  stickers: boolean;
  welcome: boolean;
  safety: boolean;
  events: boolean;
  /** layout keys (`c…`, `r…`) and Discord ids left out */
  skip: Set<string>;
  /** members who link Discord get their roles back */
  carryOver: boolean;
  /** role keys never carried */
  noCarry: Set<string>;
  /** (v1.3) moderation roles switched on: they start off */
  carry: Set<string>;
};

/** Everything on, as the preview opens */
export function defaultChoices(
  preview: DiscordMovePreview,
  options: { manageServer: boolean; carryOver: boolean },
): MoveChoices {
  return {
    name: Array.from(preview.name).slice(0, 32).join(""),
    look: true,
    emoji: true,
    stickers: true,
    welcome: true,
    safety: options.manageServer && preview.groups.safety.read,
    events: true,
    skip: new Set(),
    carryOver: options.carryOver,
    noCarry: new Set(),
    carry: new Set(),
  };
}

/**
 * The layout without what the owner left out: unticked channels go, a
 * category left with none goes too, unticked roles go along with the rights
 * channels gave them.
 */
export function trimStructure(
  structure: Structure,
  skip: ReadonlySet<string>,
): Structure {
  const keepRights = <T extends { role_permissions?: Record<string, unknown> }>(
    holder: T,
  ): T =>
    holder.role_permissions
      ? {
          ...holder,
          role_permissions: Object.fromEntries(
            Object.entries(holder.role_permissions).filter(
              ([key]) => !skip.has(key),
            ),
          ) as T["role_permissions"],
        }
      : holder;
  const channels = (list: Structure["channels"]) =>
    (list ?? []).filter((channel) => !skip.has(channel.key)).map(keepRights);
  return {
    ...structure,
    channels: channels(structure.channels),
    categories: (structure.categories ?? [])
      .map((category) =>
        keepRights({ ...category, channels: channels(category.channels) }),
      )
      .filter(
        (category, at) =>
          category.channels?.length ||
          !(structure.categories?.[at].channels ?? []).length,
      ),
    roles: (structure.roles ?? []).filter((role) => !skip.has(role.key)),
    system_channel:
      structure.system_channel && skip.has(structure.system_channel)
        ? null
        : structure.system_channel,
  };
}

/** The build request for the owner's choices */
export function buildRequest(
  preview: DiscordMovePreview,
  choices: MoveChoices,
): DiscordMoveBuild {
  const structure = trimStructure(preview.structure, choices.skip);
  const roles = new Set((structure.roles ?? []).map((role) => role.key));
  const held = new Set(
    (preview.groups.roles.items ?? [])
      .filter((item) => item.held_back)
      .map((item) => item.id),
  );
  const moderation = new Set(
    (preview.groups.roles.items ?? [])
      .filter((item) => item.moderation)
      .map((item) => item.id),
  );
  const skipped = (group: { items?: { id: string }[] }) =>
    (group.items ?? [])
      .map((item) => item.id)
      .filter((id) => choices.skip.has(id));
  return {
    name: choices.name.trim(),
    structure,
    groups: {
      look: choices.look,
      emoji: choices.emoji,
      stickers: choices.stickers,
      welcome: choices.welcome,
      safety: choices.safety,
      events: choices.events,
    },
    skip: {
      emoji: skipped(preview.groups.emoji),
      stickers: skipped(preview.groups.stickers),
      events: skipped(preview.groups.events),
    },
    carry_over: choices.carryOver,
    no_carry: [...choices.noCarry].filter(
      (key) => roles.has(key) && !held.has(key),
    ),
    // a moderation role goes only when switched on; a held-back one never
    carry: [...choices.carry].filter(
      (key) => roles.has(key) && !held.has(key) && moderation.has(key),
    ),
    into: null,
  };
}

/** How many of a group's items move with the owner's choices */
export function movingCount(
  group: { count: number; fits?: number | null; items?: { id: string }[] },
  skip: ReadonlySet<string>,
  on = true,
) {
  if (!on) return 0;
  const left = (group.items ?? []).filter((item) => !skip.has(item.id)).length;
  return Math.min(left, group.fits ?? left);
}

/** Why a step of the move failed, as the page words it */
export type MoveFailure =
  | "disabled"
  | "link_failed"
  | "guild_not_allowed"
  | "wrong_guild"
  | "move_active"
  | "move_state"
  | "cannot_post"
  | "unavailable"
  | "limited"
  | "not_empty"
  | "too_many_servers"
  | "creation_limit"
  | "other";

export function moveFailure(error: unknown): MoveFailure {
  switch (apiError(error).type) {
    case "FeatureDisabled":
      return "disabled";
    case "LinkedSignInFailed":
      return "link_failed";
    case "DiscordGuildNotAllowed":
      return "guild_not_allowed";
    case "DiscordWrongGuild":
      return "wrong_guild";
    case "DiscordMoveActive":
      return "move_active";
    case "DiscordMoveState":
      return "move_state";
    case "DiscordCannotPost":
      return "cannot_post";
    case "DiscordUnavailable":
      return "unavailable";
    case "RateLimited":
      return "limited";
    case "ImportTargetNotEmpty":
      return "not_empty";
    case "TooManyServers":
    case "CantCreateServers":
      return "too_many_servers";
    case "TooManyServerCreations":
      return "creation_limit";
    default:
      return "other";
  }
}

/**
 * When a new server may be made again: from a stopped move
 * (`server_creation_limit`) or a refused build (`TooManyServerCreations`)
 */
export function creationResetsAt(source: unknown): number | undefined {
  const value =
    (source as { error?: { resets_at?: unknown } } | undefined)?.error
      ?.resets_at ?? (apiError(source) as { resets_at?: unknown }).resets_at;
  return typeof value === "number" && value > 0 ? value : undefined;
}

/** A reset time in the reader's language: the day and the hour */
export function formatResetTime(at: number, locale: string) {
  return new Date(at).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** The open move named by `DiscordMoveActive`, to carry on with it */
export function activeMoveId(error: unknown) {
  const found = apiError(error) as { id?: unknown };
  return typeof found.id === "string" ? found.id : undefined;
}

/**
 * The owner's Discord sign-in and the bot address live only in this tab,
 * for as long as the server keeps them (30 minutes), so a reload or the
 * trip to Discord does not lose them. No token is ever in them.
 */
const LINK_KEY = "zrzur:discord-move:link";
const MOVE_KEY = "zrzur:discord-move:move";
export const LINK_KEPT_MS = 30 * 60 * 1000;

type Stored<T> = { at: number; value: T };

function read<T>(storage: Storage | undefined, key: string, now: number) {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return undefined;
    const stored = JSON.parse(raw) as Stored<T>;
    if (typeof stored?.at !== "number" || now - stored.at > LINK_KEPT_MS) {
      storage?.removeItem(key);
      return undefined;
    }
    return stored.value;
  } catch {
    return undefined;
  }
}

function write<T>(storage: Storage | undefined, key: string, value?: T) {
  try {
    if (value === undefined) storage?.removeItem(key);
    else storage?.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    /* private mode: the flow still works within this page */
  }
}

const session = () =>
  typeof sessionStorage === "undefined" ? undefined : sessionStorage;

const OWNER_KEY = "zrzur:discord-move:for";

export const moveSession = {
  /** What another account left in this tab is dropped, never shown */
  claim: (userId: string, storage = session()) => {
    if (read<string>(storage, OWNER_KEY, Date.now()) !== userId) {
      write(storage, LINK_KEY);
      write(storage, MOVE_KEY);
    }
    write(storage, OWNER_KEY, userId);
  },
  link: (now = Date.now(), storage = session()) =>
    read<DiscordMoveLink>(storage, LINK_KEY, now),
  setLink: (link?: DiscordMoveLink, storage = session()) =>
    write(storage, LINK_KEY, link),
  /** the move waiting for its bot, and the address that adds the bot */
  pending: (now = Date.now(), storage = session()) =>
    read<{ id: string; botUrl: string }>(storage, MOVE_KEY, now),
  setPending: (pending?: { id: string; botUrl: string }, storage = session()) =>
    write(storage, MOVE_KEY, pending),
};

/** The move a bot-return belongs to: the one this tab started, else the open one waiting */
export function botReturnMove(
  moves: readonly DiscordMove[],
  pendingId: string | undefined,
  guildId: string,
) {
  return (
    moves.find((move) => move._id === pendingId) ??
    moves.find(
      (move) =>
        move.state === "awaiting_bot" &&
        (!guildId || move.guild_id === guildId),
    )
  );
}

/** Skipped files of the result, grouped by kind and reason */
export function skippedGroups(
  skipped: readonly { kind: string; name: string; reason: string }[] = [],
) {
  const groups = new Map<
    string,
    { kind: string; reason: string; names: string[] }
  >();
  for (const entry of skipped) {
    const key = `${entry.kind}:${entry.reason}`;
    const group = groups.get(key) ?? {
      kind: entry.kind,
      reason: entry.reason,
      names: [],
    };
    group.names.push(entry.name);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** The channel the built server opens on: the rules channel is not it */
export function openingChannel(
  server: { channels: readonly { id: string; type: string }[] } | undefined,
) {
  return server?.channels.find((channel) => channel.type === "TextChannel")?.id;
}

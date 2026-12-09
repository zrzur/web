import { createSignal } from "solid-js";

import type { Client } from "@zrzur/sdk/solid";

/**
 * Whether a server has tournaments, and its defaults (proposal 0006,
 * "Turning it on"). The server keeps them as `tournaments` on the server;
 * the app's server model does not have that field yet, so it is read
 * here: once per server from `GET /servers/<id>`, then from the server
 * update events. Saved with `PATCH /servers/<id>` like any server setting.
 */
export type ServerTournamentSettings = {
  enabled: boolean;
  announce_channel?: string | null;
  participant_role?: string | null;
  champion_role?: string | null;
  referees: string[];
  public_by_default: boolean;
};

export const OFF: ServerTournamentSettings = {
  enabled: false,
  referees: [],
  public_by_default: false,
};

/** Whether this Zrzur node has tournaments at all (`[features] tournaments`) */
export function tournamentsAvailable(client?: Client): boolean {
  return (
    (client?.configuration?.features as Record<string, unknown> | undefined)
      ?.tournaments === true
  );
}

/**
 * What a server may do at its level (proposal 0007): the effective limits
 * the server sends as `perks`, so no number is written in the app. A part
 * the server did not send is not limited here (the server still checks).
 */
export type ServerPerks = {
  /** The server's level (0 to 3) */
  level?: number;
  /** Tournaments not yet finished, at the same time */
  tournaments_active?: number;
  /** Participants (places) per tournament */
  tournament_participants?: number;
  /** Players per team */
  tournament_team_size?: number;
  /** Referees per tournament */
  tournament_referees?: number;
  /** Waitlist places per tournament */
  tournament_waitlist?: number;
  /** Commentators of the commentary room */
  tournament_commentators?: number;
  /** Listeners the commentary room holds */
  tournament_listeners?: number;
  /** The most a commentator's screen share sends: 720 (720p 30 FPS) or 1080 (1080p 60 FPS) */
  tournament_screen_quality?: number;
  /** Hours a broadcast stays on air before the room closes; 0 = no limit */
  tournament_commentary_hours?: number;
  /** Days a finished tournament keeps its full history; 0 = kept */
  tournament_history_days?: number;
  /** Formats a new tournament may use */
  tournament_formats?: string[];
  /** Automatic match rooms (text + voice) */
  tournament_match_rooms?: boolean;
  /** Featured on Discover's tournament row */
  tournament_featured?: boolean;
  /** A new edition every week after the final */
  tournament_repeat?: boolean;
  ticket_panels?: number;
  ticket_types?: number;
  ticket_forms?: boolean;
  ticket_custom_messages?: boolean;
  ticket_bot?: boolean;
  ticket_archive?: boolean;
  /**
   * The same limits at level 3, when the server sends them (to say "1024
   * with Level 3"); without them the hint names no number
   */
  top?: Omit<ServerPerks, "top" | "level">;
};

/** The level that unlocks everything (proposal 0007) */
export const TOP_LEVEL = 3;

/** The perks, whatever parts the server sent */
export function perksOf(raw: unknown): ServerPerks {
  if (!raw || typeof raw !== "object") return {};
  const value = raw as Record<string, unknown>;
  const out: ServerPerks = {};
  for (const [key, item] of Object.entries(value)) {
    if ((key === "top" || key === "level3") && item && typeof item === "object")
      out.top = perksOf(item);
    // the route nests the limits: `{level, limits: {<key>: value}}`
    else if (key === "limits" && item && typeof item === "object")
      Object.assign(out, perksOf(item));
    else if (typeof item === "number" || typeof item === "boolean")
      (out as Record<string, unknown>)[key] = item;
    else if (Array.isArray(item))
      (out as Record<string, unknown>)[key] = item.filter(
        (x) => typeof x === "string",
      );
  }
  return out;
}

/**
 * `LevelRequired {level, feature}`: the server refused because the server's
 * level is too low
 */
export function levelRequired(
  error: unknown,
): { level: number; feature?: string } | undefined {
  const value = error as { type?: string; level?: number; feature?: string };
  if (value?.type !== "LevelRequired") return undefined;
  return { level: value.level ?? TOP_LEVEL, feature: value.feature };
}

const [perksCache, setPerksCache] = createSignal<Record<string, ServerPerks>>(
  {},
);

/** Keep the perks a server answer carried */
export function keepPerks(serverId: string, perks: ServerPerks) {
  setPerksCache((now) => ({ ...now, [serverId]: perks }));
}

const [cache, setCache] = createSignal<
  Record<string, ServerTournamentSettings>
>({});
const asked = new Set<string>();
const listening = new WeakSet<Client>();

/** The settings, whatever parts the server sent */
export function settingsOf(raw: unknown): ServerTournamentSettings {
  const value = (raw ?? {}) as Partial<ServerTournamentSettings>;
  return {
    enabled: value.enabled === true,
    announce_channel: value.announce_channel ?? undefined,
    participant_role: value.participant_role ?? undefined,
    champion_role: value.champion_role ?? undefined,
    referees: Array.isArray(value.referees) ? value.referees : [],
    public_by_default: value.public_by_default === true,
  };
}

/** Keep what was just loaded or saved */
export function keepSettings(
  serverId: string,
  settings: ServerTournamentSettings,
) {
  asked.add(serverId);
  setCache((now) => ({ ...now, [serverId]: settings }));
}

/** Follow the server update events of one client (once) */
function listen(client: Client) {
  if (listening.has(client)) return;
  listening.add(client);
  client.events.on("event", (event) => {
    const update = event as unknown as {
      type: string;
      id?: string;
      data?: { tournaments?: unknown; perks?: unknown };
      clear?: string[];
    };
    if (update.type !== "ServerUpdate" || !update.id) return;
    if (update.data && "perks" in update.data)
      keepPerks(update.id, perksOf(update.data.perks));
    if (update.data && "tournaments" in update.data)
      keepSettings(update.id, settingsOf(update.data.tournaments));
    else if (update.clear?.includes("Tournaments"))
      keepSettings(update.id, OFF);
  });
}

/**
 * The server's tournament settings; undefined until loaded (then kept fresh
 * by the gateway). Off on a node without tournaments.
 */
export function serverTournaments(
  client: Client,
  serverId: string,
): ServerTournamentSettings | undefined {
  if (!tournamentsAvailable(client)) return OFF;
  ask(client, serverId);
  return cache()[serverId];
}

/** Load the server's own record once: its tournament settings and perks */
function ask(client: Client, serverId: string) {
  listen(client);
  if (asked.has(serverId)) return;
  asked.add(serverId);
  const id = encodeURIComponent(serverId);
  Promise.all([
    client.api.raw<{ tournaments?: unknown; perks?: unknown }>(
      "get",
      `/servers/${id}`,
    ),
    // the perks have their own route; an older server has none (no locks)
    client.api
      .raw<unknown>("get", `/servers/${id}/perks`)
      .catch(() => undefined),
  ])
    .then(([server, perks]) => {
      keepSettings(serverId, settingsOf(server?.tournaments));
      keepPerks(serverId, perksOf(perks ?? server?.perks));
    })
    .catch(() => asked.delete(serverId));
}

/** The server's perks; empty until loaded, or when the server sends none */
export function serverPerks(client: Client, serverId: string): ServerPerks {
  ask(client, serverId);
  return perksCache()[serverId] ?? {};
}

/**
 * A numeric limit and whether level 3 raises it: `{max, top, raised}`;
 * `max` undefined when the server sent no limit
 */
export function limitOf(
  perks: ServerPerks,
  key:
    | "tournaments_active"
    | "tournament_participants"
    | "tournament_team_size"
    | "tournament_referees"
    | "tournament_waitlist"
    | "tournament_commentators"
    | "tournament_listeners"
    | "ticket_panels"
    | "ticket_types",
) {
  const max = perks[key];
  const top = perks.top?.[key];
  const below = (perks.level ?? TOP_LEVEL) < TOP_LEVEL;
  return {
    max,
    top:
      typeof top === "number" && max !== undefined && top > max
        ? top
        : undefined,
    raised: below && (top === undefined || (max !== undefined && top > max)),
  };
}

/** Whether a perk is off for this server (false when unknown: the server decides) */
export function perkLocked(perks: ServerPerks, key: keyof ServerPerks) {
  return perks[key] === false;
}

/** Whether tournaments show in this server now */
export function tournamentsOn(client: Client | undefined, serverId: string) {
  return !!client && serverTournaments(client, serverId)?.enabled === true;
}

/** Save the settings (the server answers with the whole server) */
export async function saveSettings(
  client: Client,
  serverId: string,
  settings: ServerTournamentSettings,
) {
  const body = {
    enabled: settings.enabled,
    referees: settings.referees,
    public_by_default: settings.public_by_default,
    ...(settings.announce_channel
      ? { announce_channel: settings.announce_channel }
      : {}),
    ...(settings.participant_role
      ? { participant_role: settings.participant_role }
      : {}),
    ...(settings.champion_role
      ? { champion_role: settings.champion_role }
      : {}),
  };
  const answer = await client.api.raw<{ tournaments?: unknown } | undefined>(
    "patch",
    `/servers/${encodeURIComponent(serverId)}`,
    { tournaments: body },
  );
  const kept =
    answer && "tournaments" in answer
      ? settingsOf(answer.tournaments)
      : settingsOf(body);
  keepSettings(serverId, kept);
  return kept;
}

/** For tests: forget everything */
export function resetSettingsCache() {
  asked.clear();
  setCache({});
  setPerksCache({});
}

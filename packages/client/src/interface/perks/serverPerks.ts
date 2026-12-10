import { createSignal } from "solid-js";

import type { Client } from "@zrzur/sdk/solid";

import {
  type ServerPerkState,
  readPerkState,
} from "../../../components/client/serverTags";

/**
 * What a server may do at its Wings level (proposal 0007): the effective
 * limits the server sends from `GET /servers/<id>/perks`, so no number is
 * written in the app. A key the server did not send is not limited here
 * (the server still checks). Same reading as the tournaments' perks
 * (`interface/tournaments/serverSettings.ts`), for every feature.
 */
export type ServerPerks = {
  /** The server's level (0 to 3) */
  level?: number;
  /** Every limit by key: a switch, a number or a list of names */
  limits: Record<string, boolean | number | string[]>;
  /**
   * The perks bought with Wings apart from the level (proposal 0025): the
   * ones turned on in order (`chosen`), the ones the Wings pay for now
   * (`active`), their prices (`catalog`) and the Wings they use. Missing
   * from a server that knows no perks.
   */
  chosen?: ServerPerkState["chosen"];
  active?: ServerPerkState["active"];
  catalog?: ServerPerkState["catalog"];
  wings?: ServerPerkState["wings"];
};

/** Keys of the answer that are not limits */
const NOT_LIMITS = new Set([
  "level",
  "chosen",
  "active",
  "catalog",
  "wings",
  "supercharge",
]);

/** The level that unlocks everything (proposal 0007) */
export const TOP_LEVEL = 3;

/**
 * The perks, whatever shape arrived: `{level, limits: {…}}` or the limits
 * beside the level
 */
export function perksOf(raw: unknown): ServerPerks {
  if (!raw || typeof raw !== "object") return { limits: {} };
  const value = raw as Record<string, unknown>;
  const source =
    value.limits && typeof value.limits === "object"
      ? (value.limits as Record<string, unknown>)
      : value;
  const limits: ServerPerks["limits"] = {};
  for (const [key, item] of Object.entries(source)) {
    if (NOT_LIMITS.has(key)) continue;
    if (typeof item === "number" || typeof item === "boolean")
      limits[key] = item;
    else if (Array.isArray(item))
      limits[key] = item.filter((x): x is string => typeof x === "string");
  }
  const perks: ServerPerks = {
    level: typeof value.level === "number" ? value.level : undefined,
    limits,
  };
  // the perks part, only from a server that sends it
  if (Array.isArray(value.chosen) || Array.isArray(value.active)) {
    const state = readPerkState(value);
    perks.chosen = state.chosen;
    perks.active = state.active;
    perks.catalog = state.catalog;
    perks.wings = state.wings;
  }
  return perks;
}

/**
 * `LevelRequired {level, feature}`: the server refused because the
 * server's level is too low
 */
export function levelRequired(
  error: unknown,
): { level: number; feature?: string } | undefined {
  const value = error as { type?: string; level?: number; feature?: string };
  if (value?.type !== "LevelRequired") return undefined;
  return { level: value.level ?? TOP_LEVEL, feature: value.feature };
}

const [cache, setCache] = createSignal<Record<string, ServerPerks>>({});
const asked = new Set<string>();

/** Keep the perks of a server */
export function keepPerks(serverId: string, perks: ServerPerks) {
  asked.add(serverId);
  setCache((now) => ({ ...now, [serverId]: perks }));
}

/** Load a server's perks once (again with `force`) */
export function loadPerks(client: Client, serverId: string, force = false) {
  if (asked.has(serverId) && !force) return;
  asked.add(serverId);
  client.api
    .raw<unknown>("get", `/servers/${encodeURIComponent(serverId)}/perks`)
    .then((answer) => keepPerks(serverId, perksOf(answer)))
    .catch(() => asked.delete(serverId));
}

/** The server's perks; empty until loaded, or when the server sends none */
export function serverPerks(client: Client, serverId: string): ServerPerks {
  loadPerks(client, serverId);
  return cache()[serverId] ?? { limits: {} };
}

/** Whether the server is below the level that unlocks everything */
export const belowTop = (perks: ServerPerks) =>
  (perks.level ?? TOP_LEVEL) < TOP_LEVEL;

/**
 * A numeric limit: `{max, raised}`; `max` undefined when the server sent no
 * limit, `raised` when a higher level may give more
 */
export function limitOf(perks: ServerPerks, key: string) {
  const value = perks.limits[key];
  const max = typeof value === "number" ? value : undefined;
  return { max, raised: belowTop(perks) };
}

/**
 * Whether a switch is off for this server (false when unknown: the server
 * decides)
 */
export function perkLocked(perks: ServerPerks, key: string) {
  const value = perks.limits[key];
  return value === false || value === 0;
}

/** For tests: forget everything */
export function resetPerks() {
  asked.clear();
  setCache({});
}

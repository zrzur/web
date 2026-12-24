import type { Client } from "@zrzur/sdk/solid";

import type {
  LinkedAchievement,
  LinkedGame,
} from "@revolt/ui/components/features/profiles/linkedGames";

import {
  type ServiceConnection,
  LINKED_CONSENT_VERSION,
} from "./serviceConnectionsApi";

/**
 * Linked accounts (Steam). Not in the SDK's API document yet (contract
 * request: stream steam-connection): called through `raw()`, with types that
 * mirror the server's `v0` types.
 */

/** The person's Steam link, as they see it in settings */
export type LinkedAccount = {
  service: "steam" | string;
  display_name: string;
  profile_url: string;
  shown: boolean;
  private: boolean;
  game_count?: number;
  total_hours?: number;
  games: LinkedGame[];
  /** Newest first, hidden games included */
  achievements: LinkedAchievement[];
  hidden_titles: number[];
  linked_at: number;
  refreshed_at: number;
  /** Refresh works again from here, milliseconds since the epoch */
  refresh_after: number;
  /**
   * Agreed to the consent text in use; if not, Refresh waits, and a link
   * from the first text shows no pictures or achievements to others
   */
  consent_current: boolean;
};

/** Version of the consent text the app shows (the same for every service) */
export const STEAM_CONSENT_VERSION = LINKED_CONSENT_VERSION;

export type LinkedAccounts = {
  steam: { available: boolean; account?: LinkedAccount };
  /** Twitch, GitHub, Battle.net (stream more-connections) */
  twitch?: ServiceConnection;
  github?: ServiceConnection;
  battlenet?: ServiceConnection;
  /** P7-15 */
  spotify?: ServiceConnection;
  xbox?: ServiceConnection;
  playstation?: ServiceConnection;
  /** Proven with a DNS record or a file, not a sign-in page */
  bluesky?: ServiceConnection;
  /** Roles back in servers moved from Discord (proposal 0047) */
  discord?: ServiceConnection;
};

/** Where Steam sends people back to, in this app */
export const STEAM_RETURN_PATH = "/connections/steam/return";

export const connectionsApi = {
  list: (client: Client) =>
    client.api.raw<LinkedAccounts>("get", "/users/@me/connections"),

  /** Steam's own sign-in page, for this app's origin */
  start: (client: Client, origin: string) =>
    client.api.raw<{ url: string }>(
      "post",
      "/users/@me/connections/steam/start",
      { origin },
    ),

  finish: (client: Client, state: string, params: Record<string, string>) =>
    client.api.raw<LinkedAccount>(
      "post",
      "/users/@me/connections/steam/finish",
      { state, params },
    ),

  edit: (
    client: Client,
    change: { shown?: boolean; hidden_titles?: number[]; consent?: number },
  ) =>
    client.api.raw<LinkedAccount>(
      "patch",
      "/users/@me/connections/steam",
      change,
    ),

  refresh: (client: Client) =>
    client.api.raw<LinkedAccount>(
      "post",
      "/users/@me/connections/steam/refresh",
    ),

  disconnect: (client: Client) =>
    client.api.raw<void>("delete", "/users/@me/connections/steam"),
};

/**
 * What Steam sent back, from the return address: the state, and every
 * `openid.*` field unchanged. Anything else in the address is left out.
 */
export function steamReturnFields(search: string) {
  const query = new URLSearchParams(search);
  const params: Record<string, string> = {};
  for (const [key, value] of query) {
    if (key.startsWith("openid.")) params[key] = value;
  }
  return { state: query.get("state") ?? "", params };
}

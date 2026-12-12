import type { Client } from "@zrzur/sdk/solid";

import type { Region } from "./regions";
import type { TeamFileLike } from "./teams";

/**
 * Zrzur Leagues: the types and routes of proposal 0030 (workspace
 * `docs/proposals/0030-leagues.md`). A season is one game in one region;
 * Zrzur teams earn ranking points from their places in finished public
 * tournaments. The SDK does not know the routes yet, so they go through
 * `client.api.raw`. Prizes are placeholders: nothing is paid.
 */

/** Whether this Zrzur turns Leagues on (`features.leagues`, needs teams) */
export function leaguesAvailable(client?: Client) {
  const features = client?.configuration?.features as
    | { leagues?: boolean; teams?: boolean }
    | undefined;
  return features?.leagues === true && features?.teams === true;
}

export type LeagueState = "Upcoming" | "Active" | "Closed";
export const LEAGUE_STATES: LeagueState[] = ["Active", "Upcoming", "Closed"];

/** A timestamp: ISO 8601 (as the API sends dates) or milliseconds */
export type LeagueStamp = string | number;

export type LeagueGame = { id: string; name: string; cover?: string | null };

export type LeaguePoints = {
  first: number;
  second: number;
  /** 3rd and 4th */
  top4: number;
  /** 5th to 8th */
  top8: number;
  /** Played, placed lower */
  played: number;
};

/** A prize line: `wings` stays empty until the amounts are decided */
export type LeaguePrize = {
  from: number;
  to: number;
  wings?: number | null;
  note?: string | null;
};

export type LeaguePrizeHook = {
  team: string;
  place: number;
  wings?: number | null;
  status: "NotAwarded";
};

export type LeagueTeam = {
  _id: string;
  name: string;
  tag: string;
  logo?: TeamFileLike | null;
  crest?: unknown;
};

export type LeagueRow = {
  /** Shared by tied teams */
  rank: number;
  team: LeagueTeam;
  points: number;
  /** Results that count */
  counted: number;
  /** Tournaments played this season */
  played: number;
  titles: number;
  top4: number;
};

export type LeagueSeason = {
  _id: string;
  name: string;
  game: LeagueGame;
  region: Region;
  starts_at: LeagueStamp;
  ends_at: LeagueStamp;
  points: LeaguePoints;
  best_results: number;
  per_server: number;
  min_entries: number;
  prizes: LeaguePrize[];
  closed_at?: LeagueStamp | null;
  final_table?: LeagueRow[] | null;
  prize_hooks?: LeaguePrizeHook[] | null;
  state: LeagueState;
};

export type LeagueTable = {
  season: LeagueSeason;
  rows: LeagueRow[];
  total: number;
};

export type LeagueResult = {
  _id: string;
  season: string;
  team: string;
  tournament: string;
  tournament_name: string;
  server: string;
  placement: number;
  entries: number;
  points: number;
  at: LeagueStamp;
  counted: boolean;
};

export type LeagueTeamDetail = {
  season: LeagueSeason;
  row?: LeagueRow | null;
  results: LeagueResult[];
};

/** A league mark on a team page */
export type LeagueBadge = {
  season: string;
  name: string;
  game: LeagueGame;
  region: Region;
  state: LeagueState;
  rank: number;
  points: number;
};

const enc = encodeURIComponent;

/** Below this many team entries a tournament gives half points */
export const LEAGUE_FULL_POINTS_ENTRIES = 8;

const asArray = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];

function seasonOf(value: unknown): LeagueSeason {
  const season = (value ?? {}) as LeagueSeason;
  return { ...season, prizes: asArray<LeaguePrize>(season.prizes) };
}

/** The game in the shape the tournaments' game art reads */
export function leagueGameArt(game: LeagueGame) {
  return {
    game: { name: game.name },
    game_ref: {
      id: game.id,
      name: game.name,
      cover: game.cover ?? undefined,
      source: game.id.startsWith("steam:")
        ? ("Steam" as const)
        : ("Igdb" as const),
    },
  };
}

/** The badge a team page shows first: an active season, then the best rank */
export function leadBadge(badges: LeagueBadge[]): LeagueBadge | undefined {
  return [...badges].sort(
    (a, b) =>
      Number(a.state !== "Active") - Number(b.state !== "Active") ||
      a.rank - b.rank,
  )[0];
}

/** Every route of the feature, for one client */
export function leagueApi(client: Client) {
  const get = <T>(path: string) => client.api.raw<T>("get", path);
  return {
    list: async (
      filter: { game?: string; region?: string; state?: LeagueState } = {},
    ) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(filter))
        if (value) query.set(key, value);
      const suffix = query.toString() ? `?${query}` : "";
      return asArray<unknown>(await get(`/leagues${suffix}`)).map(seasonOf);
    },
    table: async (season: string, limit = 50, offset = 0) => {
      const table = (await get(
        `/leagues/${enc(season)}?limit=${limit}&offset=${offset}`,
      )) as LeagueTable;
      return {
        season: seasonOf(table?.season),
        rows: asArray<LeagueRow>(table?.rows),
        total: Number(table?.total ?? 0),
      } satisfies LeagueTable;
    },
    team: async (season: string, team: string) => {
      const detail = (await get(
        `/leagues/${enc(season)}/teams/${enc(team)}`,
      )) as LeagueTeamDetail;
      return {
        season: seasonOf(detail?.season),
        row: detail?.row ?? undefined,
        results: asArray<LeagueResult>(detail?.results),
      } satisfies LeagueTeamDetail;
    },
    /** A team's league marks (an empty list when leagues are off) */
    badges: async (team: string) =>
      asArray<LeagueBadge>(await get(`/teams/${enc(team)}/leagues`)),
  };
}

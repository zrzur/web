import type { Client } from "@zrzur/sdk/solid";

// relative: the unit tests read this file without the app's aliases
import {
  type Region,
  REGION_CHOICES,
} from "../../../components/client/regions";

/**
 * Zrzur Tournaments: the types and routes of proposal 0006 (workspace
 * `docs/proposals/0006-tournaments.md`). The SDK does not know them yet, so
 * the routes go through `client.api.raw` and the gateway events through
 * `client.events.on("event")`. Nothing here decides anything: the server
 * checks every route and every right.
 */

export type TournamentFormat =
  | "SingleElimination"
  | "DoubleElimination"
  | "RoundRobin"
  | "GroupsKnockout";
export const FORMATS: TournamentFormat[] = [
  "SingleElimination",
  "DoubleElimination",
  "RoundRobin",
  "GroupsKnockout",
];

/** World regions, shared with teams (`@revolt/client/regions`) */
export type TournamentRegion = Region;
export const REGIONS: TournamentRegion[] = REGION_CHOICES;

export type TournamentStatus =
  | "Draft"
  | "Registration"
  | "CheckIn"
  | "Running"
  | "Finished"
  | "Cancelled";

export type ParticipantStatus =
  | "Pending"
  | "Registered"
  | "Waitlisted"
  | "CheckedIn"
  | "Eliminated"
  | "Disqualified"
  | "Withdrawn";

export type MatchStatus = "Pending" | "Ready" | "Running" | "Disputed" | "Done";

export type MatchDecided =
  | "Agreed"
  | "Referee"
  | "NoShow"
  | "Bye"
  | "Disqualified";

/** Best of 1, 3, 5 or 7 games */
export type BestOf = 1 | 3 | 5 | 7;
export const BEST_OF: BestOf[] = [1, 3, 5, 7];

/** A file as the API sends it (`File` in the API document) */
export type FileLike = { _id: string; tag?: string } | string;

/** Where a game in the catalogue comes from */
export type GameSource = "Igdb" | "Steam";

/**
 * A game in the catalogue (`GET /games/search`). `cover` and `icon` are
 * addresses on Zrzur's proxy, used as they are; either may be missing.
 */
export type Game = {
  /** `igdb:<n>` or `steam:<app id>` */
  id: string;
  name: string;
  cover?: string | null;
  icon?: string | null;
  source: GameSource;
};

/** A catalogue game on a tournament, copied when it was picked */
export type TournamentGameRef = Game;

/** A timestamp: ISO 8601 (as the API sends dates) or milliseconds */
export type Stamp = string | number;

export type Tournament = {
  _id: string;
  server: string;
  creator: string;
  name: string;
  game: { name: string; icon?: FileLike | null };
  /** The game picked from the catalogue, as it was when picked */
  game_ref?: TournamentGameRef | null;
  format: TournamentFormat;
  team_size: number;
  max_participants: number;
  registration_opens_at: Stamp;
  registration_closes_at: Stamp;
  starts_at: Stamp;
  checkin_minutes: number;
  best_of: { default: BestOf; final?: BestOf | null };
  groups?: { count: number; advance: number } | null;
  rules: string;
  region: TournamentRegion;
  prize?: string | null;
  eligibility: {
    members_only: boolean;
    min_account_age_days: number;
    approval_required: boolean;
  };
  public: boolean;
  announce_channel?: string | null;
  referees: string[];
  participant_role?: string | null;
  champion_role?: string | null;
  status: TournamentStatus;
  champion?: string | null;
  no_show_minutes: number;
  /** Seeds follow the organiser's order (`PUT .../seeds`); else drawn at random */
  manual_seeding?: boolean;
  /** Category of the match rooms, while there are any */
  room_category?: string | null;
  /** The commentary room: an Arabic live broadcast of the tournament */
  commentary?: TournamentCommentary | null;
  /** The commentary voice room, while it exists */
  commentary_channel?: string | null;
  created_at?: Stamp;
  updated_at?: Stamp;
  /** Entries with a place (from the tournament view or Discover) */
  participant_count?: number;
  /** Discover: the server it runs in, when the answer carries it */
  server_name?: string;
  server_icon?: FileLike | null;
  /** Discover: shown first (the server's level includes it) */
  featured?: boolean;
  /**
   * Discover: a match of it is being played now (LIVE only then); unknown
   * from a server that does not say
   */
  in_play?: boolean;
  /** When the final was played */
  ended_at?: Stamp | null;
  /** Up to 5 questions asked at registration */
  questions?: TournamentQuestion[];
  /** Registering means ticking "I accept the rules" */
  rules_acceptance?: boolean;
  /** Map (or character) veto before each match */
  veto?: TournamentVeto | null;
  /** League and group play: days each round lasts (players pick a time) */
  round_days?: number | null;
  /** A new edition is made a week after each final (level 3) */
  repeat_weekly?: boolean;
  /** The edition this one was copied from, and the one copied from it */
  copied_from?: string | null;
  next_edition?: string | null;
  /** The most valuable player, once the vote closed */
  mvp?: string | null;
  mvp_closed?: boolean;
  /**
   * A finished tournament past the free plan's history days (proposal 0007):
   * only the summary, standings, champion and trophies are kept. Sent only
   * when true.
   */
  archived?: boolean;
  /**
   * The final tables an archived tournament keeps (the same rows as the
   * `standings` of `GET /<t>/matches`, which also sends them)
   */
  final_standings?: ServerStanding[][] | null;
};

/** A question asked at registration (`id` stays, the label can change) */
export type TournamentQuestion = {
  id: string;
  label: string;
  required: boolean;
};

/** An entry's answer to one question */
export type TournamentAnswer = { question: string; value: string };

/** The maps (or characters) of the veto, and how many each side bans */
export type TournamentVeto = { maps: string[]; bans: number };

export type VetoAction = "Ban" | "Pick" | "Decider";

/** One step of a match's veto; the decider has no side */
export type VetoStep = {
  slot?: MatchSlot | null;
  action: VetoAction;
  map: string;
};

/**
 * One or two commentators talk in a voice room; everyone else listens
 * (no Speak, no video) and reacts in the room's chat
 */
/** Why a commentary room closed */
export type CommentaryClosedReason =
  | "DailyLimit"
  | "InstanceBusy"
  | "Organiser"
  | "TournamentOver";

export type TournamentCommentary = {
  enabled: boolean;
  /** 1 or 2 people */
  commentators: string[];
  /** The match being commented on */
  match?: string | null;
  /** The voice room, once Zrzur made it */
  channel?: string | null;
  /** When the current broadcast went on air (the free time limit counts from here) */
  on_air_since?: Stamp | null;
  /** Set when the room closed; cleared when it is reopened */
  closed_at?: Stamp | null;
  /** Why it closed (with `closed_at`) */
  closed_reason?: CommentaryClosedReason | null;
  /**
   * When the room closes, while on air on a limited server: the free
   * broadcast time is counted per server per day (UTC)
   */
  closes_at?: Stamp | null;
};

export type Participant = {
  _id: string;
  tournament: string;
  server?: string;
  name: string;
  /** The Zrzur team this entry plays for; its tag and logo as copied in */
  team?: string | null;
  team_tag?: string | null;
  team_logo?: FileLike | null;
  captain: string;
  members: string[];
  invited: string[];
  status: ParticipantStatus;
  /** An organiser approved it (tournaments with approval) */
  approved?: boolean;
  waitlist_at?: Stamp | null;
  checked_in_at?: Stamp | null;
  seed?: number | null;
  /** Group (groups → knockout, 0-based), once it started */
  group?: number | null;
  dq_reason?: string | null;
  /** Answers to the registration questions (organisers and referees see them) */
  answers?: TournamentAnswer[];
  /** When the captain accepted the rules */
  rules_accepted_at?: Stamp | null;
  /** Up to 2 substitutes the captain can swap in between matches */
  substitutes?: string[];
  /**
   * People asked to be a substitute who have not answered yet (counted in
   * the 2; seen by the captain, organisers, referees and the invited)
   */
  invited_substitutes?: string[];
  /** Bumped on every change (the server retries conflicts itself) */
  revision?: number;
  created_at?: Stamp;
};

export type MatchSlot = "a" | "b";

export type MatchReport = {
  score_a: number;
  score_b: number;
  evidence: FileLike[];
  by: string;
  at: Stamp;
};

/**
 * The part of the tournament a match belongs to. The API spells a group as
 * `Group{index}`; `bracketOf` reads every way that may arrive in JSON.
 */
export type RawBracket =
  | "Winners"
  | "Losers"
  | "GrandFinal"
  | "League"
  | string
  | { Group: number | { index: number } }
  | { type: string; index?: number };

export type Match = {
  _id: string;
  tournament: string;
  bracket: RawBracket;
  round: number;
  position: number;
  best_of: BestOf;
  a?: string | null;
  b?: string | null;
  next_win?: { match: string; slot: MatchSlot | string } | null;
  next_lose?: { match: string; slot: MatchSlot | string } | null;
  status: MatchStatus;
  reports?: { a?: MatchReport | null; b?: MatchReport | null };
  result?: {
    score_a: number;
    score_b: number;
    winner: string;
    decided: MatchDecided;
  } | null;
  ready_at?: Stamp | null;
  /** Each side said it is ready */
  ready_a?: boolean;
  ready_b?: boolean;
  text_channel?: string | null;
  voice_channel?: string | null;
  stream_url?: string | null;
  /** The veto so far, in order */
  veto?: VetoStep[];
  /** League and group play: the agreed time */
  scheduled_at?: Stamp | null;
  /** A time one captain proposed and the other has not agreed yet */
  proposal?: { at: Stamp; slot: MatchSlot } | null;
  updated_at?: Stamp;
};

/** `GET /<t>`: the tournament with what the viewer may do there */
export type TournamentView = {
  tournament: Tournament;
  /** Entries with a place */
  registered?: number;
  /** Entries on the waitlist */
  waitlisted?: number;
  /** The viewer's own entry */
  entry?: Participant | null;
  /** The viewer organises it (Manage Tournaments) */
  organiser?: boolean;
  /** The viewer referees it (named, or an organiser) */
  referee?: boolean;
};

/** A row of the server's standings (league, or one group) */
export type ServerStanding = {
  participant: string;
  played: number;
  wins: number;
  losses: number;
  score_for: number;
  score_against: number;
};

/** `GET /<t>/matches` */
export type MatchList = {
  matches: Match[];
  /** The league's standings, or each group's (index = group) */
  standings: ServerStanding[][];
};

export type LogEntry = {
  _id: string;
  tournament: string;
  actor: string;
  action: string;
  target?: string | null;
  reason?: string | null;
  at: Stamp;
};

/** `GET /discover/tournaments/summary` */
export type DiscoverSummary = {
  starting_today: number;
  open_registration: number;
  live_now: number;
};

/** One tournament someone took part in, for their profile */
export type ProfileEntry = {
  tournament: string;
  server?: string;
  name: string;
  game?: string;
  status?: TournamentStatus;
  /** How they did: their entry's status */
  result?: ParticipantStatus;
  /** Their entry won it */
  champion?: boolean;
  /** Voted most valuable player of the tournament */
  mvp?: boolean;
  /** The team's name (team tournaments) */
  team?: string;
  starts_at?: Stamp;
  at?: Stamp;
};

/** A tournament someone won: belongs to the server that ran it, never a Zrzur badge */
export type Trophy = ProfileEntry;

/** What a create or edit sends (every field of the contract a person sets) */
export type TournamentBody = {
  name: string;
  game_name: string;
  /** Id of an uploaded icon (tag `icons`) */
  game_icon?: string;
  /** A game from the catalogue; `game_name` is still sent as the fallback */
  game_ref?: { id: string; source: GameSource };
  format: TournamentFormat;
  team_size: number;
  max_participants: number;
  registration_opens_at: string;
  registration_closes_at: string;
  starts_at: string;
  checkin_minutes: number;
  best_of: { default: BestOf; final?: BestOf };
  groups?: { count: number; advance: number };
  rules: string;
  region: TournamentRegion;
  prize?: string | null;
  eligibility: {
    members_only: boolean;
    min_account_age_days: number;
    approval_required: boolean;
  };
  public: boolean;
  announce_channel?: string;
  participant_role?: string;
  champion_role?: string;
  no_show_minutes: number;
  commentary?: { enabled: boolean; commentators: string[] };
  questions?: TournamentQuestion[];
  rules_acceptance?: boolean;
  veto?: TournamentVeto;
  round_days?: number;
  repeat_weekly?: boolean;
};

/** Fields an edit can remove */
export type RemovableField =
  | "GameIcon"
  | "GameRef"
  | "Prize"
  | "AnnounceChannel"
  | "ParticipantRole"
  | "ChampionRole"
  | "Groups"
  | "Commentary"
  | "Veto"
  | "RoundDays";

/** `POST /<t>/state {to}` */
export type StateStep = "open" | "checkin" | "start" | "finish" | "cancel";

/** The new server permission (bit 51) */
export const MANAGE_TOURNAMENTS = 2n ** 51n;

/** Whether the signed-in account may create and run tournaments here */
/** Manage Server (bit 1): the server also lets it manage tournaments */
export const MANAGE_SERVER = 2n;

/** Manage Tournaments, or Manage Server (the server accepts either) */
export function canManageTournaments(server?: { permission: bigint }): boolean {
  if (!server) return false;
  return (
    (server.permission & MANAGE_TOURNAMENTS) === MANAGE_TOURNAMENTS ||
    (server.permission & MANAGE_SERVER) === MANAGE_SERVER
  );
}

/** A file id, whether the API sent the id or the whole file */
export const fileId = (file?: FileLike | null) =>
  !file ? undefined : typeof file === "string" ? file : file._id;

/** Where a file can be seen */
export function fileUrl(
  mediaUrl: string,
  file: FileLike | null | undefined,
  tag = "attachments",
) {
  const id = fileId(file);
  if (!id) return undefined;
  const kind = typeof file === "object" && file?.tag ? file.tag : tag;
  return `${mediaUrl}/${kind}/${encodeURIComponent(id)}`;
}

/** A timestamp as milliseconds (NaN when there is none) */
export const stampMs = (value?: Stamp | null) =>
  value === undefined || value === null
    ? NaN
    : typeof value === "number"
      ? value
      : Date.parse(value);

const id = encodeURIComponent;

const q = (params: Record<string, string | number | undefined | null>) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${id(k)}=${id(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

/** A list, whether the server sends it bare or inside an object */
function listOf<T>(answer: unknown, key: string): T[] {
  if (Array.isArray(answer)) return answer as T[];
  const inner = (answer as Record<string, unknown> | null)?.[key];
  return Array.isArray(inner) ? (inner as T[]) : [];
}

/** `GET /<t>/mvp`: the vote for the most valuable player */
export type MvpVote = {
  counts: { user: string; votes: number }[];
  /** Whom the viewer voted for */
  mine?: string | null;
  closes_at: Stamp;
  mvp?: string | null;
};

/** A public tournament: the bracket with entry names, no member data */
export type PublicTournament = {
  tournament: Tournament;
  server_name: string;
  server_icon?: FileLike | null;
  entries: {
    _id: string;
    name: string;
    status: ParticipantStatus;
    seed?: number | null;
    group?: number | null;
  }[];
  matches: Match[];
  standings: ServerStanding[][];
  /** How many wait for a place (public pages do not list the waitlist) */
  waitlisted?: number;
};

/** Where the public calendar file of a tournament is (no account needed) */
export const publicCalendarPath = (t: string) =>
  `/discover/tournaments/${encodeURIComponent(t)}/calendar.ics`;

/** Every route of the feature, for one client */
export function tournamentApi(client: Client) {
  const call = <T>(
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ) => client.api.raw<T>(method, path, body);
  const base = (server: string) => `/servers/${id(server)}/tournaments`;
  const one = (server: string, t: string) => `${base(server)}/${id(t)}`;
  /**
   * A route that answers with the tournament: the server may wrap it as a
   * view (`{tournament, registered, …}`), so it is unwrapped here
   */
  const tournamentCall = async (
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ): Promise<Tournament> =>
    tournamentOf(await call<unknown>(method, path, body));

  return {
    list: async (
      server: string,
      filter: {
        status?: TournamentStatus;
        before?: string;
        limit?: number;
      } = {},
    ) =>
      listOf<Tournament>(
        await call("get", `${base(server)}${q(filter)}`),
        "tournaments",
      ),
    create: (server: string, body: TournamentBody) =>
      tournamentCall("post", base(server), body),
    get: async (server: string, t: string) =>
      viewOf(await call("get", one(server, t))),
    edit: (
      server: string,
      t: string,
      body: Partial<TournamentBody> & { remove?: RemovableField[] },
    ) => tournamentCall("patch", one(server, t), body),
    state: (server: string, t: string, to: StateStep) =>
      tournamentCall("post", `${one(server, t)}/state`, { to }),
    referees: (server: string, t: string, referees: string[]) =>
      tournamentCall("put", `${one(server, t)}/referees`, { referees }),

    register: (
      server: string,
      t: string,
      entry: {
        teamName?: string;
        answers?: TournamentAnswer[];
        acceptRules?: boolean;
      } = {},
    ) =>
      call<Participant>("post", `${one(server, t)}/register`, {
        ...(entry.teamName ? { team_name: entry.teamName } : {}),
        answers: entry.answers ?? [],
        accept_rules: entry.acceptRules === true,
      }),
    withdraw: (server: string, t: string) =>
      call<void>("delete", `${one(server, t)}/register`),
    invite: (server: string, t: string, p: string, user: string) =>
      call<Participant>("post", `${one(server, t)}/teams/${id(p)}/invite`, {
        user,
      }),
    /**
     * The captain withdraws a team invitation, or the invited person
     * declines it
     */
    withdrawInvite: (server: string, t: string, p: string, user: string) =>
      call<void>(
        "delete",
        `${one(server, t)}/teams/${id(p)}/invites/${id(user)}`,
      ),
    /**
     * Join the team that invited you (as a player, or as a substitute when
     * that is what you were asked); each member accepts the rules
     */
    accept: (server: string, t: string, p: string, acceptRules: boolean) =>
      call<Participant>("post", `${one(server, t)}/teams/${id(p)}/accept`, {
        accept_rules: acceptRules,
      }),
    leave: (server: string, t: string, p: string) =>
      call<Participant>("post", `${one(server, t)}/teams/${id(p)}/leave`),
    checkIn: (server: string, t: string) =>
      call<Participant>("post", `${one(server, t)}/checkin`),

    participants: async (
      server: string,
      t: string,
      filter: {
        status?: ParticipantStatus;
        after?: string;
        limit?: number;
      } = {},
    ) =>
      listOf<Participant>(
        await call("get", `${one(server, t)}/participants${q(filter)}`),
        "participants",
      ),
    approve: (server: string, t: string, p: string) =>
      call<Participant>(
        "post",
        `${one(server, t)}/participants/${id(p)}/approve`,
      ),
    reject: (server: string, t: string, p: string, reason?: string) =>
      call<Participant>(
        "post",
        `${one(server, t)}/participants/${id(p)}/reject`,
        reason ? { reason } : {},
      ),
    disqualify: (server: string, t: string, p: string, reason: string) =>
      call<Participant>(
        "post",
        `${one(server, t)}/participants/${id(p)}/disqualify`,
        { reason },
      ),
    seeds: (server: string, t: string, order: string[]) =>
      call<void>("put", `${one(server, t)}/seeds`, { order }),

    matches: async (server: string, t: string): Promise<MatchList> => {
      const answer = await call("get", `${one(server, t)}/matches`);
      return {
        matches: listOf<Match>(answer, "matches"),
        standings: Array.isArray(
          (answer as { standings?: unknown } | null)?.standings,
        )
          ? (answer as MatchList).standings
          : [],
      };
    },
    ready: (server: string, t: string, m: string) =>
      call<Match>("post", `${one(server, t)}/matches/${id(m)}/ready`),
    report: (
      server: string,
      t: string,
      m: string,
      body: { score_a: number; score_b: number; evidence?: string[] },
    ) => call<Match>("post", `${one(server, t)}/matches/${id(m)}/report`, body),
    resolve: (
      server: string,
      t: string,
      m: string,
      body: {
        score_a: number;
        score_b: number;
        winner: string;
        reason: string;
      },
    ) =>
      call<Match>("post", `${one(server, t)}/matches/${id(m)}/resolve`, body),
    /** An empty address takes the stream away */
    stream: (server: string, t: string, m: string, url: string) =>
      call<Match>("post", `${one(server, t)}/matches/${id(m)}/stream`, {
        url: url.trim() ? url.trim() : null,
      }),
    /**
     * Put a commentary room the time limit closed back on air (organisers,
     * referees and the commentators); `on_air_since` starts again
     */
    commentaryOpen: (server: string, t: string) =>
      tournamentCall("post", `${one(server, t)}/commentary/open`),
    /** Point the commentary room at another match (organiser or commentator) */
    commentaryMatch: (server: string, t: string, match: string) =>
      tournamentCall("post", `${one(server, t)}/commentary/match`, { match }),
    /** League and group play: propose, agree or (organiser) set a time */
    schedule: (server: string, t: string, m: string, at: Date) =>
      call<Match>("post", `${one(server, t)}/matches/${id(m)}/schedule`, {
        at: at.toISOString(),
      }),
    /** The captain whose turn it is bans or picks a map */
    veto: (server: string, t: string, m: string, map: string) =>
      call<Match>("post", `${one(server, t)}/matches/${id(m)}/veto`, { map }),
    /** A new edition: the same settings, a week later (or at `startsAt`) */
    clone: async (server: string, t: string, startsAt?: Date) =>
      viewOf(
        await call("post", `${one(server, t)}/clone`, {
          ...(startsAt ? { starts_at: startsAt.toISOString() } : {}),
        }),
      ),
    /** The captain invites someone to be a substitute (they accept) */
    addSubstitute: (server: string, t: string, p: string, user: string) =>
      call<Participant>(
        "post",
        `${one(server, t)}/teams/${id(p)}/substitutes`,
        { user },
      ),
    /**
     * The captain takes a substitute or an invitation off the team, or the
     * substitute (or the invited) leaves or declines
     */
    removeSubstitute: (server: string, t: string, p: string, sub: string) =>
      call<Participant | undefined>(
        "delete",
        `${one(server, t)}/teams/${id(p)}/substitutes/${id(sub)}`,
      ),
    /** The captain swaps a player out and a substitute in */
    swap: (server: string, t: string, p: string, out: string, into: string) =>
      call<Participant>("post", `${one(server, t)}/teams/${id(p)}/swap`, {
        out,
        in: into,
      }),
    mvp: (server: string, t: string) =>
      call<MvpVote>("get", `${one(server, t)}/mvp`),
    voteMvp: (server: string, t: string, user: string) =>
      call<MvpVote>("post", `${one(server, t)}/mvp`, { user }),
    /** The calendar file (signed in: it adds your own scheduled matches) */
    calendar: (server: string, t: string) =>
      client.api.raw<string>(
        "get",
        `${one(server, t)}/calendar.ics`,
        undefined,
        {
          responseType: "text",
        },
      ),
    log: async (server: string, t: string, before?: string) =>
      listOf<LogEntry>(
        await call(
          "get",
          `${one(server, t)}/log${q({ before, limit: LOG_PAGE })}`,
        ),
        "log",
      ),

    /**
     * One page of Discover: `{tournaments, next?}`; `next` is the cursor in
     * start order (featured cards lead a page, so the last card is not it)
     */
    discover: async (filter: {
      game?: string;
      region?: TournamentRegion;
      status?: TournamentStatus;
      after?: string;
    }) => {
      const answer = await call<unknown>(
        "get",
        `/discover/tournaments${q(filter)}`,
      );
      const items = listOf<unknown>(answer, "tournaments").map(discoverItemOf);
      const next = (answer as { next?: unknown } | null)?.next;
      return {
        items,
        next: typeof next === "string" && next ? next : undefined,
      };
    },
    /** The read-only page anyone can open (`/t/<id>`), no account needed */
    publicTournament: (t: string) =>
      call<PublicTournament>("get", `/discover/tournaments/${id(t)}`),
    discoverSummary: () =>
      call<DiscoverSummary>("get", "/discover/tournaments/summary"),

    /** Games by name from the catalogue (IGDB or Steam, searched on the server) */
    searchGames: async (query: string, limit = 8) =>
      rankGames(
        listOf<Game>(
          await call("get", `/games/search${q({ q: query.trim(), limit })}`),
          "games",
        ).filter((game) => game && typeof game.id === "string" && game.name),
        query,
      ),

    profile: async (user: string, after?: string) =>
      profileOf(
        await call("get", `/users/${id(user)}/tournaments${q({ after })}`),
      ),
  };
}

export type TournamentApi = ReturnType<typeof tournamentApi>;

/**
 * Games found for a search, the one named exactly as typed first, then
 * names that start with it, then the rest in the catalogue's order
 * ("Valorant" before "Grit & Valor: 1949")
 */
export function rankGames<T extends { name: string }>(
  games: T[],
  query: string,
): T[] {
  const fold = (text: string) => text.trim().toLocaleLowerCase();
  const typed = fold(query);
  if (!typed) return games;
  const rank = (name: string) => {
    const folded = fold(name);
    if (folded === typed) return 0;
    if (folded.startsWith(typed)) return 1;
    if (folded.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(typed)))
      return 2;
    return 3;
  };
  return games
    .map((game, index) => ({ game, index, rank: rank(game.name) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.game);
}

/** Page sizes the server allows */
export const TOURNAMENT_PAGE = 50;
export const PARTICIPANT_PAGE = 100;
export const LOG_PAGE = 100;

/** Every page of a list: on until a page comes back short */
async function allPages<T extends { _id: string }>(
  page: (cursor: string | undefined) => Promise<T[]>,
  size: number,
  maxPages = 40,
): Promise<T[]> {
  const out: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const list = await page(cursor);
    for (const item of list)
      if (!seen.has(item._id)) {
        seen.add(item._id);
        out.push(item);
      }
    if (list.length < size || !list.length) break;
    cursor = list[list.length - 1]._id;
  }
  return out;
}

/**
 * Every tournament of a server with this status, page by page (the server
 * sends at most 50 at a time, newest first)
 */
export function allTournaments(
  api: TournamentApi,
  server: string,
  status: TournamentStatus,
): Promise<Tournament[]> {
  return allPages(
    (before) => api.list(server, { status, before, limit: TOURNAMENT_PAGE }),
    TOURNAMENT_PAGE,
  );
}

/** The statuses of tournaments that are not over */
export const OPEN_STATUSES: TournamentStatus[] = [
  "Draft",
  "Registration",
  "CheckIn",
  "Running",
];

/** Every tournament of a server that is not over (each status in full) */
export async function openTournaments(
  api: TournamentApi,
  server: string,
): Promise<Tournament[]> {
  const lists = await Promise.all(
    OPEN_STATUSES.map((status) => allTournaments(api, server, status)),
  );
  return lists.flat();
}

/** The statuses everyone sees in the entries list (Pending: organisers) */
const SHOWN_STATUSES: ParticipantStatus[] = [
  "Registered",
  "CheckedIn",
  "Waitlisted",
  "Eliminated",
  "Disqualified",
  "Withdrawn",
];

/**
 * Every participant of a tournament, page by page (the bracket names
 * participants by id). The server leaves other people's pending entries
 * out of a page after reading it, so for anyone but a referee a page can
 * come back short or empty with more behind it: they read each status they
 * may see on its own, where nothing is left out.
 */
export async function allParticipants(
  api: TournamentApi,
  server: string,
  t: string,
  referee = false,
): Promise<Participant[]> {
  const byStatus = (status?: ParticipantStatus) =>
    allPages(
      (after) =>
        api.participants(server, t, {
          status,
          after,
          limit: PARTICIPANT_PAGE,
        }),
      PARTICIPANT_PAGE,
    );
  if (referee) return byStatus();
  const lists = await Promise.all(SHOWN_STATUSES.map(byStatus));
  return lists.flat();
}

/** Running tournaments of a server, for a while (each voice room asks) */
const running = new Map<string, { at: number; list: Promise<Tournament[]> }>();
const RUNNING_FOR = 30_000;

/**
 * The running tournaments of a server, shared by every voice room that
 * looks for its commentary tournament: one request per server and half a
 * minute, not one per room
 */
export function runningTournaments(
  client: Client,
  server: string,
  now = Date.now(),
): Promise<Tournament[]> {
  const kept = running.get(server);
  if (kept && now - kept.at < RUNNING_FOR) return kept.list;
  const list = allTournaments(tournamentApi(client), server, "Running");
  running.set(server, { at: now, list });
  list.catch(() => running.delete(server));
  return list;
}

/** A tournament of the server changed: the next look asks again */
export function forgetRunning(server?: string) {
  if (server) running.delete(server);
  else running.clear();
}

/**
 * Where a tournament opens: its page in the server when you are in that
 * server, else the public page (`/t/<id>`): the server page bounced a
 * non-member to the start
 */
export function tournamentHref(
  client: Pick<Client, "servers">,
  server: string,
  tournament: string,
): string {
  return client.servers.get(server)
    ? `/server/${server}/tournaments/${tournament}`
    : `/t/${tournament}`;
}

/** `reason` of a refused request (`TournamentConflict {reason}`) */
export function errorReason(err: unknown): string | undefined {
  const e = err as { body?: { reason?: unknown }; reason?: unknown } | null;
  const reason = e?.body?.reason ?? e?.reason;
  return typeof reason === "string" ? reason : undefined;
}

/** The tournament of an answer that is either the tournament or its view */
export function tournamentOf(answer: unknown): Tournament {
  return viewOf(answer).tournament;
}

/** `GET /<t>` sends a view; an older answer is the bare tournament */
export function viewOf(answer: unknown): TournamentView {
  const record = (answer ?? {}) as Record<string, unknown>;
  if (record.tournament && typeof record.tournament === "object") {
    const view = record as unknown as TournamentView;
    return {
      ...view,
      tournament: {
        ...view.tournament,
        participant_count: view.registered ?? view.tournament.participant_count,
      },
    };
  }
  return { tournament: answer as Tournament };
}

/** One Discover item as a tournament that knows its server's name */
export function discoverItemOf(item: unknown): Tournament {
  const record = (item ?? {}) as Record<string, unknown>;
  if (record.tournament && typeof record.tournament === "object") {
    return {
      ...(record.tournament as Tournament),
      server_name: record.server_name as string | undefined,
      server_icon: record.server_icon as FileLike | undefined,
      featured: record.featured === true,
      in_play: typeof record.in_play === "boolean" ? record.in_play : undefined,
      participant_count: record.registered as number | undefined,
    };
  }
  return item as Tournament;
}

/** A profile's answer: entries and trophies */
export function profileOf(answer: unknown): {
  entries: ProfileEntry[];
  trophies: Trophy[];
} {
  const record = (answer ?? {}) as Record<string, unknown>;
  const read = (item: Record<string, unknown>) => {
    const t = (
      item.tournament && typeof item.tournament === "object"
        ? item.tournament
        : {}
    ) as Partial<Tournament>;
    const p = (
      item.participant && typeof item.participant === "object"
        ? item.participant
        : {}
    ) as Partial<Participant>;
    return {
      tournament:
        typeof item.tournament === "string" ? item.tournament : (t._id ?? ""),
      server: t.server ?? p.server,
      name: t.name ?? "",
      game: t.game?.name,
      status: t.status,
      result: p.status,
      champion: item.champion === true,
      mvp: item.mvp === true,
      team: (t.team_size ?? 1) > 1 ? p.name : undefined,
      starts_at: t.starts_at,
      at: t.updated_at,
    };
  };
  const list = (key: string) =>
    Array.isArray(record[key])
      ? (record[key] as Record<string, unknown>[]).map(read)
      : [];
  return { entries: list("entries"), trophies: list("trophies") };
}

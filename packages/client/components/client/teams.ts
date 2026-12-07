import type { Client } from "@zrzur/sdk/solid";

/**
 * Zrzur Teams: the types and routes of proposal 0008 (workspace
 * `docs/proposals/0008-teams.md`). The SDK does not know them yet, so the
 * routes go through `client.api.raw` and the gateway events are read from
 * `client.events.on("event")` (teamTags.ts). Answers are read leniently:
 * the server decides every right and every limit, the client only shows
 * them.
 */

/**
 * Whether this Zrzur turns Teams on: the root config carries
 * `features.teams`. Off, or not said, hides every part of Teams.
 */
export function teamsAvailable(client?: Client) {
  return (
    (client?.configuration?.features as { teams?: boolean } | undefined)
      ?.teams === true
  );
}

export type TeamRole = "Captain" | "CoCaptain" | "Member";
export const TEAM_ROLES: TeamRole[] = ["Captain", "CoCaptain", "Member"];

export type TeamRegion = "All" | "Gulf" | "Levant" | "Egypt" | "Maghreb";
/** The regions of tournaments (proposal 0006), so a team matches them */
export const TEAM_REGIONS: TeamRegion[] = [
  "All",
  "Gulf",
  "Levant",
  "Egypt",
  "Maghreb",
];

/** Languages a team can say it speaks (codes as the app's languages) */
export const TEAM_LANGUAGES = ["ar", "en", "de", "fr", "es", "ru", "zh", "tr"];

export type TeamRequestKind = "Invite" | "Application";
export type TeamRequestStatus =
  | "Pending"
  | "Accepted"
  | "Refused"
  | "Withdrawn";

/** A file as the API sends it: the whole object or its id */
export type TeamFile = { _id: string; tag?: string; content_type?: string };
export type TeamFileLike = TeamFile | string;

export type TeamRecord = {
  tournaments: number;
  wins: number;
  matches_won: number;
  matches_lost: number;
};

export type TeamTrophy = {
  tournament: string;
  server: string;
  placed: number;
  at: string | number;
  /** The tournament's and server's names as they were when it was won */
  tournament_name?: string;
  server_name?: string;
};

export type TeamRecruiting = {
  open: boolean;
  games: string[];
  note?: string;
  questions: string[];
};

/**
 * What a team may do at the moment: from the captain's Plus (proposal
 * 0008, Limits). The server sends it; `teamLimits` fills the gaps.
 */
export type TeamLimits = {
  members: number;
  cocaptains: number;
  questions: number;
  banner: boolean;
  tag_colour: boolean;
  animated_logo: boolean;
  featured: boolean;
  /**
   * The largest logo in bytes (`team_logo_size`; 0 = no limit beyond the
   * upload limit). Undefined when the server did not say.
   */
  logo_size?: number;
};

export type Team = {
  _id: string;
  name: string;
  tag: string;
  logo?: TeamFileLike | null;
  banner?: TeamFileLike | null;
  tag_colour?: string | null;
  description?: string;
  games: string[];
  region?: TeamRegion | string;
  languages: string[];
  captain: string;
  recruiting: TeamRecruiting;
  record: TeamRecord;
  trophies: TeamTrophy[];
  created_at?: string | number;
  updated_at?: string | number;
  /** How many members it has, when the answer carries it */
  member_count?: number;
  /** Whether the captain has Plus now (paid looks shown) */
  plus?: boolean;
  limits?: Partial<TeamLimits>;
  /**
   * What the team may do now, from its captain's plan: `plus`, and the
   * limits by config key (`team_members`, `team_cocaptains`,
   * `team_banner`, `team_animated_logo`, `team_questions`, `team_featured`,
   * `teams_per_user`)
   */
  perks?: { plus?: boolean } & Record<string, unknown>;
  /** The team's group chat (only its members get it) */
  chat?: string | null;
  /** Discover: highlighted in "Recruiting now" (captain's Plus) */
  featured?: boolean;
};

export type TeamMember = {
  _id: { team: string; user: string };
  role: TeamRole;
  joined_at?: string | number;
};

export type TeamRequest = {
  _id: string;
  team: string;
  user: string;
  kind: TeamRequestKind;
  by: string;
  message?: string | null;
  answers?: string[] | null;
  status: TeamRequestStatus;
  reason?: string | null;
  created_at?: string | number;
  /** When a pending request runs out (14 days) */
  expires_at?: string | number;
  /** The team, when the answer carries it (your own requests) */
  team_info?: Team;
};

/** A person's team, as their profile lists it */
export type UserTeam = { team: Team; role: TeamRole };

/** What creating or editing a team sends */
export type TeamDraftBody = {
  name?: string;
  tag?: string;
  description?: string;
  games?: string[];
  region?: string;
  languages?: string[];
  logo?: string;
  banner?: string;
  tag_colour?: string;
  recruiting?: Partial<TeamRecruiting>;
  remove?: ("Logo" | "Banner" | "TagColour" | "Description")[];
};

/** Lengths and counts the server checks (proposal 0008, Data) */
export const TEAM_LIMITS = {
  nameMin: 2,
  nameMax: 32,
  tagMin: 2,
  tagMax: 4,
  description: 500,
  games: 5,
  game: 48,
  note: 200,
  question: 100,
  questionsMax: 3,
  answer: 300,
  message: 300,
  reason: 200,
  teamsPerUser: 3,
} as const;

/** Free and Plus values (proposal 0008, Limits); the server's answer wins */
export const FREE_TEAM_LIMITS: TeamLimits = {
  members: 10,
  cocaptains: 1,
  questions: 1,
  banner: false,
  tag_colour: false,
  animated_logo: false,
  featured: false,
};
export const PLUS_TEAM_LIMITS: TeamLimits = {
  members: 50,
  cocaptains: 5,
  questions: 3,
  banner: true,
  tag_colour: true,
  animated_logo: true,
  featured: true,
};

/**
 * The limits of a team now: what the server sent, else the free or Plus
 * values by whether the captain has Plus (`plus`, or `captainPlus` when the
 * viewer is the captain and knows their own Plus)
 */
export function teamLimits(
  team: Pick<Team, "limits" | "plus" | "perks"> | undefined,
  captainPlus?: boolean,
): TeamLimits {
  const perks = team?.perks ?? {};
  const plus = perks.plus ?? team?.plus ?? captainPlus;
  const base = plus ? PLUS_TEAM_LIMITS : FREE_TEAM_LIMITS;
  const count = (key: string) =>
    typeof perks[key] === "number" ? (perks[key] as number) : undefined;
  const flag = (key: string) =>
    typeof perks[key] === "boolean" ? (perks[key] as boolean) : undefined;
  const banner = flag("team_banner");
  const read: Partial<TeamLimits> = {
    members: count("team_members"),
    cocaptains: count("team_cocaptains"),
    questions: count("team_questions"),
    banner,
    // the banner and the tag colour come together (proposal 0008, Limits)
    tag_colour: banner,
    animated_logo: flag("team_animated_logo"),
    featured: flag("team_featured"),
    logo_size: count("team_logo_size"),
  };
  const known = Object.fromEntries(
    Object.entries(read).filter(([, value]) => value !== undefined),
  ) as Partial<TeamLimits>;
  return { ...base, ...known, ...(team?.limits ?? {}) };
}

/**
 * The free logo size (proposal 0008, Limits: "at most 1 MB"), used only
 * before a team exists: a new team has no perks yet to say it
 */
export const FREE_LOGO_SIZE = 1_048_576;

/**
 * The largest logo a captain may pick, in bytes; undefined when nothing
 * is known (the server still checks). A team's own `team_logo_size` wins;
 * a team being created without Plus takes the free size.
 */
export function logoLimit(
  team: Pick<Team, "limits" | "plus" | "perks"> | undefined,
  captainPlus?: boolean,
): number | undefined {
  const size = teamLimits(team, captainPlus).logo_size;
  if (size !== undefined) return size > 0 ? size : undefined;
  return !team && !captainPlus ? FREE_LOGO_SIZE : undefined;
}

/** Whether a picked logo is too large for the limit */
export const logoTooLarge = (file: { size: number }, max?: number) =>
  max !== undefined && max > 0 && file.size > max;

/**
 * A size in megabytes as people read it: 1 MiB is "1 MB", 2,500,000 bytes
 * "2.5 MB"; under a megabyte in KB. Western digits, the reader's separator.
 */
export function sizeLabel(bytes: number, locale?: string) {
  const format = (value: number) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
      numberingSystem: "latn",
    }).format(value);
  const MIB = 1_048_576;
  if (bytes >= 1_000_000)
    return `${format(bytes % MIB === 0 ? bytes / MIB : bytes / 1_000_000)} MB`;
  return `${format(Math.max(1, Math.round(bytes / 1000)))} KB`;
}

/**
 * `TeamLogoTooLarge {max, plus_max?}`: the server refused the logo;
 * `plusMax` is set when Plus would allow a larger one (0 = no limit)
 */
export function logoRefusal(
  error: unknown,
): { max?: number; plusMax?: number } | undefined {
  const value = error as {
    type?: string;
    max?: unknown;
    plus_max?: unknown;
  } | null;
  if (value?.type !== "TeamLogoTooLarge") return undefined;
  return {
    max: typeof value.max === "number" ? value.max : undefined,
    plusMax: typeof value.plus_max === "number" ? value.plus_max : undefined,
  };
}

/** Whether the captain's Plus counts for the team now */
export const teamHasPlus = (team?: Pick<Team, "perks" | "plus">) =>
  !!(team?.perks?.plus ?? team?.plus);

/** Letters A–Z, Arabic letters and digits; 2 to 4 of them */
export const TAG_PATTERN = /^[A-Z0-9ء-ي٠-٩]{2,4}$/u;

/** A tag as the server keeps it: no spaces, Latin letters in capitals */
export const normaliseTag = (value: string) =>
  value.replace(/\s+/g, "").toUpperCase();

/** What is wrong with a draft, for the fields that say so */
export type TeamDraftProblem =
  | "name_length"
  | "tag_format"
  | "description_length"
  | "games_count"
  | "question_length";

export function teamDraftProblems(draft: {
  name: string;
  tag: string;
  description: string;
  games: string[];
  questions?: string[];
}): Partial<
  Record<
    "name" | "tag" | "description" | "games" | "questions",
    TeamDraftProblem
  >
> {
  const problems: Partial<
    Record<
      "name" | "tag" | "description" | "games" | "questions",
      TeamDraftProblem
    >
  > = {};
  const name = draft.name.trim();
  if (
    [...name].length < TEAM_LIMITS.nameMin ||
    [...name].length > TEAM_LIMITS.nameMax
  )
    problems.name = "name_length";
  if (!TAG_PATTERN.test(normaliseTag(draft.tag))) problems.tag = "tag_format";
  if ([...draft.description].length > TEAM_LIMITS.description)
    problems.description = "description_length";
  if (draft.games.length > TEAM_LIMITS.games) problems.games = "games_count";
  if (
    (draft.questions ?? []).some(
      (question) => [...question].length > TEAM_LIMITS.question,
    )
  )
    problems.questions = "question_length";
  return problems;
}

/** A file id, whether the API sent the id or the whole file */
export const teamFileId = (file?: TeamFileLike | null) =>
  !file ? undefined : typeof file === "string" ? file : file._id;

/** Where a team's logo or banner can be seen */
export function teamFileUrl(
  mediaUrl: string | undefined,
  file: TeamFileLike | null | undefined,
  tag: "icons" | "banners",
) {
  const id = teamFileId(file);
  if (!id || !mediaUrl) return undefined;
  const kind = typeof file === "object" && file?.tag ? file.tag : tag;
  return `${mediaUrl}/${kind}/${encodeURIComponent(id)}`;
}

/** Whether a role may invite, accept applications and remove members */
export const canRecruit = (role?: TeamRole) =>
  role === "Captain" || role === "CoCaptain";

/** Whether `actor` may remove `target` (not the captain, not a co-captain unless the captain) */
export function canRemove(actor?: TeamRole, target?: TeamRole) {
  if (!actor || !target || target === "Captain") return false;
  if (actor === "Captain") return true;
  return actor === "CoCaptain" && target === "Member";
}

/** Roles first (captain, co-captains, members), then who joined first */
export function sortMembers<
  T extends { role: TeamRole; joined_at?: string | number },
>(members: T[]): T[] {
  const rank = (role: TeamRole) => TEAM_ROLES.indexOf(role);
  const at = (value?: string | number) =>
    value === undefined
      ? Infinity
      : typeof value === "number"
        ? value
        : Date.parse(value);
  return [...members].sort(
    (a, b) => rank(a.role) - rank(b.role) || at(a.joined_at) - at(b.joined_at),
  );
}

type Raw = Record<string, unknown>;

/** A list, whether the server sends it bare or inside an object */
export function listOf<T>(answer: unknown, ...keys: string[]): T[] {
  if (Array.isArray(answer)) return answer as T[];
  for (const key of keys) {
    const inner = (answer as Raw | null)?.[key];
    if (Array.isArray(inner)) return inner as T[];
  }
  return [];
}

/** Every field a team should have, so a page never reads `undefined` */
export function teamOf(answer: unknown): Team {
  const raw = (answer ?? {}) as Raw;
  const team = (
    raw.team && typeof raw.team === "object" && "_id" in (raw.team as Raw)
      ? raw.team
      : raw
  ) as Partial<Team>;
  return {
    ...team,
    _id: team._id ?? "",
    name: team.name ?? "",
    tag: team.tag ?? "",
    games: team.games ?? [],
    languages: team.languages ?? [],
    captain: team.captain ?? "",
    recruiting: {
      open: false,
      games: [],
      questions: [],
      ...(team.recruiting ?? {}),
    },
    record: {
      tournaments: 0,
      wins: 0,
      matches_won: 0,
      matches_lost: 0,
      ...(team.record ?? {}),
    },
    trophies: team.trophies ?? [],
  };
}

/** A member row, whether the id is `{team, user}` or the fields are flat */
export function memberOf(answer: unknown, team: string): TeamMember {
  const raw = (answer ?? {}) as Raw;
  const id = raw._id as { team?: string; user?: string } | string | undefined;
  const user =
    typeof id === "object" && id?.user
      ? id.user
      : ((raw.user as string | undefined) ??
        (typeof id === "string" ? id : ""));
  return {
    _id: {
      team:
        (typeof id === "object" && id?.team) || (raw.team as string) || team,
      user,
    },
    role: ((raw.role as TeamRole) ?? "Member") as TeamRole,
    joined_at: raw.joined_at as string | number | undefined,
  };
}

const enc = encodeURIComponent;

const query = (params: Record<string, string | number | undefined | null>) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${enc(k)}=${enc(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

/** Users an answer carries along: the client keeps them like any user */
function keepUsers(client: Client, answer: unknown) {
  for (const user of listOf<{ _id: string }>(answer, "users")) {
    if (user && typeof user._id === "string")
      client.users.getOrCreate(
        user._id,
        user as Parameters<Client["users"]["getOrCreate"]>[1],
      );
  }
}

/** Every route of the feature, for one client */
export function teamApi(client: Client) {
  const call = <T>(
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ) => client.api.raw<T>(method, path, body);
  const one = (team: string) => `/teams/${enc(team)}`;

  return {
    /**
     * A new team takes its name, tag, logo and what it plays; the rest
     * (recruiting, the paid looks) follows as a change to it
     */
    create: async (body: TeamDraftBody) => {
      const { recruiting, banner, tag_colour, ...first } = body;
      delete first.remove;
      const team = teamOf(await call("post", "/teams", first));
      const rest: TeamDraftBody = {};
      if (recruiting) rest.recruiting = recruiting;
      if (banner) rest.banner = banner;
      if (tag_colour) rest.tag_colour = tag_colour;
      return Object.keys(rest).length
        ? teamOf(await call("patch", one(team._id), rest))
        : team;
    },
    get: async (team: string) => {
      const answer = await call("get", one(team));
      keepUsers(client, answer);
      return teamOf(answer);
    },
    edit: async (team: string, body: TeamDraftBody) =>
      teamOf(await call("patch", one(team), body)),
    /** Captain only; the team's name confirms it */
    disband: (team: string, name: string) =>
      call("delete", one(team), { name }),

    members: async (team: string) => {
      const answer = await call("get", `${one(team)}/members`);
      keepUsers(client, answer);
      return listOf<unknown>(answer, "members").map((row) =>
        memberOf(row, team),
      );
    },
    setRole: (team: string, user: string, role: TeamRole) =>
      call("patch", `${one(team)}/members/${enc(user)}`, { role }),
    /** Remove a member, or (your own id) leave */
    remove: (team: string, user: string) =>
      call("delete", `${one(team)}/members/${enc(user)}`),
    handOver: (team: string, user: string) =>
      call("post", `${one(team)}/captain`, { user }),

    invite: (team: string, user: string, message?: string) =>
      call<TeamRequest>("post", `${one(team)}/invites`, {
        user,
        ...(message ? { message } : {}),
      }),
    apply: (team: string, body: { message?: string; answers?: string[] }) =>
      call<TeamRequest>("post", `${one(team)}/apply`, body),
    requests: async (team: string, status?: TeamRequestStatus) => {
      const answer = await call(
        "get",
        `${one(team)}/requests${query({ status })}`,
      );
      keepUsers(client, answer);
      return listOf<TeamRequest>(answer, "requests");
    },
    acceptRequest: (team: string, request: string) =>
      call("post", `${one(team)}/requests/${enc(request)}/accept`),
    refuseRequest: (team: string, request: string, reason?: string) =>
      call(
        "post",
        `${one(team)}/requests/${enc(request)}/refuse`,
        reason ? { reason } : {},
      ),

    /** Invites to you and your own applications */
    myRequests: async () => {
      const answer = await call("get", "/users/@me/team-requests");
      keepUsers(client, answer);
      const teams = new Map(
        listOf<unknown>(answer, "teams").map((team) => {
          const read = teamOf(team);
          return [read._id, read] as const;
        }),
      );
      return listOf<TeamRequest>(answer, "requests").map((request) => ({
        ...request,
        team_info:
          request.team_info ??
          (typeof (request as { team: unknown }).team === "object"
            ? teamOf((request as { team: unknown }).team)
            : teams.get(request.team)),
        team:
          typeof (request as { team: unknown }).team === "object"
            ? teamOf((request as { team: unknown }).team)._id
            : request.team,
      }));
    },
    /** Accept an invite to you */
    acceptInvite: (request: string) =>
      call("post", `/team-requests/${enc(request)}/accept`),
    /** Decline an invite to you (the team cannot invite again for 7 days) */
    decline: (request: string) =>
      call("post", `/team-requests/${enc(request)}/decline`),
    /** Take back your application (or, recruiting, an invite you sent) */
    withdraw: (request: string) =>
      call("delete", `/team-requests/${enc(request)}`),

    /** The tag beside your name: a team you are in, or none */
    setShownTeam: (team: string | null) =>
      call(
        "patch",
        "/users/@me",
        team ? { shown_team: team } : { remove: ["ShownTeam"] },
      ),

    /** A person's teams (their profile's privacy applies) */
    userTeams: async (user: string): Promise<UserTeam[]> => {
      const answer = await call("get", `/users/${enc(user)}/teams`);
      const roles = new Map(
        listOf<unknown>(answer, "members", "memberships").map((row) => {
          const member = memberOf(row, "");
          return [member._id.team, member.role] as const;
        }),
      );
      return listOf<Raw>(answer, "teams").map((row) => {
        const team = teamOf(row);
        const role =
          (row.role as TeamRole | undefined) ?? roles.get(team._id) ?? "Member";
        return { team, role };
      });
    },

    discover: async (params: {
      game?: string;
      region?: string;
      language?: string;
      after?: string;
    }) => {
      const answer = await call("get", `/discover/teams${query(params)}`);
      return {
        teams: listOf<unknown>(answer, "teams").map(teamOf),
        next: ((answer as Raw | null)?.next as string | undefined) ?? undefined,
      };
    },
  };
}

export type TeamApi = ReturnType<typeof teamApi>;

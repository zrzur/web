import type { Client } from "@zrzur/sdk/solid";

import { initialsText } from "../common/lib/initials";
import { sizeUnit } from "../common/lib/sizeUnit";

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

import { type Region, PLAY_LANGUAGES, REGION_CHOICES } from "./regions";

export type TeamRegion = Region;
/** The regions of tournaments (world regions), so a team matches them */
export const TEAM_REGIONS: TeamRegion[] = REGION_CHOICES;

/** Languages a team can say it speaks (codes; names come from Intl) */
export const TEAM_LANGUAGES = PLAY_LANGUAGES;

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
 * What a team may do at the moment: from the Wings its members gave it
 * (proposal 0008, "paid side is Wings"). The server sends it; `teamLimits`
 * fills the gaps.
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
  /** The badge icon of the tag, one of `TEAM_BADGES` */
  tag_badge?: string | null;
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
  /** Its Wings level, 0 to 3 */
  level?: number;
  /** How many Wings its members gave it */
  wings?: number;
  /** Older answers: whether the captain has Plus */
  plus?: boolean;
  limits?: Partial<TeamLimits>;
  /**
   * What the team may do now, by config key (`team_members`, `team_tag`,
   * `team_banner`, `team_tag_colour`, `team_animated_logo`,
   * `team_questions`, `team_featured`, `team_logo_size`), flat or under
   * `limits`, with its `level`
   */
  perks?: { plus?: boolean; level?: number } & Record<string, unknown>;
  /** The team's group chat (only its members get it) */
  chat?: string | null;
  /** Discover: highlighted in "Recruiting now" (team level 3) */
  featured?: boolean;
  /** Its ready-made crest, drawn by the app (no upload) */
  crest?: TeamCrest | null;
  /** The id of its home server */
  server?: string | null;
  /** Its home server's name and icon, as an invite shows them */
  home?: { _id: string; name: string; icon?: TeamFileLike | null } | null;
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
  tag_badge?: string;
  crest?: TeamCrest;
  /** The home server (needed to create a team) */
  server?: string;
  recruiting?: Partial<TeamRecruiting>;
  remove?: ("Logo" | "Banner" | "TagColour" | "Description" | "Crest")[];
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

/** A Wings level and how many Wings reach it */
export type TeamLevel = { level: number; wings: number };

/**
 * The team levels: one level, 2 Wings, with every team feature (owner,
 * 2026-12-10: a team costs 2 Wings in total, not 2 / 7 / 14). The server's
 * `levels` win.
 */
export const TEAM_LEVELS: TeamLevel[] = [{ level: 1, wings: 2 }];

/** The Wings that unlock a team level (by default 2 for every feature) */
export function teamLevelWings(
  level: number,
  levels: TeamLevel[] = TEAM_LEVELS,
): number {
  return (
    levels.find((entry) => entry.level === level)?.wings ??
    TEAM_LEVELS[TEAM_LEVELS.length - 1].wings
  );
}

/** What a level unlocks, by name */
export type TeamFeature = Exclude<keyof TeamLimits, "logo_size" | "questions">;

/**
 * The level that unlocks each look by default: all of them at the one team
 * level (2 Wings). Config may change them.
 */
export const TEAM_FEATURE_LEVEL: Record<TeamFeature, number> = {
  banner: 1,
  tag_colour: 1,
  animated_logo: 1,
  members: 1,
  cocaptains: 1,
  featured: 1,
};

/** The limits at a level, by the defaults */
export function teamLevelLimits(level: number): TeamLimits {
  const at = (feature: TeamFeature) => level >= TEAM_FEATURE_LEVEL[feature];
  return {
    members: at("members") ? 50 : 10,
    cocaptains: at("cocaptains") ? 5 : 1,
    questions: at("members") ? 3 : 1,
    banner: at("banner"),
    tag_colour: at("tag_colour"),
    animated_logo: at("animated_logo"),
    featured: at("featured"),
  };
}

/** A team with no Wings */
export const FREE_TEAM_LIMITS: TeamLimits = teamLevelLimits(0);
/** A team at the top level (every feature) */
export const TOP_TEAM_LIMITS: TeamLimits = teamLevelLimits(
  TEAM_LEVELS[TEAM_LEVELS.length - 1].level,
);

/** The keys of the server's limits, as `TeamLimits` names them */
const LIMIT_KEYS: Record<string, keyof TeamLimits> = {
  team_members: "members",
  team_cocaptains: "cocaptains",
  team_questions: "questions",
  team_banner: "banner",
  team_tag_colour: "tag_colour",
  team_animated_logo: "animated_logo",
  team_featured: "featured",
  team_logo_size: "logo_size",
};

/**
 * The server's limits (`{team_banner: true, …}`) by our names. `team_tag`
 * and `team_tag_badge` are no longer read: server tags replaced the team
 * tag beside names (proposal 0025).
 */
export function readTeamLimits(raw: unknown): Partial<TeamLimits> {
  const source = (raw ?? {}) as Record<string, unknown>;
  const read: Partial<Record<keyof TeamLimits, unknown>> = {};
  for (const [key, name] of Object.entries(LIMIT_KEYS)) {
    const value = source[key];
    if (typeof value === "number" || typeof value === "boolean")
      read[name] = value;
  }
  // a server that keeps one switch for both looks
  if (read.tag_colour === undefined && typeof read.banner === "boolean")
    read.tag_colour = read.banner;
  return read as Partial<TeamLimits>;
}

type PerksSource = Pick<Team, "limits" | "plus" | "perks" | "level">;

/** A team's Wings level, when it is known */
export function teamLevelOf(team?: PerksSource): number | undefined {
  if (typeof team?.level === "number") return team.level;
  if (typeof team?.perks?.level === "number") return team.perks.level;
  return undefined;
}

/**
 * The limits of a team now: what the server sent, else the defaults of its
 * level. An older answer (no level, the captain's Plus) still reads.
 */
export function teamLimits(team?: PerksSource): TeamLimits {
  const perks = team?.perks ?? {};
  const level = teamLevelOf(team);
  const legacyPlus = perks.plus ?? team?.plus;
  const base =
    level !== undefined
      ? teamLevelLimits(level)
      : legacyPlus
        ? TOP_TEAM_LIMITS
        : // an older answer: the server sends a banner or a colour only
          // while the team may show them
          {
            ...FREE_TEAM_LIMITS,
            banner: true,
            tag_colour: true,
          };
  const nested =
    perks.limits && typeof perks.limits === "object" ? perks.limits : perks;
  return { ...base, ...readTeamLimits(nested), ...(team?.limits ?? {}) };
}

/**
 * The level that unlocks a look: from the server's levels when it sent
 * them (the lowest whose limits allow it), else the default
 */
export function unlockLevel(
  feature: TeamFeature,
  levels?: { level: number; limits?: Partial<TeamLimits> }[],
): number {
  const known = (levels ?? [])
    .filter((entry) => entry.limits && feature in entry.limits)
    .sort((a, b) => a.level - b.level);
  if (known.length) {
    const first = known.find((entry) => {
      const value = entry.limits![feature];
      return value === true || (typeof value === "number" && value > 10);
    });
    if (first) return first.level;
  }
  return TEAM_FEATURE_LEVEL[feature];
}

/**
 * The free logo size (proposal 0008, Limits: "at most 1 MB"), used only
 * before a team exists: a new team has no level yet to say it
 */
export const FREE_LOGO_SIZE = 1_048_576;

/**
 * The largest logo that may be picked, in bytes; undefined when nothing is
 * known (the server still checks). A team's own `team_logo_size` wins; a
 * team being created takes the free size.
 */
export function logoLimit(team?: PerksSource): number | undefined {
  const size = teamLimits(team).logo_size;
  if (size !== undefined) return size > 0 ? size : undefined;
  return !team ? FREE_LOGO_SIZE : undefined;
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
    return `${format(bytes % MIB === 0 ? bytes / MIB : bytes / 1_000_000)} ${sizeUnit("MB", locale)}`;
  return `${format(Math.max(1, Math.round(bytes / 1000)))} ${sizeUnit("KB", locale)}`;
}

/**
 * A size inside a sentence: left-to-right in its own isolate, so Arabic
 * reads «2.5 MB», never «MB 2.5»
 */
export function sizeText(bytes: number, locale?: string) {
  return `⁦${sizeLabel(bytes, locale)}⁩`;
}

/**
 * `TeamLogoTooLarge {max, level_max?}`: the server refused the logo;
 * `higherMax` is set when a higher team level would allow a larger one
 * (0 = no limit), `level` the level that would
 */
export function logoRefusal(
  error: unknown,
): { max?: number; higherMax?: number; level?: number } | undefined {
  const value = error as {
    type?: string;
    max?: unknown;
    level_max?: unknown;
    plus_max?: unknown;
    level?: unknown;
  } | null;
  if (value?.type !== "TeamLogoTooLarge") return undefined;
  const higher = value.level_max ?? value.plus_max;
  return {
    max: typeof value.max === "number" ? value.max : undefined,
    higherMax: typeof higher === "number" ? higher : undefined,
    level: typeof value.level === "number" ? value.level : undefined,
  };
}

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

/**
 * The badge icons a tag may carry: the server's fixed list (`v0::TEAM_BADGES`),
 * in its order; the server keeps the name, `TeamBadge` draws it
 */
export const TEAM_BADGES = [
  "sword",
  "shield",
  "crown",
  "flame",
  "star",
  "bolt",
  "skull",
  "dragon",
  "wolf",
  "falcon",
  "lion",
  "bird",
  "trophy",
  "target",
  "rocket",
  "gem",
  "heart",
  "moon",
  "sun",
  "leaf",
  "wave",
  "mountain",
  "ghost",
  "controller",
] as const;
export type TeamBadgeName = (typeof TEAM_BADGES)[number];

/** A badge the client can draw, else the default one */
export const teamBadgeOf = (value?: string | null): TeamBadgeName =>
  (TEAM_BADGES as readonly string[]).includes(value ?? "")
    ? (value as TeamBadgeName)
    : "shield";

/** Shapes of a ready-made crest: the server's list (`v0::TEAM_CREST_SHAPES`) */
export const TEAM_CREST_SHAPES = [
  "shield",
  "round",
  "hexagon",
  "diamond",
  "badge",
  "pennant",
  "blade",
  "royal",
  "winged",
  "roundel",
  "star",
  "chevron",
] as const;
export type TeamCrestShape = (typeof TEAM_CREST_SHAPES)[number];

/** Colours of a ready-made crest: the server's list (`v0::TEAM_CREST_COLOURS`) */
export const TEAM_CREST_COLOURS = [
  "raspberry",
  "crimson",
  "ember",
  "gold",
  "lime",
  "emerald",
  "teal",
  "sky",
  "cobalt",
  "violet",
  "rose",
  "slate",
  "night",
  "aurum",
  "silver",
  "bronze",
  "obsidian",
] as const;
export type TeamCrestColour = (typeof TEAM_CREST_COLOURS)[number];

/** Drawn emblems of a crest, by collection: the server's list
 * (`v0::TEAM_CREST_FIGURES`); a crest's symbol is one of these or a badge,
 * so no emblem shares an id with a badge */
export const TEAM_CREST_ARENA = [
  "gamepad",
  "headset",
  "crossed-swords",
  "bow",
  "royal-crown",
  "cup",
  "lightning",
  "fire",
  "bullseye",
  "sword-shield",
  "rocket-ship",
  "dice",
] as const;
export const TEAM_CREST_SKY = [
  "starling",
  "feather",
  "wings",
  "crescent",
  "comet",
  "north-star",
  "storm",
] as const;
export const TEAM_CREST_LEVANT = [
  "jasmine",
  "khatam",
  "lantern",
  "khanjar",
  "saker",
  "horse",
  "olive",
  "palm",
] as const;
export const TEAM_CREST_BEASTS = [
  "wolf-head",
  "lion-head",
  "eagle-head",
  "dragon-head",
  "viper-head",
  "bear-head",
] as const;
export const TEAM_CREST_FIGURES = [
  ...TEAM_CREST_ARENA,
  ...TEAM_CREST_SKY,
  ...TEAM_CREST_LEVANT,
  ...TEAM_CREST_BEASTS,
] as const;
export type TeamCrestFigure = (typeof TEAM_CREST_FIGURES)[number];

/**
 * Crest symbols drawn with a cross in them (+ or a crossguard): left out of
 * the pickers for new choices (no cross shapes, design rules). A team that
 * already has one keeps it, and it is still drawn; the server's lists stay
 * as they are.
 */
export const TEAM_CREST_CROSS_SYMBOLS: readonly string[] = [
  "gamepad",
  "crossed-swords",
  "bow",
  "sword-shield",
  "north-star",
  "khanjar",
  "sword",
  "controller",
];

/**
 * The symbols of a list the crest picker offers: no cross shapes, except
 * `keep`, the symbol the team has saved
 */
export const pickableCrestSymbols = (
  list: readonly string[],
  keep?: string,
): string[] =>
  list.filter(
    (symbol) => symbol === keep || !TEAM_CREST_CROSS_SYMBOLS.includes(symbol),
  );

/** A team's ready-made crest: a shape, a symbol and a colour from the
 * lists, and an optional second colour for eyes, bands and rings */
export type TeamCrest = {
  shape: string;
  symbol: string;
  colour: string;
  accent?: string | null;
};

/** A crest the client can draw: unknown parts fall back to the first ones */
export function crestOf(crest?: TeamCrest | null) {
  if (!crest) return undefined;
  const pick = <T extends string>(list: readonly T[], value: string) =>
    (list as readonly string[]).includes(value) ? (value as T) : list[0];
  const figure = (TEAM_CREST_FIGURES as readonly string[]).includes(
    crest.symbol,
  )
    ? (crest.symbol as TeamCrestFigure)
    : undefined;
  return {
    shape: pick(TEAM_CREST_SHAPES, crest.shape),
    symbol: figure ?? teamBadgeOf(crest.symbol),
    figure,
    colour: pick(TEAM_CREST_COLOURS, crest.colour),
    accent:
      crest.accent &&
      (TEAM_CREST_COLOURS as readonly string[]).includes(crest.accent)
        ? (crest.accent as TeamCrestColour)
        : undefined,
  };
}

/**
 * Calm tones for a team without a colour of its own: picked by its id, so
 * a team keeps the same one everywhere. All carry white text.
 */
export const TEAM_TONES = [
  "#c2185b",
  "#6d4fd8",
  "#1f6fd1",
  "#0f8a7e",
  "#c25a12",
  "#a23aa8",
  "#2f7d3d",
  "#b4342d",
];

const hash = (value: string) => {
  let h = 0;
  for (const char of value) h = (h * 31 + char.codePointAt(0)!) >>> 0;
  return h;
};

/** `#rrggbb`, or nothing */
export const isHexColour = (value?: string | null): value is string =>
  !!value && /^#[0-9a-f]{6}$/i.test(value);

/**
 * A team's colour: its tag colour while its level allows one, else its own
 * tone from `TEAM_TONES`
 */
export function teamColour(
  team: { _id?: string; name?: string; tag_colour?: string | null },
  colourAllowed = true,
): string {
  if (colourAllowed && isHexColour(team.tag_colour)) return team.tag_colour;
  return TEAM_TONES[hash(team._id || team.name || "") % TEAM_TONES.length];
}

/**
 * One or two letters for a team without a logo, by the app's rule for
 * anything without a picture (Initials): «صقور الشمال» is «ص‌ش», as the
 * team's chat shows it, "Desert Falcons" is "DF"
 */
export function teamMonogram(name: string): string {
  return initialsText(name.trim(), 2).toLocaleUpperCase() || "?";
}

/**
 * How a team without a logo looks, the same on every screen: its own
 * colour while its level allows one, else a tone from its id, and its
 * monogram. Screens pass the team as they have it; the level decides.
 */
export function teamLook(
  team: {
    _id?: string;
    name: string;
    tag_colour?: string | null;
  } & Partial<PerksSource>,
  colourAllowed = teamLimits(team).tag_colour,
) {
  return {
    colour: teamColour(team, colourAllowed),
    letters: teamMonogram(team.name),
  };
}

/** One level as `GET /teams/<t>/perks` lists it */
export type TeamLevelInfo = TeamLevel & { limits: Partial<TeamLimits> };

/**
 * A team's Wings (`GET /teams/<t>/perks`): its level, its Wings, what it
 * may do now and what every level unlocks
 */
export type TeamPerks = {
  level: number;
  wings: number;
  limits: Partial<TeamLimits>;
  levels: TeamLevelInfo[];
  /** Wings you gave it, when the answer says */
  mine?: number;
  /**
   * The level of its home server's Wings, when it has one: a team has the
   * higher of this and the level of its own Wings
   */
  serverLevel?: number;
};

/** Read the perks answer leniently (names as the server's perks) */
export function readTeamPerks(answer: unknown): TeamPerks {
  const raw = (answer ?? {}) as Record<string, unknown>;
  const num = (...values: unknown[]) =>
    values.find((value): value is number => typeof value === "number");
  const supercharge = (raw.supercharge ?? {}) as Record<string, unknown>;
  const levels = (Array.isArray(raw.levels) ? raw.levels : [])
    .map((entry: Record<string, unknown>) => ({
      level: num(entry.level) ?? 0,
      wings: num(entry.wings, entry.supercharges, entry.count) ?? 0,
      limits: readTeamLimits(entry.limits ?? entry.perks ?? entry),
    }))
    .filter((entry) => entry.level > 0)
    .sort((a, b) => a.level - b.level);
  return {
    level: num(raw.level, supercharge.level) ?? 0,
    wings: num(raw.wings, raw.count, raw.supercharges, supercharge.count) ?? 0,
    limits: readTeamLimits(raw.limits ?? raw),
    levels: levels.length
      ? levels
      : TEAM_LEVELS.map((entry) => ({
          ...entry,
          limits: teamLevelLimits(entry.level),
        })),
    mine: num(raw.mine, raw.my_wings),
    serverLevel: num(raw.server_level) || undefined,
  };
}

/**
 * Whether a team's level comes from its home server (the server's level
 * reaches the team's level)
 */
export function levelFromHome(
  perks?: Pick<TeamPerks, "level" | "serverLevel">,
) {
  return !!perks?.level && (perks.serverLevel ?? 0) >= perks.level;
}
/** The next level and the Wings it needs (undefined at the top) */
export function nextTeamLevel(perks: Pick<TeamPerks, "wings" | "levels">) {
  return perks.levels.find((entry) => entry.wings > perks.wings);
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

/** What the app says when you answered a request here (TeamInviteNotices) */
export const TEAM_REQUEST_ANSWERED = "zrzur:team-request-answered";

/** Tell the page a request was answered here, without waiting for the gateway */
const answered =
  (request: string, status: TeamRequestStatus) =>
  <T>(value: T): T => {
    try {
      globalThis.dispatchEvent?.(
        new CustomEvent(TEAM_REQUEST_ANSWERED, {
          detail: { id: request, status },
        }),
      );
    } catch {
      // no window (tests of the routes alone)
    }
    return value;
  };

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
      const { recruiting, banner, tag_colour, tag_badge, ...first } = body;
      delete first.remove;
      const team = teamOf(await call("post", "/teams", first));
      const rest: TeamDraftBody = {};
      if (recruiting) rest.recruiting = recruiting;
      if (banner) rest.banner = banner;
      if (tag_colour) rest.tag_colour = tag_colour;
      if (tag_badge) rest.tag_badge = tag_badge;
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
    /** The teams whose home is a server (its members may ask) */
    ofServer: async (server: string) =>
      listOf<unknown>(
        await call("get", `/servers/${enc(server)}/teams`),
        "teams",
      ).map(teamOf),
    /** Captain only; the team's name confirms it */
    disband: (team: string, name: string) =>
      call("delete", one(team), { name }),

    /** Its Wings: level, Wings, and what every level unlocks */
    perks: async (team: string) =>
      readTeamPerks(await call("get", `${one(team)}/perks`)),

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
      call("post", `/team-requests/${enc(request)}/accept`).then(
        answered(request, "Accepted"),
      ),
    /** Decline an invite to you (the team cannot invite again for 7 days) */
    decline: (request: string) =>
      call("post", `/team-requests/${enc(request)}/decline`).then(
        answered(request, "Refused"),
      ),
    /** Take back your application (or, recruiting, an invite you sent) */
    withdraw: (request: string) =>
      call("delete", `/team-requests/${enc(request)}`).then(
        answered(request, "Withdrawn"),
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

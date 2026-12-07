import {
  type BestOf,
  type Participant,
  type Tournament,
  type TournamentBody,
  type TournamentFormat,
  type TournamentRegion,
  stampMs,
} from "./tournamentApi";

/**
 * The rules the page follows, as pure functions (tournamentRules.test.ts):
 * which list a tournament is in, the check-in window, someone's own entry,
 * the waitlist, and the create form's limits (the contract's, so the form
 * says what is wrong before the server does).
 */

/** The three lists of a server */
export type ListKind = "upcoming" | "live" | "finished";

export function listOf(status: Tournament["status"]): ListKind {
  if (status === "Running") return "live";
  if (status === "Finished" || status === "Cancelled") return "finished";
  return "upcoming";
}

/** When check-in opens and closes (none when check-in is off) */
export function checkInWindow(
  t: Pick<Tournament, "starts_at" | "checkin_minutes">,
): { opens: number; closes: number } | undefined {
  if (!t.checkin_minutes) return undefined;
  const closes = stampMs(t.starts_at);
  if (Number.isNaN(closes)) return undefined;
  return { opens: closes - t.checkin_minutes * 60_000, closes };
}

/** Whether new entries are taken now */
export function registrationOpen(
  t: Pick<Tournament, "status" | "registration_closes_at">,
  now: number,
): boolean {
  if (t.status !== "Registration") return false;
  const closes = stampMs(t.registration_closes_at);
  return Number.isNaN(closes) || now < closes;
}

/** Entries that hold (or wait for) a place */
const ACTIVE: Participant["status"][] = [
  "Pending",
  "Registered",
  "Waitlisted",
  "CheckedIn",
  "Eliminated",
  "Disqualified",
];

/** The viewer's own entry: as captain or member, never a withdrawn one */
export function entryOf(
  participants: Participant[],
  me?: string,
): Participant | undefined {
  if (!me) return undefined;
  return participants.find(
    (p) =>
      ACTIVE.includes(p.status) && (p.captain === me || p.members.includes(me)),
  );
}

/** Teams that invited the viewer and wait for an answer */
export function invitesFor(
  participants: Participant[],
  me?: string,
): Participant[] {
  if (!me) return [];
  return participants.filter(
    (p) =>
      ACTIVE.includes(p.status) &&
      p.invited.includes(me) &&
      !p.members.includes(me),
  );
}

/** 1 for the first on the waitlist; undefined when not waiting */
export function waitlistPosition(
  participants: Participant[],
  entry?: Participant,
): number | undefined {
  if (!entry || entry.status !== "Waitlisted") return undefined;
  const queue = participants
    .filter((p) => p.status === "Waitlisted")
    .sort(
      (a, b) =>
        (stampMs(a.waitlist_at) || 0) - (stampMs(b.waitlist_at) || 0) ||
        a._id.localeCompare(b._id),
    );
  return queue.findIndex((p) => p._id === entry._id) + 1 || undefined;
}

/** Entries that count towards the places (not waiting, not out) */
export function placesTaken(participants: Participant[]): number {
  return participants.filter((p) =>
    ["Pending", "Registered", "CheckedIn", "Eliminated"].includes(p.status),
  ).length;
}

/** Days, hours, minutes and seconds until a moment (all 0 once past) */
export function countdown(ms: number) {
  const left = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(left / 86_400),
    hours: Math.floor((left % 86_400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
  };
}

/** "02:05:09" or "3d 02:05": short and the same in every language */
export function clock(ms: number): string {
  const { days, hours, minutes, seconds } = countdown(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  if (days > 0) return `${days}d ${two(hours)}:${two(minutes)}`;
  return `${two(hours)}:${two(minutes)}:${two(seconds)}`;
}

// ---- the create and edit form ----

/** The form, before it becomes a body */
export type TournamentDraft = {
  name: string;
  game: string;
  gameIcon?: string;
  format: TournamentFormat;
  teamSize: number;
  maxParticipants: number;
  opensAt: Date;
  closesAt: Date;
  startsAt: Date;
  checkinMinutes: number;
  bestOf: BestOf;
  finalBestOf?: BestOf;
  groupCount: number;
  groupAdvance: number;
  rules: string;
  region: TournamentRegion;
  prize: string;
  membersOnly: boolean;
  minAccountAgeDays: number;
  approvalRequired: boolean;
  public: boolean;
  announceChannel?: string;
  participantRole?: string;
  championRole?: string;
  noShowMinutes: number;
  /** The commentary room, and its one or two commentators */
  commentary: boolean;
  commentators: string[];
};

/** The contract's limits */
export const LIMITS = {
  name: 64,
  game: 48,
  rules: 4000,
  prize: 200,
  teamSize: [1, 10],
  maxParticipants: [2, 1024],
  checkin: [5, 180],
  groups: [2, 32],
  advance: [1, 4],
  accountAge: [0, 3650],
  noShow: [5, 60],
  commentators: 2,
} as const;

/** The server's defaults a new tournament starts from (its settings page) */
export type DraftDefaults = {
  announce_channel?: string | null;
  participant_role?: string | null;
  champion_role?: string | null;
  public_by_default?: boolean;
};

/**
 * A sensible new tournament: a week from now at 20:00, solo, sixteen places,
 * half an hour of check-in, with the server's own defaults
 */
export function defaultDraft(
  now = new Date(),
  defaults: DraftDefaults = {},
): TournamentDraft {
  const starts = new Date(now);
  starts.setDate(starts.getDate() + 7);
  starts.setHours(20, 0, 0, 0);
  const closes = new Date(starts.getTime() - 60 * 60_000);
  const opens = new Date(now);
  opens.setMinutes(Math.ceil(opens.getMinutes() / 15) * 15, 0, 0);
  return {
    name: "",
    game: "",
    format: "SingleElimination",
    teamSize: 1,
    maxParticipants: 16,
    opensAt: opens,
    closesAt: closes,
    startsAt: starts,
    checkinMinutes: 30,
    bestOf: 1,
    finalBestOf: 3,
    groupCount: 4,
    groupAdvance: 2,
    rules: "",
    region: "All",
    prize: "",
    membersOnly: true,
    minAccountAgeDays: 0,
    approvalRequired: false,
    public: defaults.public_by_default === true,
    announceChannel: defaults.announce_channel ?? undefined,
    participantRole: defaults.participant_role ?? undefined,
    championRole: defaults.champion_role ?? undefined,
    noShowMinutes: 10,
    commentary: false,
    commentators: [],
  };
}

/** The form filled from a tournament, for editing */
export function draftFrom(t: Tournament): TournamentDraft {
  return {
    name: t.name,
    game: t.game.name,
    gameIcon: typeof t.game.icon === "string" ? t.game.icon : t.game.icon?._id,
    format: t.format,
    teamSize: t.team_size,
    maxParticipants: t.max_participants,
    opensAt: new Date(stampMs(t.registration_opens_at)),
    closesAt: new Date(stampMs(t.registration_closes_at)),
    startsAt: new Date(stampMs(t.starts_at)),
    checkinMinutes: t.checkin_minutes,
    bestOf: t.best_of.default,
    finalBestOf: t.best_of.final ?? undefined,
    groupCount: t.groups?.count ?? 4,
    groupAdvance: t.groups?.advance ?? 2,
    rules: t.rules,
    region: t.region,
    prize: t.prize ?? "",
    membersOnly: t.eligibility.members_only,
    minAccountAgeDays: t.eligibility.min_account_age_days,
    approvalRequired: t.eligibility.approval_required,
    public: t.public,
    announceChannel: t.announce_channel ?? undefined,
    participantRole: t.participant_role ?? undefined,
    championRole: t.champion_role ?? undefined,
    noShowMinutes: t.no_show_minutes,
    commentary: t.commentary?.enabled === true,
    commentators: t.commentary?.commentators ?? [],
  };
}

export type DraftProblem =
  | "name"
  | "nameLong"
  | "game"
  | "gameLong"
  | "teamSize"
  | "maxParticipants"
  | "closesBeforeOpens"
  | "startsBeforeCloses"
  | "checkin"
  | "groups"
  | "advance"
  | "groupsTooMany"
  | "rules"
  | "prize"
  | "accountAge"
  | "noShow"
  | "commentators";

/** Field → what is wrong with it (empty when the form can be sent) */
export function draftProblems(
  d: TournamentDraft,
): Partial<Record<keyof TournamentDraft, DraftProblem>> {
  const out: Partial<Record<keyof TournamentDraft, DraftProblem>> = {};
  const within = (value: number, [min, max]: readonly [number, number]) =>
    Number.isInteger(value) && value >= min && value <= max;
  if (!d.name.trim()) out.name = "name";
  else if (d.name.trim().length > LIMITS.name) out.name = "nameLong";
  if (!d.game.trim()) out.game = "game";
  else if (d.game.trim().length > LIMITS.game) out.game = "gameLong";
  if (!within(d.teamSize, LIMITS.teamSize)) out.teamSize = "teamSize";
  if (!within(d.maxParticipants, LIMITS.maxParticipants))
    out.maxParticipants = "maxParticipants";
  if (d.closesAt.getTime() <= d.opensAt.getTime())
    out.closesAt = "closesBeforeOpens";
  if (d.startsAt.getTime() < d.closesAt.getTime())
    out.startsAt = "startsBeforeCloses";
  if (d.checkinMinutes !== 0 && !within(d.checkinMinutes, LIMITS.checkin))
    out.checkinMinutes = "checkin";
  if (d.format === "GroupsKnockout") {
    if (!within(d.groupCount, LIMITS.groups)) out.groupCount = "groups";
    else if (d.groupCount * 2 > d.maxParticipants)
      out.groupCount = "groupsTooMany";
    if (!within(d.groupAdvance, LIMITS.advance)) out.groupAdvance = "advance";
  }
  if (d.rules.length > LIMITS.rules) out.rules = "rules";
  if (d.prize.length > LIMITS.prize) out.prize = "prize";
  if (!within(d.minAccountAgeDays, LIMITS.accountAge))
    out.minAccountAgeDays = "accountAge";
  if (!within(d.noShowMinutes, LIMITS.noShow)) out.noShowMinutes = "noShow";
  if (
    d.commentary &&
    (d.commentators.length < 1 || d.commentators.length > LIMITS.commentators)
  )
    out.commentators = "commentators";
  return out;
}

/** The body a create or edit sends */
export function bodyOf(d: TournamentDraft): TournamentBody {
  return {
    name: d.name.trim(),
    game_name: d.game.trim(),
    ...(d.gameIcon ? { game_icon: d.gameIcon } : {}),
    format: d.format,
    team_size: d.teamSize,
    max_participants: d.maxParticipants,
    registration_opens_at: d.opensAt.toISOString(),
    registration_closes_at: d.closesAt.toISOString(),
    starts_at: d.startsAt.toISOString(),
    checkin_minutes: d.checkinMinutes,
    best_of: {
      default: d.bestOf,
      ...(d.finalBestOf ? { final: d.finalBestOf } : {}),
    },
    ...(d.format === "GroupsKnockout"
      ? { groups: { count: d.groupCount, advance: d.groupAdvance } }
      : {}),
    rules: d.rules,
    region: d.region,
    ...(d.prize.trim() ? { prize: d.prize.trim() } : {}),
    eligibility: {
      members_only: d.membersOnly,
      min_account_age_days: d.minAccountAgeDays,
      approval_required: d.approvalRequired,
    },
    public: d.public,
    ...(d.announceChannel ? { announce_channel: d.announceChannel } : {}),
    ...(d.participantRole ? { participant_role: d.participantRole } : {}),
    ...(d.championRole ? { champion_role: d.championRole } : {}),
    no_show_minutes: d.noShowMinutes,
    commentary: {
      enabled: d.commentary,
      commentators: d.commentary ? d.commentators : [],
    },
  };
}

/** Which steps an organiser may take by hand from a status */
export function nextSteps(
  status: Tournament["status"],
  checkinMinutes: number,
): ("open" | "checkin" | "start" | "finish" | "cancel")[] {
  switch (status) {
    case "Draft":
      return ["open", "cancel"];
    case "Registration":
      return checkinMinutes
        ? ["checkin", "start", "cancel"]
        : ["start", "cancel"];
    case "CheckIn":
      return ["start", "cancel"];
    case "Running":
      return ["finish", "cancel"];
    default:
      return [];
  }
}

/** Seeding order after moving one entry (the list stays as is at an edge) */
export function moveSeed(order: string[], from: number, to: number): string[] {
  if (
    from < 0 ||
    from >= order.length ||
    to < 0 ||
    to >= order.length ||
    from === to
  )
    return order;
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Highest score a report can carry (the API's own cap) */
export const MAX_SCORE = 999;

/**
 * The scores a report can have, as the API checks them: no draw; one game
 * (best of 1) takes any score, points or goals; a longer series ends when
 * the winner has exactly the wins needed
 */
export function scoreProblem(
  bestOf: BestOf,
  a: number,
  b: number,
): "negative" | "tie" | "tooMany" | "short" | undefined {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0)
    return "negative";
  if (a > MAX_SCORE || b > MAX_SCORE) return "tooMany";
  if (a === b) return "tie";
  if (bestOf <= 1) return undefined;
  const need = Math.floor(bestOf / 2) + 1;
  if (Math.max(a, b) > need || Math.min(a, b) >= need) return "tooMany";
  if (Math.max(a, b) < need) return "short";
  return undefined;
}

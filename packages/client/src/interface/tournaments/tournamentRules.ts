import { bracketOf } from "./bracketLayout";
import {
  type BestOf,
  type Game,
  type Match,
  type MatchSlot,
  type MvpVote,
  type Participant,
  type Stamp,
  type Tournament,
  type TournamentAnswer,
  type TournamentBody,
  type TournamentFormat,
  type TournamentQuestion,
  type TournamentRegion,
  type TournamentVeto,
  type VetoAction,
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
  // the server keeps registration open through check-in (an entry made
  // then still has to check in), until registration_closes_at
  if (t.status !== "Registration" && t.status !== "CheckIn") return false;
  const closes = stampMs(t.registration_closes_at);
  return Number.isNaN(closes) || now < closes;
}

/** Open invitations a team may have besides its members (the server's cap) */
export const MAX_TEAM_INVITED = 10;

/**
 * Whether a captain can still invite: only while registration is open, and
 * a team may invite more people than it has places (the first to accept
 * get them), up to the server's cap
 */
export function canInvite(
  t: Pick<Tournament, "status" | "registration_closes_at" | "team_size">,
  entry: Pick<Participant, "members" | "invited">,
  now: number,
): boolean {
  return (
    registrationOpen(t, now) &&
    entry.members.length < t.team_size &&
    entry.invited.length < MAX_TEAM_INVITED &&
    entry.members.length + entry.invited.length < t.team_size + MAX_TEAM_INVITED
  );
}

/**
 * When the no-show wait starts: Ready, or the agreed time when that is
 * later; a league or group match with round days and no agreed time waits
 * for the end of its round's days (as the server counts it)
 */
export function noShowFrom(
  match: Pick<Match, "ready_at" | "scheduled_at"> &
    Partial<Pick<Match, "bracket" | "round">>,
  t?: Pick<Tournament, "round_days" | "starts_at">,
): number | undefined {
  const ready = stampMs(match.ready_at);
  if (Number.isNaN(ready)) return undefined;
  const scheduled = stampMs(match.scheduled_at);
  if (!Number.isNaN(scheduled)) return Math.max(ready, scheduled);
  if (t && match.bracket && schedulable(t, match as Match)) {
    const window = roundWindow(t, match.round ?? 1, match.ready_at);
    if (window) return window.until;
  }
  return ready;
}

/**
 * Whether a referee may still set a decided match's result: only while the
 * matches it fed (its winner's and its loser's next match) are undecided.
 * A match not decided yet can always be set.
 */
export function canSetResult(match: Match, matches: Match[]): boolean {
  if (match.status !== "Done") return true;
  const fed = [match.next_win?.match, match.next_lose?.match].filter(
    (id): id is string => !!id,
  );
  return fed.every((id) => {
    const next = matches.find((m) => m._id === id);
    return !next || next.status !== "Done";
  });
}

/** Entries an organiser has to approve */
export function awaitingApproval(
  t: Pick<Tournament, "eligibility">,
  participants: Participant[],
): Participant[] {
  if (!t.eligibility.approval_required) return [];
  return participants.filter((p) => p.status === "Pending" && !p.approved);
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

/**
 * Your entry: from the list, else the view's `entry` when you are on it.
 * For someone only invited, the view's entry is the inviting team: it is
 * not theirs (the invitation stays an invitation, "Leave" no longer
 * turned it down).
 */
export function ownEntry(
  participants: Participant[],
  viewEntry: Participant | null | undefined,
  me?: string,
): Participant | undefined {
  return (
    entryOf(participants, me) ??
    (me && viewEntry?.members.includes(me) ? viewEntry : undefined)
  );
}

/**
 * The list with the team that invited you added: a team that is not complete
 * yet is not in the list members see, only in your own view of the
 * tournament (`entry`), so the invitation would not show otherwise
 */
export function withInvitingTeam(
  participants: Participant[],
  viewEntry: Participant | null | undefined,
  me?: string,
): Participant[] {
  if (
    !me ||
    !viewEntry ||
    viewEntry.members.includes(me) ||
    !(
      viewEntry.invited.includes(me) ||
      (viewEntry.invited_substitutes ?? []).includes(me)
    ) ||
    participants.some((p) => p._id === viewEntry._id)
  )
    return participants;
  return [...participants, viewEntry];
}

/** The team the viewer stands by for as a substitute, if any */
export function substituteFor(
  participants: Participant[],
  me?: string,
): Participant | undefined {
  if (!me) return undefined;
  return participants.find(
    (p) => (p.substitutes ?? []).includes(me) && !p.members.includes(me),
  );
}

/**
 * Teams that asked you to be one of their substitutes (an answer while
 * the tournament is not over)
 */
export function substituteInvitesFor(
  participants: Participant[],
  me?: string,
): Participant[] {
  if (!me) return [];
  return participants.filter(
    (p) =>
      ACTIVE.includes(p.status) &&
      (p.invited_substitutes ?? []).includes(me) &&
      !p.members.includes(me),
  );
}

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

/**
 * The clock part of a countdown: "02:05:09", or "02:05" past a day, when
 * the days come before it in words (`labels.countdown`)
 */
export function clock(ms: number): string {
  const { days, hours, minutes, seconds } = countdown(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  if (days > 0) return `${two(hours)}:${two(minutes)}`;
  return `${two(hours)}:${two(minutes)}:${two(seconds)}`;
}

const TIME_PARTS = new Set(["hour", "minute", "second", "dayPeriod"]);

/** Joins formatted parts with no line break inside the time */
export function keepTimeTogether(parts: Intl.DateTimeFormatPart[]): string {
  return parts
    .map((part, i) =>
      part.type === "literal" &&
      TIME_PARTS.has(parts[i - 1]?.type) &&
      TIME_PARTS.has(parts[i + 1]?.type)
        ? part.value.replace(/\s/g, "\u00a0")
        : part.value,
    )
    .join("");
}

/** A league has no final: its table decides, so no final best-of */
export const hasFinal = (format: TournamentFormat) => format !== "RoundRobin";

// ---- the create and edit form ----

/** The form, before it becomes a body */
export type TournamentDraft = {
  name: string;
  game: string;
  gameIcon?: string;
  /** The game picked from the catalogue (its name is `game`) */
  gameRef?: Game;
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
  /** Asked at registration (up to 5) */
  questions: TournamentQuestion[];
  /** Registering means accepting the rules */
  rulesAcceptance: boolean;
  /** Map veto: on, the maps and the bans of each side */
  veto: boolean;
  vetoMaps: string[];
  vetoBans: number;
  /** League and group play: days a round lasts (0: no schedule) */
  roundDays: number;
  /** A new edition a week after each final (level 3) */
  repeatWeekly: boolean;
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
  questions: 5,
  questionLabel: 48,
  vetoMaps: [2, 15],
  vetoMap: 32,
  vetoBans: [0, 6],
  roundDays: [1, 14],
  substitutes: 2,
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
    questions: [],
    rulesAcceptance: false,
    veto: false,
    vetoMaps: [],
    vetoBans: 0,
    roundDays: 0,
    repeatWeekly: false,
  };
}

/** The form filled from a tournament, for editing */
export function draftFrom(t: Tournament): TournamentDraft {
  return {
    name: t.name,
    game: t.game.name,
    gameIcon: typeof t.game.icon === "string" ? t.game.icon : t.game.icon?._id,
    gameRef: t.game_ref ?? undefined,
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
    questions: (t.questions ?? []).map((q) => ({ ...q })),
    rulesAcceptance: t.rules_acceptance === true,
    veto: !!t.veto,
    vetoMaps: t.veto?.maps ?? [],
    vetoBans: t.veto?.bans ?? 0,
    roundDays: t.round_days ?? 0,
    repeatWeekly: t.repeat_weekly === true,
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
  | "commentators"
  | "questions"
  | "rulesAcceptance"
  | "vetoMaps"
  | "vetoBans"
  | "roundDays";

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
  if (
    d.questions.length > LIMITS.questions ||
    d.questions.some(
      (q) => !q.label.trim() || q.label.trim().length > LIMITS.questionLabel,
    )
  )
    out.questions = "questions";
  if (d.rulesAcceptance && !d.rules.trim())
    out.rulesAcceptance = "rulesAcceptance";
  if (d.veto) {
    const maps = d.vetoMaps.map((m) => m.trim()).filter(Boolean);
    const unique = new Set(maps.map((m) => m.toLowerCase()));
    const longest = Math.max(
      d.bestOf,
      hasFinal(d.format) ? (d.finalBestOf ?? 0) : 0,
    );
    if (
      maps.length < LIMITS.vetoMaps[0] ||
      maps.length > LIMITS.vetoMaps[1] ||
      unique.size !== maps.length ||
      maps.some((m) => m.length > LIMITS.vetoMap)
    )
      out.vetoMaps = "vetoMaps";
    else if (
      !within(d.vetoBans, LIMITS.vetoBans) ||
      maps.length < d.vetoBans + longest
    )
      out.vetoBans = "vetoBans";
  }
  if (
    roundsScheduled(d.format) &&
    d.roundDays !== 0 &&
    !within(d.roundDays, LIMITS.roundDays)
  )
    out.roundDays = "roundDays";
  return out;
}

/** The body a create or edit sends */
export function bodyOf(d: TournamentDraft): TournamentBody {
  return {
    name: d.name.trim(),
    game_name: d.game.trim(),
    ...(d.gameIcon ? { game_icon: d.gameIcon } : {}),
    ...(d.gameRef
      ? { game_ref: { id: d.gameRef.id, source: d.gameRef.source } }
      : {}),
    format: d.format,
    team_size: d.teamSize,
    max_participants: d.maxParticipants,
    registration_opens_at: d.opensAt.toISOString(),
    registration_closes_at: d.closesAt.toISOString(),
    starts_at: d.startsAt.toISOString(),
    checkin_minutes: d.checkinMinutes,
    best_of: {
      default: d.bestOf,
      ...(d.finalBestOf && hasFinal(d.format) ? { final: d.finalBestOf } : {}),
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
    // off: left out (the server refuses a room without commentators); an
    // edit that turns it off removes it instead
    ...(d.commentary
      ? { commentary: { enabled: true, commentators: d.commentators } }
      : {}),
    questions: d.questions.map((q) => ({
      id: q.id,
      label: q.label.trim(),
      required: q.required,
    })),
    rules_acceptance: d.rulesAcceptance,
    ...(d.veto
      ? {
          veto: {
            maps: d.vetoMaps.map((m) => m.trim()).filter(Boolean),
            bans: d.vetoBans,
          },
        }
      : {}),
    ...(roundsScheduled(d.format) && d.roundDays
      ? { round_days: d.roundDays }
      : {}),
    repeat_weekly: d.repeatWeekly,
  };
}

/** Formats whose rounds last days and whose players pick a time */
export const roundsScheduled = (format: TournamentFormat) =>
  format === "RoundRobin" || format === "GroupsKnockout";

/** A question id of its own (`q1`…), kept when the label changes */
export function newQuestionId(questions: TournamentQuestion[]): string {
  const taken = new Set(questions.map((q) => q.id));
  let n = 1;
  while (taken.has(`q${n}`)) n++;
  return `q${n}`;
}

/** Maps typed one per line (or with commas), without empty lines */
export function mapsOf(text: string): string[] {
  return text
    .split(/[\n,،]/)
    .map((m) => m.trim())
    .filter(Boolean);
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
      // the server finishes it by itself with the last result
      return ["cancel"];
    default:
      return [];
  }
}

/**
 * An order being edited, after the list changed: who is still there keeps
 * their place, newcomers go to the end
 */
export function keepOrder(order: string[], now: string[]): string[] {
  const present = new Set(now);
  const kept = order.filter((id) => present.has(id));
  const known = new Set(kept);
  return [...kept, ...now.filter((id) => !known.has(id))];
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

/** Longest answer to a registration question */
export const ANSWER_MAX = 100;

/** The answers a registration sends: filled ones, trimmed, in question order */
export function answersOf(
  questions: TournamentQuestion[],
  values: Record<string, string>,
): TournamentAnswer[] {
  return questions
    .map((q) => ({ question: q.id, value: (values[q.id] ?? "").trim() }))
    .filter((a) => a.value.length > 0)
    .map((a) => ({ ...a, value: a.value.slice(0, ANSWER_MAX) }));
}

/** Whether a registration still lacks a required answer or the rules' tick */
export function registrationMissing(
  t: Pick<Tournament, "questions" | "rules_acceptance">,
  values: Record<string, string>,
  accepted: boolean,
): boolean {
  if (t.rules_acceptance && !accepted) return true;
  return (t.questions ?? []).some(
    (q) => q.required && !(values[q.id] ?? "").trim(),
  );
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

/* ---------- the map veto (as the API's veto.rs) ---------- */

/** Maps not banned or picked yet, in the tournament's order */
export function vetoRemaining(veto: TournamentVeto, match: Match): string[] {
  const used = new Set((match.veto ?? []).map((step) => step.map));
  return veto.maps.filter((map) => !used.has(map));
}

/** The maps of the series in play order (picks, then the decider) */
export function seriesMaps(match: Match): string[] {
  return (match.veto ?? [])
    .filter((step) => step.action !== "Ban")
    .map((step) => step.map);
}

/** Whose turn it is and what they do; undefined once the veto is over */
export function vetoTurn(
  veto: TournamentVeto,
  match: Match,
): { slot: MatchSlot; action: Exclude<VetoAction, "Decider"> } | undefined {
  const steps = match.veto ?? [];
  if (
    seriesMaps(match).length >= match.best_of ||
    !vetoRemaining(veto, match).length
  )
    return undefined;
  return {
    slot: steps.length % 2 === 0 ? "a" : "b",
    action: steps.length < veto.bans ? "Ban" : "Pick",
  };
}

/* ---------- league scheduling ---------- */

/** League and group matches get a time agreed by the captains */
export function schedulable(t: Pick<Tournament, "round_days">, match: Match) {
  const kind = bracketOf(match.bracket).kind;
  return !!t.round_days && (kind === "League" || kind === "Group");
}

/**
 * The days a round is played in: from its first day to the next round's,
 * never before the match was ready (a round that opened late, for example
 * after an early start, gets its days from then), as the server counts it
 */
export function roundWindow(
  t: Pick<Tournament, "round_days" | "starts_at">,
  round: number,
  readyAt?: Stamp | null,
): { from: number; until: number } | undefined {
  if (!t.round_days) return undefined;
  const days = t.round_days * 24 * 60 * 60_000;
  const from = stampMs(t.starts_at) + days * (Math.max(1, round) - 1);
  const opened = stampMs(readyAt);
  if (Number.isNaN(opened)) return { from, until: from + days };
  return {
    from: Math.max(from, opened),
    until: Math.max(from + days, opened + days),
  };
}

/* ---------- the MVP vote ---------- */

/** Everyone who played (entries that took part to the end or went out) */
export function mvpCandidates(participants: Participant[]): string[] {
  const out = new Set<string>();
  for (const p of participants)
    if (["Registered", "CheckedIn", "Eliminated"].includes(p.status))
      for (const member of p.members) out.add(member);
  return [...out];
}

/** Whether the vote still takes votes */
export function mvpOpen(
  t: Pick<Tournament, "status" | "mvp" | "mvp_closed">,
  vote: Pick<MvpVote, "closes_at" | "mvp">,
  now: number,
): boolean {
  return (
    t.status === "Finished" &&
    !t.mvp_closed &&
    !t.mvp &&
    !vote.mvp &&
    now < stampMs(vote.closes_at)
  );
}

/** The same weekday and time as `from`, the first such moment after `now` */
export function nextWeekly(from: Stamp, now: number): Date {
  const week = 7 * 24 * 60 * 60_000;
  let at = stampMs(from);
  if (Number.isNaN(at)) at = now;
  if (at <= now) at += Math.ceil((now - at + 1) / week) * week;
  return new Date(at);
}

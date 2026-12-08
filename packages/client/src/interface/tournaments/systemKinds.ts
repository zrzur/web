/** Tournament system message kinds: pure, unit-tested */

/** The system message kinds tournaments post */
export const TOURNAMENT_KINDS = [
  "tournament_registration_open",
  "tournament_started",
  "tournament_match_result",
  "tournament_champion",
  "tournament_match_ready",
  "tournament_checkin_open",
  "tournament_checkin_reminder",
  "tournament_checkin_missed",
  "tournament_cancelled",
  "tournament_rescheduled",
  "tournament_promoted",
  "tournament_waitlisted",
  "tournament_match_disputed",
  "tournament_result_reported",
] as const;

export type TournamentKind = (typeof TOURNAMENT_KINDS)[number];

/**
 * The kind of a tournament system message the SDK does not know yet: it
 * turns them into text "<kind> is not supported."
 */
export function tournamentKindOf(content: string | undefined) {
  const kind = /^(tournament_[a-z_]+) is not supported\.$/.exec(
    content ?? "",
  )?.[1];
  return (TOURNAMENT_KINDS as readonly string[]).includes(kind ?? "")
    ? (kind as TournamentKind)
    : undefined;
}

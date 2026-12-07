import { type Tournament, stampMs } from "./tournamentApi";

/**
 * How long the commentary room has been on air, and when a free server's
 * time limit closes it (proposal 0007, "Server cost"): a free server
 * broadcasts `tournament_commentary_hours` hours a day (UTC); Level 3 (0)
 * has no limit. Only the server says when the room closes (`closes_at`,
 * shared by the server's rooms on air): the client never adds the hours to
 * `on_air_since`. Every field the server did not send leaves its part out.
 */
export type OnAir = {
  /** When this broadcast went on air (ms); undefined when the server did not say */
  since?: number;
  /** Time on air so far (ms) */
  elapsed?: number;
  /** When the time limit closes the room (ms); undefined without a limit */
  closesAt?: number;
  /** Time left before it closes (ms, never below 0) */
  left?: number;
  /** Ten minutes or less are left: the calm notice shows */
  closing: boolean;
  /** The time limit closed the room */
  ended: boolean;
  /** The server gave a closing time: the server is limited */
  limited: boolean;
};

/** The notice shows this long before the close */
export const CLOSING_NOTICE_MS = 10 * 60 * 1000;

/**
 * @param _hours `tournament_commentary_hours` of the server (kept for the
 *   callers; the time left comes from the server alone)
 * @param announced `closes_at` of a `TournamentCommentaryClosing` event (ms)
 */
export function onAirOf(
  tournament: Tournament | undefined,
  _hours: number | undefined,
  now: number,
  announced?: number,
): OnAir {
  const commentary = tournament?.commentary;
  const ended = !!commentary?.closed_at;
  const rawSince = commentary?.on_air_since
    ? stampMs(commentary.on_air_since)
    : Number.NaN;
  const since = Number.isFinite(rawSince) ? rawSince : undefined;
  const rawCloses = commentary?.closes_at
    ? stampMs(commentary.closes_at)
    : Number.NaN;
  // the event's time, else the tournament's
  const closesAt =
    announced ?? (Number.isFinite(rawCloses) ? rawCloses : undefined);
  const left = closesAt !== undefined ? Math.max(0, closesAt - now) : undefined;
  return {
    since,
    elapsed: since !== undefined ? Math.max(0, now - since) : undefined,
    closesAt,
    left,
    closing:
      !ended &&
      (announced !== undefined ||
        (left !== undefined && left <= CLOSING_NOTICE_MS)),
    ended,
    limited: Number.isFinite(rawCloses) || announced !== undefined,
  };
}

/** "1:05:09" (or "5:09" under an hour), for a running clock */
export function clockOf(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours
    ? `${hours}:${two(minutes)}:${two(seconds)}`
    : `${minutes}:${two(seconds)}`;
}

/** Whole minutes left, to the nearest (never below 1) */
export function minutesLeft(ms: number) {
  return Math.max(1, Math.round(ms / 60_000));
}

/** Whether this person may put a closed room back on air */
export function canReopen(
  tournament: Tournament | undefined,
  user: string | undefined,
  view: { organiser?: boolean; referee?: boolean },
) {
  if (!tournament || !user) return false;
  return (
    view.organiser === true ||
    view.referee === true ||
    (tournament.referees ?? []).includes(user) ||
    (tournament.commentary?.commentators ?? []).includes(user)
  );
}

/** Why a room closed */
export type ClosedReason =
  | "daily_limit"
  | "instance_busy"
  | "organiser"
  | "tournament_over";

/**
 * Why the commentary room is closed: what the server recorded
 * (`closed_reason`); else the answer of the last reopen when it said so;
 * else a server with a daily limit used its time up, and a server without
 * one (Level 3) found Zrzur's live rooms full
 */
export function closedReason(
  limited: boolean,
  lastRefusal: string | undefined,
  recorded?: string | null,
): ClosedReason {
  if (lastRefusal === "instance_busy" || lastRefusal === "daily_limit")
    return lastRefusal;
  switch (recorded) {
    case "DailyLimit":
      return "daily_limit";
    case "InstanceBusy":
      return "instance_busy";
    case "Organiser":
      return "organiser";
    case "TournamentOver":
      return "tournament_over";
  }
  return limited ? "daily_limit" : "instance_busy";
}

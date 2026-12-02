/**
 * When a call whose connection dropped joins the same room again. As on
 * Discord, a call that lost the network keeps trying while it is offline
 * and goes back into the room it was in once the network is back; leaving,
 * being removed or joining from another device is never undone.
 */

/** Waits between the first rejoin attempts after a drop */
export const REJOIN_DELAYS = [1000, 2000, 4000, 8000, 15000];

/** The wait between later attempts */
export const REJOIN_EVERY = 15000;

/**
 * How long a dropped call keeps trying before it shows Rejoin instead
 * (the network coming back after that still takes it back in, see
 * shouldRejoinWhenOnline)
 */
export const REJOIN_GIVE_UP_MS = 10 * 60 * 1000;

/** The wait before attempt `retry` (0 is the first) */
export function rejoinDelay(retry: number): number {
  return REJOIN_DELAYS[retry] ?? REJOIN_EVERY;
}

/** Whether a dropped call still tries, `since` the drop */
export function keepsTrying(since: number, now = Date.now()): boolean {
  return now - since < REJOIN_GIVE_UP_MS;
}

/**
 * LiveKit reasons for a room that ended because the connection was lost
 * (not because the user left, was removed, or joined somewhere else)
 */
const LOST_CONNECTION = new Set([
  "UNKNOWN_REASON",
  "SERVER_SHUTDOWN",
  "STATE_MISMATCH",
  "JOIN_FAILURE",
  "MIGRATION",
  "SIGNAL_CLOSE",
  "CONNECTION_TIMEOUT",
  "MEDIA_FAILURE",
]);

/**
 * Whether a room that ended with LiveKit's `reason` (its name, e.g.
 * "SIGNAL_CLOSE") should be joined again. No reason at all is a lost
 * connection too.
 */
export function lostConnection(reason: string | undefined): boolean {
  return reason === undefined || LOST_CONNECTION.has(reason);
}

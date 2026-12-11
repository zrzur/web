/**
 * Scheduled messages: the rules the app checks before asking the server
 * (which checks them again): at least a minute ahead, at most
 * {@link SCHEDULE_MAX_DAYS} days.
 */

/** How far ahead a message may be scheduled (the server's default) */
export const SCHEDULE_MAX_DAYS = 30;
/** The soonest a message may be scheduled */
export const SCHEDULE_MIN_AHEAD_MS = 60_000;

export type ScheduleProblem = "past" | "far";

/**
 * What is wrong with a time, if anything
 * @param at Chosen time
 * @param now Now
 * @param maxDays Days ahead the server allows
 */
export function scheduleProblem(
  at: Date | undefined,
  now: Date,
  maxDays = SCHEDULE_MAX_DAYS,
): ScheduleProblem | undefined {
  if (!at || Number.isNaN(at.getTime())) return "past";
  if (at.getTime() < now.getTime() + SCHEDULE_MIN_AHEAD_MS) return "past";
  if (at.getTime() > now.getTime() + maxDays * 24 * 60 * 60_000) return "far";
  return undefined;
}

export type ScheduledMessage = {
  _id: string;
  channel: string;
  send_at: number;
  created_at: number;
  content: string;
  replies?: { id: string; mention: boolean }[];
  silent: boolean;
  state: "Pending" | "Sending" | "Failed";
  /** Error code of a refused send */
  error?: string | null;
};

/**
 * The scheduled messages of one channel, soonest first
 * @param all Every scheduled message of the person
 * @param channelId Channel
 */
export function forChannel(
  all: ScheduledMessage[],
  channelId: string,
): ScheduledMessage[] {
  return all
    .filter((message) => message.channel === channelId)
    .sort((a, b) => a.send_at - b.send_at);
}

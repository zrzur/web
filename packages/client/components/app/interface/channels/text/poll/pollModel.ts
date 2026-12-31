/**
 * Polls: the rules the server applies to a new poll, and the arithmetic of
 * the results. Kept apart from the components so they can be tested alone.
 */
import type { API } from "@zrzur/sdk/solid";

/** Hours a poll may stay open: 1 h, 4 h, 8 h, 24 h, 3 days, 1 week, 2 weeks */
export const POLL_DURATIONS = [1, 4, 8, 24, 72, 168, 336] as const;
export type PollDuration = (typeof POLL_DURATIONS)[number];
/** Longest question, in characters */
export const QUESTION_MAX = 300;
/** Longest answer, in characters */
export const ANSWER_MAX = 55;
/** Fewest answers */
export const ANSWERS_MIN = 2;
/** Most answers */
export const ANSWERS_MAX = 10;

/** One answer row while the poll is written; `key` keeps the row stable */
export type DraftAnswer = { key: string; text: string; emoji?: string };

/** The parts of a poll the results read */
type Counted = { answers: { id: number; text: string; count?: number }[] };

const length = (text: string) => [...text].length;

/**
 * What still stops the poll from being sent, if anything
 * @returns "question" (empty or too long), "emoji-only" (an answer has an
 *   emoji but no words: it would vanish), "answers" (fewer than two or more
 *   than ten filled in), "answer" (one is too long) or "same" (two answers
 *   say the same thing)
 */
export function draftProblem(
  question: string,
  answers: DraftAnswer[],
): "question" | "emoji-only" | "answers" | "answer" | "same" | undefined {
  if (!question.trim() || length(question) > QUESTION_MAX) return "question";
  if (answers.some((answer) => answer.emoji && !answer.text.trim()))
    return "emoji-only";
  const filled = answers.filter((answer) => answer.text.trim());
  if (filled.length < ANSWERS_MIN || filled.length > ANSWERS_MAX)
    return "answers";
  if (filled.some((answer) => length(answer.text) > ANSWER_MAX))
    return "answer";
  const seen = new Set<string>();
  for (const answer of filled) {
    const key = answer.text.trim().toLocaleLowerCase();
    if (seen.has(key)) return "same";
    seen.add(key);
  }
  return undefined;
}

/**
 * The answers that won a closed poll: the most votes, ties included; none
 * without a vote
 */
export function pollWinners(poll: Counted): number[] {
  const most = Math.max(0, ...poll.answers.map((answer) => answer.count ?? 0));
  if (!most) return [];
  return poll.answers
    .filter((answer) => (answer.count ?? 0) === most)
    .map((answer) => answer.id);
}

/**
 * The poll as the server takes it: text trimmed, empty rows left out
 */
export function toDataPoll(
  question: string,
  answers: DraftAnswer[],
  duration: number,
  multiple: boolean,
): API.DataPoll {
  return {
    question: question.trim(),
    answers: answers
      .filter((answer) => answer.text.trim())
      .map((answer) =>
        answer.emoji
          ? { text: answer.text.trim(), emoji: answer.emoji }
          : { text: answer.text.trim() },
      ),
    duration,
    allow_multiselect: multiple,
  };
}

/**
 * The list with one item moved; a move off either end changes nothing
 */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Every vote of every answer */
export function pollTotal(poll: Counted): number {
  return poll.answers.reduce((sum, answer) => sum + (answer.count ?? 0), 0);
}

/**
 * Whole percentages per answer that add up to 100 (largest remainder), so
 * three equal answers read 33, 33 and 34 rather than 33 three times
 */
export function pollPercents(poll: Counted): number[] {
  const total = pollTotal(poll);
  if (!total) return poll.answers.map(() => 0);
  const exact = poll.answers.map(
    (answer) => ((answer.count ?? 0) * 100) / total,
  );
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((value, index) => ({ index, rest: value - floors[index] }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    floors[index]++;
    left--;
  }
  return floors;
}

/**
 * The answers chosen so far, after pressing `answer`: one at a time, or any
 * number where the poll allows it. Pressing a chosen one takes it back.
 */
export function choose(
  chosen: number[],
  answer: number,
  multiple: boolean,
): number[] {
  if (chosen.includes(answer)) return chosen.filter((id) => id !== answer);
  return multiple ? [...chosen, answer] : [answer];
}

/**
 * Whether the card shows the shares: after voting, when asked for, when the
 * poll is over, and to people who can't vote
 */
export const showsResults = (
  closed: boolean,
  voted: boolean,
  asked: boolean,
  canVote: boolean,
) => closed || voted || asked || !canVote;

/**
 * How long a poll still runs, in its largest whole unit; a minute of slack,
 * so a poll just posted for 24 hours says a day, not 23 hours
 */
export function timeLeft(
  end: string,
  now: Date,
): { unit: "day" | "hour" | "minute"; n: number } {
  const left = Math.max(0, Math.floor((+new Date(end) - +now) / 1000));
  if (left >= 86_400 - 60)
    return { unit: "day", n: Math.max(1, Math.floor((left + 60) / 86_400)) };
  if (left >= 3600 - 60)
    return { unit: "hour", n: Math.max(1, Math.floor((left + 60) / 3600)) };
  return { unit: "minute", n: Math.max(1, Math.ceil(left / 60)) };
}

/** The author ends their own open poll; Manage Messages ends anyone's */
export function canEndPoll(who: {
  author: boolean;
  manage: boolean;
  closed: boolean;
}): boolean {
  return !who.closed && (who.author || who.manage);
}

/** The part of the client this reads: the server's root config */
type ConfiguredClient =
  | { configuration?: { features?: { polls?: boolean } } | undefined }
  | null
  | undefined;

/**
 * Are polls on for this server (`features.polls_enabled`)? Only a clear yes
 * counts: unknown or missing means off.
 */
export function pollsEnabled(client: ConfiguredClient): boolean {
  return client?.configuration?.features?.polls === true;
}

/**
 * Text that stands for a poll where only text fits (reply previews), the
 * same as the server's summary: the question, then one line per answer
 * (custom emoji written `:id:`)
 */
export function pollSummary(poll: {
  question: string;
  answers: { id?: number; text: string; emoji?: string | null }[];
}): string {
  const lines = [`📊 ${poll.question}`];
  for (const answer of poll.answers) {
    const emoji = answer.emoji
      ? /^[0-9A-HJKMNP-TV-Z]{26}$/.test(answer.emoji)
        ? `:${answer.emoji}: `
        : `${answer.emoji} `
      : "";
    lines.push(`• ${emoji}${answer.text}`);
  }
  return lines.join("\n");
}

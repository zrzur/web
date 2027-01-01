/** The fixed words of activities, in the person's language */
import { msg, t } from "@lingui/core/macro";

import type { Problem } from "./store";
import type {
  ActivityKind,
  ActivityPermission,
  AppCard,
  RoomActivity,
} from "./types";

export function kindName(kind: ActivityKind) {
  switch (kind) {
    case "watch":
      return t`Watch together`;
    case "draw":
      return t`Draw and guess`;
    default:
      return t`Activities`;
  }
}

export const nameOf = (a: RoomActivity) => a.app?.name || kindName(a.kind);

export function kindLine(kind: ActivityKind) {
  return kind === "watch"
    ? t`One video for everyone`
    : t`One draws, the others guess, each in their own language.`;
}

export function permissionName(p: ActivityPermission) {
  switch (p) {
    case "voice.read":
      return t`When you are speaking`;
    case "place.read":
      return t`The names of this room and server`;
    case "presence.write":
      return t`Show on your profile that you are playing`;
    case "friends.read":
      return t`The names of your friends who allowed it too`;
  }
}

/** Sentences for what went wrong */
export function problemText(p: Problem) {
  switch (p.type) {
    case "Ended":
      return t`${(p as { name: string }).name} has ended`;
    case "Gone":
      return t`This activity is not open any more.`;
    case "Flood":
      return t`Closed: it sent far too many requests`;
    case "Silent":
    case "Broken":
      return t`The activity does not answer`;
    case "AlreadyConnected":
      return t`Another activity is already running in this room`;
    case "InvalidProperty":
    case "NotFound":
      return t`This link doesn't work here. Use a YouTube link or a video sent in a message you can read.`;
    case "FeatureDisabled":
      return t`Activities are off here`;
    case "MissingPermission":
      return t`You are not allowed to play here.`;
    case "RateLimited":
      return t`Too many tries. Try again in a minute.`;
    case "NotPrivileged":
      return t`Only the host controls what plays`;
    case "GroupTooLarge":
      return t`This activity is full.`;
    case "PayloadTooLarge":
      return t`The list is full`;
    case "FileTypeNotAllowed":
      return t`This file is not a video`;
    default:
      return t`That didn't work. Try again.`;
  }
}

/** The same for opening the activity of a bot */
export function startProblem(type: string) {
  switch (type) {
    case "NoShield":
      return t`This browser can't hide your internet address from activities. Use the desktop app, or Chrome or Edge from version 152.`;
    case "GroupTooLarge":
      return t`This activity is full.`;
    case "FeatureDisabled":
      return t`Activities are off here`;
    case "AgeRestricted":
      return t`You are not old enough for this activity.`;
    case "MissingPermission":
      return t`You are not allowed to play here.`;
    case "RateLimited":
      return t`Too many tries. Try again in a minute.`;
    case "NotFound":
      return t`This activity can't be opened here any more.`;
    case "NotConnected":
      return t`Join a voice room first, on a server that has activities switched on.`;
    case "AlreadyConnected":
      return t`Another activity is already running in this room`;
    default:
      return t`Something went wrong.`;
  }
}

const KINDS = {
  drawing: msg({ context: "activity", message: "Drawing" }),
  word: msg({ context: "activity", message: "Word games" }),
  puzzle: msg({ context: "activity", message: "Puzzles" }),
  quiz: msg({ context: "activity", message: "Quizzes" }),
  cards: msg({ context: "activity", message: "Card games" }),
  board: msg({ context: "activity", message: "Board games" }),
  action: msg({ context: "activity", message: "Action" }),
  strategy: msg({ context: "activity", message: "Strategy" }),
  sport: msg({ context: "activity", message: "Sport" }),
  music: msg({ context: "activity", message: "Music" }),
  watching: msg({ context: "activity", message: "Watching" }),
  social: msg({ context: "activity", message: "Social" }),
  other: msg({ context: "activity", message: "Something else" }),
};

const TAGS = {
  casual: msg({ context: "activity", message: "Casual" }),
  party: msg({ context: "activity", message: "Party" }),
  teams: msg({ context: "activity", message: "Teams" }),
  versus: msg({ context: "activity", message: "Against each other" }),
  co_op: msg({ context: "activity", message: "With each other" }),
  solo: msg({ context: "activity", message: "Alone" }),
  quick: msg({ context: "activity", message: "Quick" }),
  long: msg({ context: "activity", message: "Long" }),
  creative: msg({ context: "activity", message: "Creative" }),
  learning: msg({ context: "activity", message: "Learning" }),
  story: msg({ context: "activity", message: "Story" }),
  relaxing: msg({ context: "activity", message: "Relaxing" }),
};

/** In the order the list shows them */
export const KIND_ORDER = Object.keys(KINDS) as (keyof typeof KINDS)[];

const own = <T extends object>(of: T, key: string) =>
  Object.hasOwn(of, key) ? of[key as keyof T] : undefined;

export const kindWord = (word: string) => own(KINDS, word);

/** What the card says of it: its kind first, then its tags, four at most */
export function tagWords(card: Pick<AppCard, "kind" | "tags">) {
  const all = [...(card.kind && card.kind !== "other" ? [card.kind] : [])];
  for (const tag of card.tags ?? [])
    if (tag !== "other" && !all.includes(tag)) all.push(tag);
  return all.flatMap((w) => own(TAGS, w) ?? own(KINDS, w) ?? []).slice(0, 4);
}

const SHOPS: Record<string, string> = {
  steam: "Steam",
  epic: "Epic Games",
  gog: "GOG",
  itch: "itch.io",
  playstation: "PlayStation",
  xbox: "Xbox",
  nintendo: "Nintendo",
  app_store: "App Store",
  google_play: "Google Play",
};
export const shopName = (shop?: string, host?: string) =>
  own(SHOPS, shop ?? "") ?? host ?? "";

/** "2–12" */
export function peopleWord(min: number | null | undefined, max = 1) {
  const most = Math.max(1, max);
  const least = Math.min(Math.max(min ?? 1, 1), most);
  return least === most ? String(most) : `${least}–${most}`;
}

/** `1:02:03`, `2:03` */
export function clockWord(ms: number) {
  const s = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

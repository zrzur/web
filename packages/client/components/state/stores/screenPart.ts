/**
 * One part of the tall arrangement, as it is saved, and the limits around it
 * (the desktop app's `Part` in settings/screen_layout.rs, the same form).
 * The list stays flat: a part with `beside` stands in the row of the part
 * before it, `size` is its row's share of the height, `wide` its share of
 * the row's width. A layout from before has neither, so it reads as it was:
 * one part a row.
 */

/**
 * What one part shows:
 * - `here`: the place you are (the page links and the sidebar lead to); always one
 * - `place`: a place of its own, kept there (a channel of any server, a
 *   conversation, a voice room, Friends…); links inside it stay inside it
 * - `channels`: the channel list of the server you are in
 * - `members`: who is in the channel you are in
 * - `call`: the call you are in: who speaks, who is muted, your own controls
 * - `stage`: the call's shared screen, tiles and buttons
 * - `callchat`: the chat of the call you are in
 * - `mentions`: the mentions inbox
 * - `chips`: the channels in one line
 * - the rest are widgets (src/interface/screenLayout/widgets)
 */
export type PartKind =
  | "here"
  | "place"
  | "channels"
  | "members"
  | "call"
  | "stage"
  | "callchat"
  | "mentions"
  | "chips"
  | "clock"
  | "picture"
  | "shortcuts"
  | "voice"
  | "friends"
  | "chats"
  | "events";

/** Every kind */
export const PART_KINDS: PartKind[] = [
  "here",
  "place",
  "channels",
  "members",
  "call",
  "stage",
  "callchat",
  "mentions",
  "chips",
  "clock",
  "picture",
  "shortcuts",
  "voice",
  "friends",
  "chats",
  "events",
];

export type Part = {
  id: string;
  kind: PartKind;
  /** the address a `place` part shows */
  path?: string;
  /** its row's share of the height (of 100) */
  size: number;
  /** its row is folded to its bar */
  folded?: boolean;
  /** stands in the row of the part before it */
  beside?: boolean;
  /** its share of the row's width (of 100); the whole row if unset */
  wide?: number;
  /** the places of a `shortcuts` part */
  items?: string[];
  /** the kept copy a `picture` part shows (screenPictures.ts) */
  file?: string;
};

/** Fewest and most parts, most rows, most parts beside each other in one */
export const MIN_PARTS = 1;
export const MAX_PARTS = 12;
export const MAX_ROWS = 8;
export const MAX_CELLS = 4;
/** The least share (of 100) a row keeps when sizes are cleaned */
export const MIN_SHARE = 2;
/** The most places one shortcuts widget holds */
export const MAX_SHORTCUTS = 24;

let counter = 0;
/** A new id for a part (unique enough on one device) */
export const partId = () =>
  `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export const makePart = (
  kind: PartKind,
  size: number,
  path?: string,
): Part => ({
  id: partId(),
  kind,
  size,
  ...(path ? { path } : {}),
});

/** A part's share of its row's width */
export const wideOf = (part: Part) => part.wide ?? 100;

/** The name of a kept picture may only be a plain file name of ours */
export const ownFile = (name: unknown): name is string =>
  typeof name === "string" && /^(?!\.)[A-Za-z0-9.-]{1,79}$/.test(name);

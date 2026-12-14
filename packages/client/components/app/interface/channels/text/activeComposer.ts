/**
 * Which message box is "yours" right now.
 *
 * Several message boxes can be on screen at once: a channel and its thread
 * beside it, two tabs side by side (split view), the parts of Screen layout.
 * Typing, pasting, dropping a file, the keys that focus the box, a reply, a
 * mention: each goes to one box, never to all of them. That box is the one
 * you used last (clicked, focused, typed in), or the box of the part or
 * view you are working in (`data-composer-scope`).
 *
 * The same channel open twice (two parts, two tabs) shares one draft. Every
 * box of it can be written in, at once, with no step first (Maher,
 * 2026-12-14: a "Write here" bar after each change of room was in the way):
 * the box used last of that channel ({@link channelWriter}) is the one that
 * edits the draft, and the others follow it.
 */
import { createSignal } from "solid-js";

/** A message box on screen */
export type ComposerBox = {
  /** Its own key, unique per box */
  key: string;
  /** The channel it writes to (read each time: the box stays when it changes) */
  channelId: () => string;
  /** The element around the whole box (set when it is on screen) */
  root?: HTMLElement;
};

/** Marks the area a box belongs to: a part, a side of the split view */
export const COMPOSER_SCOPE = "data-composer-scope";

const [boxes, setBoxes] = createSignal<readonly ComposerBox[]>([]);
const [usedKey, setUsedKey] = createSignal<string>();
/** The box used last per channel (key) */
const [usedByChannel, setUsedByChannel] = createSignal<
  Readonly<Record<string, string>>
>({});

/** A message box appeared. Returns the function that removes it. */
export function registerComposer(box: ComposerBox): () => void {
  listen();
  setBoxes((list) => [...list.filter((b) => b.key !== box.key), box]);
  return () => {
    setBoxes((list) => list.filter((b) => b !== box));
    if (usedKey() === box.key) setUsedKey(undefined);
  };
}

/** The element around a box (its root, for "is this click in it") */
export function setComposerRoot(key: string, root: HTMLElement | undefined) {
  const box = boxes().find((b) => b.key === key);
  if (box) box.root = root;
}

/** This box was used (focused, clicked, typed in) */
export function noteComposerUse(key: string) {
  const box = boxes().find((b) => b.key === key);
  if (!box) return;
  setUsedKey(key);
  const channel = box.channelId();
  if (usedByChannel()[channel] !== key)
    setUsedByChannel((map) => ({ ...map, [channel]: key }));
}

/** The channel the page shows, from its address */
function shownChannel(): string | undefined {
  if (typeof location === "undefined") return;
  return /\/channel\/([0-9A-HJKMNP-TV-Z]{26})/.exec(location.pathname)?.[1];
}

/**
 * The box that writes for a channel: the one used last of that channel,
 * else the first that appeared. Reactive.
 */
export function channelWriter(channelId: string): string | undefined {
  const of = boxes().filter((b) => b.channelId() === channelId);
  if (of.length === 0) return;
  const used = usedByChannel()[channelId];
  return (of.find((b) => b.key === used) ?? of[0]).key;
}

/** Whether a box can write now (not the second view of a channel) */
function writes(box: ComposerBox) {
  return channelWriter(box.channelId()) === box.key;
}

/**
 * The box things go to when nothing says otherwise: the one used last,
 * else the box of the channel on the page, else the first. Reactive.
 */
export function activeComposer(): string | undefined {
  const list = boxes().filter(writes);
  const used = usedKey();
  const usedBox = used && list.find((b) => b.key === used);
  if (usedBox) return usedBox.key;
  const shown = shownChannel();
  return (list.find((b) => b.channelId() === shown) ?? list[0])?.key;
}

/**
 * The box an event in this place belongs to: the box the place is in, else
 * the box of the same part or side (the one used last there, else the first
 * that writes), else none
 */
export function composerAt(node: Node | null | undefined): string | undefined {
  if (!node) return;
  const list = boxes();
  // in a box: that box (a press in it makes it the one that writes)
  const own = list.find((b) => b.root?.contains(node));
  if (own) return own.key;
  const element = node instanceof Element ? node : node.parentElement;
  const scope = element?.closest(`[${COMPOSER_SCOPE}]`);
  if (!scope) return;
  // the innermost scope wins: a box in a nested scope is not this one's
  const inScope = list.filter(
    (b) => b.root && b.root.closest(`[${COMPOSER_SCOPE}]`) === scope,
  );
  const used = usedKey();
  return (inScope.find((b) => b.key === used) ?? inScope[0])?.key;
}

/**
 * Whether an event (a paste, a drop, a key) is for this box: the box of the
 * place it happened in, else the active box
 */
export function eventIsFor(key: string, target: EventTarget | null): boolean {
  const node = target instanceof Node ? target : null;
  const at =
    node && node !== document.body && node !== document.documentElement
      ? composerAt(node)
      : undefined;
  return (at ?? activeComposer()) === key;
}

let listening = false;
/** Clicks and focus tell which box (which part) is in use */
function listen() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  const note = (event: Event) => {
    const key = composerAt(event.target as Node | null);
    if (key) noteComposerUse(key);
  };
  document.addEventListener("pointerdown", note, true);
  document.addEventListener("focusin", note, true);
}

/** For tests: forget every box */
export function resetComposers() {
  setBoxes([]);
  setUsedKey(undefined);
  setUsedByChannel({});
}

/**
 * Whether an element is in the area in use (the part or side whose box is
 * active). With one area on screen, or none in use yet, it always is: a
 * page-wide key (Ctrl+F) then acts in the area you are working in only.
 */
export function inActiveArea(element: Element | null | undefined): boolean {
  if (!element) return false;
  const scopeOf = (el: Element | null | undefined) =>
    el?.closest(`[${COMPOSER_SCOPE}]`) ?? null;
  const own = scopeOf(element);
  if (!own) return true;
  const active = activeComposer();
  const root = boxes().find((b) => b.key === active)?.root;
  if (!root) return true;
  return scopeOf(root) === own;
}

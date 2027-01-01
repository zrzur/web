/** Carrying a part: what the hand does, with no drawing in it */
import { isWidget } from "@revolt/state/stores/screenGrid";
import type { PartKind } from "@revolt/state/stores/screenLayoutLogic";

/** A press becomes a lift after this many pixels */
export const START = 5;
/** How long the hand stays before a row opens, or before a row is shared (ms) */
export const ROW_WAIT = 60;
export const BESIDE_WAIT = 180;
/** The others finish making room before the next change (ms) */
export const REST = 200;
export const EASE = "cubic-bezier(.2,0,0,1)";

/**
 * The size a part has in the hand: a widget nearly as it is, a large part
 * as a card with its name
 */
export const inHand = (kind: PartKind, w: number, h: number) =>
  isWidget(kind)
    ? { w: Math.min(w, 440), h: Math.min(h, 240) }
    : { w: Math.min(w, 300), h: Math.min(h, 64) };

/** Where in the part the hand holds it, as a share of its size */
export const holdShare = (value: number, size: number) =>
  Math.min(Math.max(value / Math.max(size, 1), 0.05), 0.95);

import { createSignal } from "solid-js";

/**
 * What the call's "More" menu changes in the view, until the page is
 * loaded again (nothing of it reaches the others)
 */
export const [hideOwnCamera, setHideOwnCamera] = createSignal(false);
export const [hideWithoutVideo, setHideWithoutVideo] = createSignal(false);

/** The floating call card's sizes, as in the desktop app (voice/float.rs) */
export type CardSize = "small" | "medium" | "large";

export const CARD_SIZES: Record<CardSize, { width: number; height: number }> = {
  small: { width: 184, height: 92 },
  medium: { width: 256, height: 136 },
  large: { width: 300, height: 170 },
};

const SIZE_KEY = "zrzur:voice-card-size";

function savedSize(): CardSize {
  try {
    const value = localStorage.getItem(SIZE_KEY);
    if (value === "medium" || value === "large") return value;
  } catch {
    /* storage blocked: use the default */
  }
  return "small";
}

const [size, setSize] = createSignal<CardSize>(savedSize());

export { size as cardSize };

/** Choose the card's size (kept on this device) */
export function setCardSize(next: CardSize) {
  setSize(next);
  try {
    localStorage.setItem(SIZE_KEY, next);
  } catch {
    /* storage blocked: the size holds until the page is loaded again */
  }
}

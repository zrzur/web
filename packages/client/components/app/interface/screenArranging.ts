/**
 * Arranging Zrzur by hand: on or off, and what Undo goes back to. Apart from
 * the board that draws it (src/interface/screenLayout), so the settings page
 * can start it. The same as the desktop app (ui/screen_parts/arrange.rs).
 */
import { createSignal } from "solid-js";

import type { State } from "@revolt/state";
import type { Part } from "@revolt/state/stores/screenLayoutLogic";
import { sweepPictures } from "@revolt/state/stores/screenPictures";

import { tallWindow } from "./screenLayoutActive";

/** The most steps Undo goes back */
const UNDO = 30;

const [arranging, setArranging] = createSignal(false);
const [past, setPast] = createSignal<Part[][]>([]);
/** counts changes that should move, not jump (the board listens) */
const [moves, setMoves] = createSignal(0);

export { arranging, moves };
export const canUndo = () => past().length > 0;

/** The next change of places is a movement */
export const arm = () => setMoves((count) => count + 1);

/** The arranging starts, whatever shape the window has */
export function startArranging(state: State) {
  state.screenLayout.turnOnToArrange(tallWindow());
  setPast([]);
  setArranging(true);
}

export function stopArranging(state: State) {
  if (!arranging()) return;
  setArranging(false);
  setPast([]);
  void sweepPictures(state.screenLayout.picturesUsed());
}

/** What Undo goes back to (kept only while arranging) */
export function remember(parts: Part[]) {
  if (arranging()) setPast((list) => [...list.slice(1 - UNDO), parts]);
}

export const forgetPast = () => setPast([]);

/** A change of the parts: it moves, and while arranging it can be undone */
export function commitParts(state: State, next: Part[]) {
  const now = state.screenLayout.parts;
  if (next === now) return;
  remember(now);
  arm();
  state.screenLayout.setParts(next);
}

export function undo(state: State) {
  const before = past().at(-1);
  if (!before) return;
  setPast((list) => list.slice(0, -1));
  arm();
  state.screenLayout.setParts(before);
}

import { type Accessor, createEffect, createSignal, onCleanup } from "solid-js";

/** The row stays this long after the pointer stops */
export const ROW_IDLE = 2500;

/**
 * A shared screen in focus keeps the picture clear: the row under it shows
 * while the pointer moves over the call and fades out when it rests, as in
 * the desktop app. Off (`active` false) the row always shows.
 */
export function createRowFade(active: Accessor<boolean>) {
  const [moving, setMoving] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** The pointer moved over the call, or the keyboard reached the row */
  const touch = () => {
    if (!active()) return;
    setMoving(true);
    clearTimeout(timer);
    timer = setTimeout(() => setMoving(false), ROW_IDLE);
  };

  createEffect(() => {
    if (active()) return;
    clearTimeout(timer);
    setMoving(false);
  });
  onCleanup(() => clearTimeout(timer));

  return { touch, shown: () => !active() || moving() };
}

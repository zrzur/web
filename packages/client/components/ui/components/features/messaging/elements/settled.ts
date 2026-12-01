import {
  type Accessor,
  createEffect,
  createSignal,
  on,
  untrack,
} from "solid-js";

import { saveData } from "@revolt/common/lib/saveData";

import { READY_WAIT_MS, readyPictures } from "./messagePictures";

/**
 * What a message shows, changed only once its new pictures are ready.
 *
 * An edited message (a bot's board after a move, a letter filled in) keeps
 * showing its previous pictures until every new one is fetched and decoded
 * (at most `wait` ms), then shows the edit whole: no empty box in between.
 * Nothing waits when no picture changed, or while saving data (pictures
 * wait for a tap there anyway).
 * @param source What the message shows now
 * @param urls Addresses of the pictures in it
 */
export function createSettled<T>(
  source: () => T,
  urls: (value: T) => string[],
  wait = READY_WAIT_MS,
): Accessor<T> {
  const [shown, setShown] = createSignal<T>(untrack(source), {
    equals: false,
  });
  let had = new Set(untrack(() => urls(shown())));
  let turn = 0;

  createEffect(
    on(
      source,
      (next) => {
        const mine = ++turn;
        const now = urls(next);
        const fresh = saveData() ? [] : now.filter((url) => !had.has(url));
        const show = () => {
          if (mine !== turn) return; // a later edit took over
          had = new Set(now);
          setShown(() => next);
        };
        if (!fresh.length) show();
        else readyPictures(fresh, wait).then(show);
      },
      { defer: true },
    ),
  );

  return shown;
}

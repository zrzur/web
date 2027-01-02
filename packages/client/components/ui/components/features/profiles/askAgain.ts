import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

/**
 * How long after the first, second … failure a design's picture is asked for
 * again. A busy server or a line gone for a moment used to leave the
 * browser's broken-picture box round a face until the page was reloaded.
 */
export const ASK_AGAIN = [2_000, 6_000, 20_000, 60_000];

/**
 * The wait after so many failures, undefined when it is enough. Each picture
 * gets its own moment, up to half as long again: a list of them refused
 * together would crowd the server together once more.
 */
export function askAgainAfter(tries: number) {
  const wait = ASK_AGAIN[tries];
  return wait && wait * (1 + Math.random() / 2);
}

/**
 * A picture that is shown only once it is in, and asked for again when it
 * fails. Mount the `<img>` under `key()` (a new key is a new request).
 */
export function createAskAgain(address: () => string | undefined) {
  // a memo: news about the person (their status) with the same picture must
  // not count as a new one, or it would stay hidden with nothing to load
  const url = createMemo(address);
  const [tries, setTries] = createSignal(0);
  const [loaded, setLoaded] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    on(
      url,
      () => {
        clearTimeout(timer);
        setTries(0);
        setLoaded(false);
      },
      { defer: true },
    ),
  );
  onCleanup(() => clearTimeout(timer));
  return {
    key: () => (url() ? `${tries()} ${url()}` : undefined),
    loaded,
    onLoad: () => setLoaded(true),
    onError: () => {
      setLoaded(false);
      const wait = askAgainAfter(tries());
      clearTimeout(timer);
      if (wait) timer = setTimeout(() => setTries((n) => n + 1), wait);
    },
  };
}

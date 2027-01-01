/**
 * How much a page may say: judged before a message is read at all. Too fast
 * or too long is left out; far too much closes the page.
 */

/** Longest message of a page, in letters */
export const MAX_MESSAGE = 64 << 10;
const BURST = 150;
const PER_SECOND = 50;
/** This many too many in one session: the page is closed */
export const FLOOD = 2000;

export type Verdict = "taken" | "left" | "flood" | "shut";

export class Gate {
  #tokens = BURST;
  #last: number;
  #over = 0;
  #shut = false;

  constructor(private readonly now: () => number) {
    this.#last = now();
  }

  /** "flood" is said once; nothing comes in any more after it */
  pass(length: number): Verdict {
    if (this.#shut) return "shut";
    const now = this.now();
    this.#tokens = Math.min(
      BURST,
      this.#tokens + (Math.max(0, now - this.#last) / 1000) * PER_SECOND,
    );
    this.#last = now;
    if (this.#tokens < 1 || length > MAX_MESSAGE) {
      // a huge one costs as much as many
      this.#over += 1 + Math.min(Math.floor(length / MAX_MESSAGE), FLOOD / 4);
      if (this.#over <= FLOOD) return "left";
      this.#shut = true;
      return "flood";
    }
    this.#tokens -= 1;
    return "taken";
  }
}

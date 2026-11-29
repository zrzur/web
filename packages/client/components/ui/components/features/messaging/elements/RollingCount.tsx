import {
  For,
  Show,
  createEffect,
  createSignal,
  on,
  onMount,
  untrack,
} from "solid-js";

import { styled } from "styled-system/jsx";

/** The owner asked for the count to move when it changes (2026-11-29) */
const ROLL_MS = 260;
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

const stillScreen = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Run an animation where the browser can, and the person wants motion */
function play(element: HTMLElement, frames: Keyframe[], duration: number) {
  if (typeof element.animate !== "function" || stillScreen()) return;
  element.animate(frames, { duration, easing: EASE, fill: "both" });
}

type Change = { now: string; was: string; up?: boolean };

/**
 * A number that rolls to its new value: going up, the old digits leave
 * upward and the new ones come in from below; going down, the other way.
 * Only digits that changed move (9 to 10 rolls both, 10 to 11 only the last).
 */
export function RollingCount(props: { value: number }) {
  let previous = untrack(() => props.value);
  const [change, setChange] = createSignal<Change>({
    now: String(previous),
    was: String(previous),
  });

  createEffect(
    on(
      () => props.value,
      (value) => {
        if (value === previous) return;
        setChange({
          now: String(value),
          was: String(previous),
          up: value > previous,
        });
        previous = value;
      },
      { defer: true },
    ),
  );

  return (
    <Count data-rolling-count>
      {/* keyed: every change draws the digits anew, so they move again */}
      <Show when={change()} keyed>
        {(current) => {
          const width = Math.max(current.now.length, current.was.length);
          const now = current.now.padStart(width, " ");
          const was = current.was.padStart(width, " ");
          return (
            <For each={[...now]}>
              {(digit, index) => (
                <RollDigit digit={digit} old={was[index()]} up={current.up} />
              )}
            </For>
          );
        }}
      </Show>
    </Count>
  );
}

function RollDigit(props: { digit: string; old: string; up?: boolean }) {
  // each change draws its digits anew, so they read their values once;
  // untouched digits, and the first paint, stand still
  const { digit, old, up } = untrack(() => ({ ...props }));
  const moving = up !== undefined && digit !== old;
  const away = up ? "-100%" : "100%";
  const from = up ? "100%" : "-100%";
  let leaving: HTMLSpanElement | undefined;
  let arriving: HTMLSpanElement | undefined;

  onMount(() => {
    if (!moving) return;
    if (leaving)
      play(
        leaving,
        [
          { transform: "none", opacity: 1 },
          { transform: `translateY(${away})`, opacity: 0 },
        ],
        ROLL_MS,
      );
    if (arriving)
      play(
        arriving,
        [
          { transform: `translateY(${from})`, opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        ROLL_MS,
      );
  });

  return (
    <Digit data-gone={digit === " " || undefined}>
      <Show when={moving && old !== " "}>
        <Face ref={leaving} aria-hidden="true" data-leaving>
          {old}
        </Face>
      </Show>
      <Show when={digit !== " "}>
        <Face ref={arriving}>{digit}</Face>
      </Show>
    </Digit>
  );
}

/** A small pop for the emoji when you react yourself */
export function bounceEmoji(element: HTMLElement | undefined) {
  if (!element) return;
  play(
    element,
    [
      { transform: "scale(1) rotate(0deg)" },
      { transform: "scale(1.3) rotate(-8deg)", offset: 0.35 },
      { transform: "scale(0.95) rotate(3deg)", offset: 0.7 },
      { transform: "scale(1) rotate(0deg)" },
    ],
    380,
  );
}

const Count = styled("span", {
  base: {
    display: "inline-flex",
    minWidth: "1ch",
    height: "18px",
    // the rolling digits are cut at the line, as on a counter
    overflow: "hidden",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    justifyContent: "center",
  },
});

const Digit = styled("span", {
  base: {
    position: "relative",
    display: "inline-block",
    // tabular digits are all one "0" wide
    width: "1ch",
    height: "18px",
    "&[data-gone]": { width: 0 },
  },
});

const Face = styled("span", {
  base: {
    position: "absolute",
    insetBlock: 0,
    insetInlineStart: 0,
    width: "1ch",
    textAlign: "center",
  },
});

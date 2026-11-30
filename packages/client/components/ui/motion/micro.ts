/**
 * Small one-off movements on a single element (a count rolling, an emoji
 * popping, the send arrow flying), played with the Web Animations API. They
 * stay still when Animations are off, where the person asked for less
 * motion, and where the browser can't animate.
 */
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

const stillScreen = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Whether the app's Animations setting lets small movements play. The
 * Motion store binds it; until then (and in tests) only the device decides.
 */
let allowed: () => boolean = () => true;

export function bindMicroMotion(check: () => boolean) {
  allowed = check;
}

export function playMicro(
  element: Element | undefined,
  frames: Keyframe[],
  duration: number,
  easing = EASE,
) {
  if (
    !element ||
    typeof element.animate !== "function" ||
    stillScreen() ||
    !allowed()
  )
    return;
  element.animate(frames, { duration, easing, fill: "both" });
}

/** Whether the element sits in right-to-left text (Arabic) */
const rightToLeft = (element: Element) =>
  typeof getComputedStyle === "function" &&
  getComputedStyle(element).direction === "rtl";

/**
 * The send arrow flies off the way it points and comes back. In Arabic the
 * arrow points left, so it flies left. Played on a wrapper: the icon itself
 * is mirrored with a transform that an animation would undo.
 */
export function flySend(element: Element | undefined) {
  if (!element) return;
  const x = rightToLeft(element) ? -5 : 5;
  playMicro(
    element,
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${x}px, -5px)`, opacity: 0, offset: 0.4 },
      { transform: `translate(${-x}px, 5px)`, opacity: 0, offset: 0.41 },
      { transform: "none", opacity: 1 },
    ],
    280,
    "cubic-bezier(0.2, 0, 0, 1)",
  );
}

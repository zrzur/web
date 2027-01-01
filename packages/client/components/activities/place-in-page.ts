/**
 * Where the running activity is drawn. Its frame may never move in the
 * document (a frame that moves loads anew), so it stands once in a layer of
 * its own (ActivityLayer.tsx) and lies over the place a screen keeps for it.
 */
import { createRoot, createSignal } from "solid-js";

const [slots, setSlots] = createRoot(() => createSignal<HTMLElement[]>([]));
const [wide, setWide] = createRoot(() => createSignal(false));

/** The place shown last counts */
export const slot = () => slots().at(-1);

/** A screen shows the activity here, until the returned function is called */
export function keepPlace(el: HTMLElement) {
  setSlots((all) => [...all.filter((x) => x !== el), el]);
  return () => void setSlots((all) => all.filter((x) => x !== el));
}

/** On the whole screen */
export const wholeScreen = wide;

export async function toggleWholeScreen() {
  const floor = document.getElementById("floating");
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => undefined);
    return;
  }
  try {
    await floor?.requestFullscreen();
    setWide(!!document.fullscreenElement);
  } catch {
    // not on this device (iPhone): it stays where it is
  }
}

export const canWholeScreen = () => !!document.fullscreenEnabled;
export const wholeScreenEnded = () => void setWide(false);

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Is something of the app drawn over the middle of the place (a drawer on a
 * phone, say)? Then the frame steps aside: it lies above the page's own
 * layers and would cover them.
 */
export function isCovered(place: HTMLElement, layer: HTMLElement, r: Rect) {
  const points = [
    [0.5, 0.5],
    [0.1, 0.1],
    [0.9, 0.9],
  ];
  return points.some(([x, y]) => {
    const under = document
      .elementsFromPoint(r.x + r.width * x, r.y + r.height * y)
      .filter((el) => !layer.contains(el) && el.id !== "floating");
    // what lies above the layer itself needs nothing
    const first = under[0];
    return (
      !!first &&
      !place.contains(first) &&
      !first.contains(place) &&
      !document.getElementById("floating")?.contains(first)
    );
  });
}

import { For, createMemo, createSignal } from "solid-js";

import { isTagColour, serverTagBadgeOf } from "@revolt/client/serverTags";

import { BADGE_NATURAL_COLOURS } from "./serverTagColours";

/**
 * The drawings (70 KB) come with the first badge somebody sees; until then
 * the badge keeps its empty place.
 */
const [drawings, setDrawings] =
  createSignal<typeof import("./serverTagPixels").PIXEL_BADGES>();
let asked: Promise<void> | undefined;

/** Fetch the drawings once; a failed try is made again by the next badge */
export const loadBadgeDrawings = () =>
  (asked ??= import("./serverTagPixels").then(
    (m) => void setDrawings(() => m.PIXEL_BADGES),
    () => void (asked = undefined),
  ));

/** The outline around every badge */
const OUTLINE = "#140f1c";

/** `#rrggbb` moved towards another colour by `amount` (0–1) */
function mix(from: string, to: string, amount: number) {
  const channel = (hex: string, at: number) =>
    parseInt(hex.slice(at, at + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((at) =>
        Math.round(
          channel(from, at) + (channel(to, at) - channel(from, at)) * amount,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** A badge's own colour, the colour a server has not chosen yet */
export const naturalBadgeColour = (name?: string | null) =>
  BADGE_NATURAL_COLOURS[serverTagBadgeOf(name)];

/**
 * A server tag's badge (proposal 0025): a 16 × 16 pixel drawing, like
 * Discord's tag badges. Its body takes the tag's colour (a light and a dark
 * tone are worked out from it); eyes, gold, petals and the outline keep
 * their own. Without a colour the badge has its own (a green leaf, an
 * orange flame). Sizes that are whole multiples of 16 stay sharpest.
 */
export function ServerTagBadge(props: {
  name?: string | null;
  /** `#rrggbb`; else the badge's own colour */
  colour?: string | null;
  size?: number;
  class?: string;
}) {
  const name = () => serverTagBadgeOf(props.name);
  void loadBadgeDrawings();

  const rects = createMemo(() => {
    const main = isTagColour(props.colour)
      ? props.colour.toLowerCase()
      : BADGE_NATURAL_COLOURS[name()];
    const paint: Record<string, string> = {
      m0: mix(main, "#ffffff", 0.42),
      m1: main,
      m2: mix(main, "#000000", 0.38),
      o: OUTLINE,
    };
    const drawn = drawings()?.[name()];
    return (drawn?.split(";") ?? []).map((run) => {
      const [y, x, width, key] = run.split(",");
      return { y, x, width, fill: paint[key] ?? key };
    });
  });

  return (
    <svg
      class={props.class}
      width={props.size ?? 16}
      height={props.size ?? 16}
      viewBox="0 0 16 16"
      shape-rendering="crispEdges"
      aria-hidden="true"
      data-server-tag-badge={name()}
    >
      <For each={rects()}>
        {(rect) => (
          <rect
            x={rect.x}
            y={rect.y}
            width={rect.width}
            height="1"
            fill={rect.fill}
          />
        )}
      </For>
    </svg>
  );
}

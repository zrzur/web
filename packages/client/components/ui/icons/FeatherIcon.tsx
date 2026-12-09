import { Show } from "solid-js";

import { DrawnFeather } from "./DrawnFeather";

/** The outline of Zrzur's drawn quill (the Plus badge art), vane, 24x24 */
export const FEATHER_VANE =
  "M7.5 16.5C6.4 10.2 11 4.6 20.5 3.5C20.1 7.6 18.7 10.6 16.6 12.6L14.4 12.3L15 14C12.7 15.7 10.2 16.6 7.5 16.5Z";
/** Its shaft */
export const FEATHER_SHAFT = "M3.5 20.5L7.5 16.5Q12.5 11.6 17 7";

/**
 * Feather: one shape everywhere in the app, Zrzur's drawn feather (the one
 * in the Plus badges).
 *
 * - `color`: the drawn feather itself, in colour
 * - `plain`: its silhouette in one colour (currentColor), for buttons and
 *   small labels
 * - `dim`: the silhouette, muted, for levels not reached yet
 */
export function FeatherIcon(props: {
  size?: number;
  tone?: "color" | "plain" | "dim";
}) {
  const size = () => props.size ?? 20;
  const tone = () => props.tone ?? "color";

  return (
    <Show when={tone() !== "color"} fallback={<GoldFeather size={size()} />}>
      <svg
        width={size()}
        height={size()}
        viewBox="0 0 24 24"
        aria-hidden="true"
        style={{ "flex-shrink": 0, overflow: "visible" }}
      >
        <g
          fill={tone() === "dim" ? "var(--z-fg-muted)" : "currentColor"}
          stroke={tone() === "dim" ? "var(--z-fg-muted)" : "currentColor"}
          stroke-linecap="round"
          stroke-linejoin="round"
          opacity={tone() === "dim" ? 0.55 : 1}
        >
          <path d={FEATHER_VANE} stroke-width="0.6" />
          <path d={FEATHER_SHAFT} fill="none" stroke-width="1.4" />
        </g>
        {/* the shaft shows through the vane as a fine light line */}
        <path
          d={FEATHER_SHAFT}
          fill="none"
          stroke="var(--z-feather-cut, rgb(0 0 0 / 35%))"
          stroke-width="0.7"
          stroke-linecap="round"
        />
      </svg>
    </Show>
  );
}

/**
 * The Feather in colour: our own drawn feather (the gold one of the Plus
 * badges, `plus_24m`), the currency that raises servers and teams (owner,
 * 2026-12-10: "use our ready-made feathers, not a lightning bolt"). Cropped
 * to the feather, so it fills its box at any size.
 */
export function GoldFeather(props: { size?: number }) {
  return <DrawnFeather tone="gold" size={props.size ?? 20} crop />;
}

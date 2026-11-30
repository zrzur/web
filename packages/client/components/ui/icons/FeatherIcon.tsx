import { Show } from "solid-js";

import { DrawnFeather } from "./DrawnFeather";

/** The outline of Zrzur's drawn feather (the Plus badge art), 24x24 */
export const FEATHER_VANE =
  "M6.44 18.73L7.99 17.95L10.1 17.19L13.19 14.8L13.03 14.54L11.8 13.67L11.58 13.38L14.26 13.83L16.34 11.63L16.73 11.16L16.73 10.94L14.91 9.32L17.48 9.96L17.71 9.85L19.27 7.34L20.41 4.87L20.83 3.16L20.81 2.55L20.55 2.08L20.18 1.82L19.63 1.75L18.61 1.87L17.42 2.18L15.2 3.12L12.95 4.45L11.44 5.6L10.06 6.87L10.09 7.35L10.52 8.88L10.47 9.21L8.96 8.08L7.83 9.59L6.97 10.99L6.05 12.92L5.5 14.52L5.51 18.27Z";
/** Its quill and shaft */
export const FEATHER_SHAFT = "M5.39 19.52L3.16 22.25M5.39 19.52Q9.94 10.42 19.35 3.38";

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
    <Show
      when={tone() !== "color"}
      fallback={<DrawnFeather tone="crimson" size={size()} />}
    >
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

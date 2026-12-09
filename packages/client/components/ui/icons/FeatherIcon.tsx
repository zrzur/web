import { Show, createUniqueId } from "solid-js";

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
 * The Feather in colour: Zrzur's quill (the outline above) in warm gold,
 * the currency that raises servers and teams (owner, 2026-12-10: "our
 * feather, not a lightning bolt, in the best quality and a colour that
 * looks great"). Cropped to the quill, so it fills its box at any size;
 * the stem below, a fine light rachis on the vane, a soft sheen and a few
 * barbs. Decorative: hidden from screen readers.
 */
export function GoldFeather(props: { size?: number }) {
  const id = `gf${createUniqueId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const size = () => props.size ?? 20;
  return (
    <svg
      width={size()}
      height={size()}
      viewBox="2.6 2.6 18.8 18.8"
      aria-hidden="true"
      data-gold-feather=""
      style={{ "flex-shrink": 0, overflow: "visible" }}
    >
      <defs>
        <linearGradient
          id={`${id}v`}
          x1="20.5"
          y1="3.5"
          x2="7.5"
          y2="16.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stop-color="#FFF6CC" />
          <stop offset="0.3" stop-color="#FFD24D" />
          <stop offset="0.7" stop-color="#FBAA1F" />
          <stop offset="1" stop-color="#E8590C" />
        </linearGradient>
        <linearGradient
          id={`${id}s`}
          x1="10"
          y1="7"
          x2="13"
          y2="12"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stop-color="#fff" stop-opacity="0.7" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g stroke-linecap="round" stroke-linejoin="round">
        {/* the stem, with a dark edge so it reads on light and dark */}
        <path d="M3.6 20.4L8.4 15.6" stroke="#7C2D12" stroke-width="1.7" />
        <path d="M3.6 20.4L8.4 15.6" stroke="#9A3412" stroke-width="0.9" />
        <path
          d={FEATHER_VANE}
          fill={`url(#${id}v)`}
          stroke="#7C2D12"
          stroke-width="0.5"
        />
        <path
          d="M8.6 14.9C8.4 10.9 11.6 7 17.9 5.4C14 7.6 11.1 10.4 8.6 14.9Z"
          fill={`url(#${id}s)`}
        />
        <path
          d="M8.4 15.6Q12.6 11.4 17.4 6.6"
          fill="none"
          stroke="#FFFBEA"
          stroke-opacity="0.9"
          stroke-width="0.55"
        />
        <path
          d="M11.6 12.4l-.7-2.1M13.7 10.4l-.4-2.3M15.6 8.5l-.2-2.1M12.5 13.4l2 .3M10.2 15l1.8.2"
          fill="none"
          stroke="#7C2D12"
          stroke-opacity="0.28"
          stroke-width="0.3"
        />
      </g>
    </svg>
  );
}

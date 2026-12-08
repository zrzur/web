import { Show, createUniqueId } from "solid-js";

import {
  type TeamCrest as Crest,
  type TeamCrestColour,
  type TeamCrestShape,
  crestOf,
} from "@revolt/client/teams";

import { BADGE_CUTS, BADGE_PATHS, BADGE_STROKES } from "./TeamBadge";

/**
 * A team's ready-made crest (no upload): one of the shapes, one of the
 * badge symbols and one of the colours, drawn as a polished emblem on a 64
 * grid: a two-tone fill, an inner rim, a soft light at the top and the
 * symbol with a shadow under it. The same crest looks the same everywhere.
 */

/** The outline of each shape on the 64 grid */
export const CREST_SHAPES: Record<TeamCrestShape, string> = {
  shield:
    "M32 3.5 55 11v17.5C55 43.4 45.6 54.6 32 60.5 18.4 54.6 9 43.4 9 28.5V11z",
  round: "M32 3a29 29 0 1 1 0 58 29 29 0 0 1 0-58z",
  hexagon:
    "M28.5 4.4a7 7 0 0 1 7 0l18.6 10.7a7 7 0 0 1 3.5 6.1v21.6a7 7 0 0 1-3.5 6.1L35.5 59.6a7 7 0 0 1-7 0L9.9 48.9a7 7 0 0 1-3.5-6.1V21.2a7 7 0 0 1 3.5-6.1z",
  diamond:
    "M28.1 4.6a5.5 5.5 0 0 1 7.8 0l23.5 23.5a5.5 5.5 0 0 1 0 7.8L35.9 59.4a5.5 5.5 0 0 1-7.8 0L4.6 35.9a5.5 5.5 0 0 1 0-7.8z",
  badge:
    "M17 4h30a13 13 0 0 1 13 13v30a13 13 0 0 1-13 13H17A13 13 0 0 1 4 47V17A13 13 0 0 1 17 4z",
  pennant: "M12 4h40a3 3 0 0 1 3 3v36.5L32 60.5 9 43.5V7a3 3 0 0 1 3-3z",
};

/** Where the symbol sits in each shape (its centre), and how large */
const SYMBOL: Record<TeamCrestShape, { y: number; scale: number }> = {
  shield: { y: 29, scale: 1.15 },
  round: { y: 32, scale: 1.25 },
  hexagon: { y: 32, scale: 1.2 },
  diamond: { y: 32, scale: 1.05 },
  badge: { y: 32, scale: 1.3 },
  pennant: { y: 28, scale: 1.15 },
};

/** Each colour: light and deep stops, and the ink of the symbol */
export const CREST_COLOURS: Record<
  TeamCrestColour,
  { light: string; deep: string; ink: string }
> = {
  raspberry: { light: "#ff5c8d", deep: "#a3124a", ink: "#ffffff" },
  ember: { light: "#ff8a4c", deep: "#b3330c", ink: "#ffffff" },
  gold: { light: "#ffd766", deep: "#c27b06", ink: "#4a2a00" },
  lime: { light: "#b8ea6a", deep: "#4c8a12", ink: "#1f3a04" },
  emerald: { light: "#4fe0a0", deep: "#0c7349", ink: "#ffffff" },
  teal: { light: "#48dccd", deep: "#0a7271", ink: "#ffffff" },
  sky: { light: "#6fd0ff", deep: "#1567bf", ink: "#ffffff" },
  cobalt: { light: "#7d98ff", deep: "#2536a8", ink: "#ffffff" },
  violet: { light: "#b38cff", deep: "#5226b3", ink: "#ffffff" },
  rose: { light: "#ffa3c4", deep: "#bd3a72", ink: "#ffffff" },
  slate: { light: "#9fadc2", deep: "#364152", ink: "#ffffff" },
  night: { light: "#4b5175", deep: "#12142a", ink: "#ffd766" },
};

export function TeamCrest(props: {
  crest: Crest;
  size: number;
  /** Words for a crest that stands alone; otherwise it is decoration */
  label?: string;
  class?: string;
}) {
  const id = createUniqueId();
  const crest = () => crestOf(props.crest)!;
  const tone = () => CREST_COLOURS[crest().colour];
  const outline = () => CREST_SHAPES[crest().shape];
  const place = () => SYMBOL[crest().shape];
  // the 24 grid of the symbol, centred on its place in the 64 grid
  const symbolAt = () =>
    `translate(${32 - 12 * place().scale} ${place().y - 12 * place().scale}) scale(${place().scale})`;

  return (
    <svg
      class={props.class}
      width={props.size}
      height={props.size}
      viewBox="0 0 64 64"
      role={props.label ? "img" : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : "true"}
      data-team-crest={`${crest().shape}:${crest().symbol}:${crest().colour}`}
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stop-color={tone().light} />
          <stop offset="1" stop-color={tone().deep} />
        </linearGradient>
        <radialGradient id={`${id}-light`} cx="0.3" cy="0.05" r="0.75">
          <stop offset="0" stop-color="#fff" stop-opacity="0.45" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <path d={outline()} />
        </clipPath>
        <filter
          id={`${id}-shadow`}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feDropShadow
            dx="0"
            dy="0.8"
            stdDeviation="0.7"
            flood-color="#000"
            flood-opacity="0.35"
          />
        </filter>
      </defs>
      <path d={outline()} fill={`url(#${id}-fill)`} />
      <g clip-path={`url(#${id}-clip)`}>
        <rect width="64" height="64" fill={`url(#${id}-light)`} />
        {/* a darker floor, so the shape has weight */}
        <path
          d="M0 46c12 6 24 8 32 8s20-2 32-8v18H0z"
          fill="#000"
          opacity="0.14"
        />
      </g>
      {/* the inner rim */}
      <path
        d={outline()}
        fill="none"
        stroke="#fff"
        stroke-opacity="0.28"
        stroke-width="1.6"
        transform="translate(32 32) scale(0.86) translate(-32 -32)"
        vector-effect="non-scaling-stroke"
      />
      {/* the outer edge */}
      <path
        d={outline()}
        fill="none"
        stroke="#000"
        stroke-opacity="0.28"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
      />
      <g transform={symbolAt()} fill={tone().ink} filter={`url(#${id}-shadow)`}>
        <path d={BADGE_PATHS[crest().symbol]} fill-rule="evenodd" />
        <Show when={BADGE_CUTS[crest().symbol]}>
          {(cut) => (
            <path
              d={cut()}
              fill="none"
              stroke={tone().deep}
              stroke-opacity="0.6"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          )}
        </Show>
        <Show when={BADGE_STROKES[crest().symbol]}>
          {(line) => (
            <path
              d={line()}
              fill="none"
              stroke={tone().ink}
              stroke-width="1.8"
              stroke-linecap="round"
            />
          )}
        </Show>
      </g>
    </svg>
  );
}

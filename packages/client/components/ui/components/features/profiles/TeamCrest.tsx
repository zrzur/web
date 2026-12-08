import { For, Show } from "solid-js";

import {
  type TeamCrest as Crest,
  type TeamCrestColour,
  type TeamCrestShape,
  crestOf,
} from "@revolt/client/teams";

import { BADGE_CUTS, BADGE_PATHS, BADGE_STROKES } from "./TeamBadge";
import { CREST_EMBLEMS } from "./crestArt";

/**
 * A team's ready-made crest (no upload), drawn flat on a 64 grid: a frame
 * (shield, blade, royal, winged, roundel…) in one plain colour, and on it a
 * plain glyph in a second colour: a drawn emblem or one of the badge
 * symbols. Two colours at most; no rim, gradient, glass or shadow. The same
 * crest looks the same everywhere.
 */

/** A star of `points` tips between two radii, centred on the grid */
const star = (points: number, outer: number, inner: number, cy = 32) =>
  "M" +
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points - Math.PI / 2;
    return `${+(32 + r * Math.cos(a)).toFixed(2)} ${+(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join("L") +
  "Z";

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
  blade:
    "M32 2.5 41 7.5H58.5L56 31C54 45.5 45 54.5 32 61.5 19 54.5 10 45.5 8 31L5.5 7.5H23z",
  royal:
    "M7.5 15.5 15.5 5 24 12 32 2.5 40 12 48.5 5 56.5 15.5V31C56.5 45.5 46.5 55.5 32 61.5 17.5 55.5 7.5 45.5 7.5 31z",
  winged:
    "M32 7C41.5 7 47.5 12.5 50 18.5L62.5 12 58.5 23.5 63.5 28 56.5 33.5 58.5 40 50.5 41.5C47.5 51.5 40.5 57.5 32 57.5S16.5 51.5 13.5 41.5L5.5 40 7.5 33.5.5 28 5.5 23.5 1.5 12 14 18.5C16.5 12.5 22.5 7 32 7z",
  roundel: "M32 2.5a29.5 29.5 0 1 1 0 59 29.5 29.5 0 0 1 0-59z",
  star: star(8, 30.5, 24.5),
  chevron: "M9 5.5h46a2 2 0 0 1 2 2V41L32 61.5 7 41V7.5a2 2 0 0 1 2-2z",
};

/** Where the emblem sits in each shape (its centre), and how large */
const PLACE: Record<TeamCrestShape, { y: number; scale: number }> = {
  shield: { y: 30, scale: 1 },
  round: { y: 32, scale: 1 },
  hexagon: { y: 32, scale: 0.98 },
  diamond: { y: 32, scale: 0.86 },
  badge: { y: 32, scale: 1.04 },
  pennant: { y: 29, scale: 0.98 },
  blade: { y: 31, scale: 0.98 },
  royal: { y: 33, scale: 0.92 },
  winged: { y: 32, scale: 0.8 },
  roundel: { y: 32, scale: 0.8 },
  star: { y: 32, scale: 0.86 },
  chevron: { y: 29, scale: 0.92 },
};

type Tone = {
  /** the frame's plain colour */
  flat: string;
  /** a glyph that reads on it */
  ink: string;
  /** the ends of the colour's swatch, for pickers */
  light: string;
  deep: string;
};

/** Each colour: its plain fill, the glyph on it, and swatch ends */
export const CREST_COLOURS: Record<TeamCrestColour, Tone> = {
  raspberry: {
    flat: "#d81b60",
    ink: "#ffffff",
    light: "#ff5c8d",
    deep: "#a3124a",
  },
  crimson: {
    flat: "#d32f3f",
    ink: "#ffffff",
    light: "#ff4d5e",
    deep: "#8a0d1d",
  },
  ember: { flat: "#ec6a2c", ink: "#ffffff", light: "#ff8a4c", deep: "#b3330c" },
  gold: { flat: "#f2b71f", ink: "#3d2600", light: "#ffd766", deep: "#c27b06" },
  lime: { flat: "#8bc540", ink: "#1f3a04", light: "#b8ea6a", deep: "#4c8a12" },
  emerald: {
    flat: "#1fa96b",
    ink: "#ffffff",
    light: "#4fe0a0",
    deep: "#0c7349",
  },
  teal: { flat: "#17a69b", ink: "#ffffff", light: "#48dccd", deep: "#0a7271" },
  sky: { flat: "#2b97e3", ink: "#ffffff", light: "#6fd0ff", deep: "#1567bf" },
  cobalt: {
    flat: "#4a5fe0",
    ink: "#ffffff",
    light: "#7d98ff",
    deep: "#2536a8",
  },
  violet: {
    flat: "#7d4fe0",
    ink: "#ffffff",
    light: "#b38cff",
    deep: "#5226b3",
  },
  rose: { flat: "#e0699b", ink: "#ffffff", light: "#ffa3c4", deep: "#bd3a72" },
  slate: { flat: "#5f6b80", ink: "#ffffff", light: "#9fadc2", deep: "#364152" },
  night: { flat: "#23274a", ink: "#ffd766", light: "#4b5175", deep: "#12142a" },
  aurum: { flat: "#d9a326", ink: "#3a2400", light: "#fff0b3", deep: "#a86b06" },
  silver: {
    flat: "#b9c1cd",
    ink: "#1b2130",
    light: "#ffffff",
    deep: "#6e7889",
  },
  bronze: {
    flat: "#a8632e",
    ink: "#ffffff",
    light: "#ffc896",
    deep: "#7c3f14",
  },
  obsidian: {
    flat: "#14151d",
    ink: "#ffd766",
    light: "#3e4258",
    deep: "#06070c",
  },
};

export function TeamCrest(props: {
  crest: Crest;
  size: number;
  /** Words for a crest that stands alone; otherwise it is decoration */
  label?: string;
  class?: string;
}) {
  const crest = () => crestOf(props.crest)!;
  const tone = () => CREST_COLOURS[crest().colour];
  /** the frame's colour, and the glyph's: the second colour when chosen */
  const frame = () => tone().flat;
  const glyph = () =>
    crest().accent && crest().accent !== crest().colour
      ? CREST_COLOURS[crest().accent!].flat
      : tone().ink;
  const outline = () => CREST_SHAPES[crest().shape];
  const place = () => PLACE[crest().shape];
  const emblem = () =>
    crest().figure ? CREST_EMBLEMS[crest().figure!] : undefined;
  // an emblem is drawn on the 48 grid, a badge on the 24 grid
  const emblemAt = () => {
    const scale = 0.9 * place().scale;
    return `translate(${32 - 24 * scale} ${place().y - 24 * scale}) scale(${scale})`;
  };
  const symbolAt = () => {
    const scale = 1.18 * place().scale;
    return `translate(${32 - 12 * scale} ${place().y - 12 * scale}) scale(${scale})`;
  };

  return (
    <svg
      class={props.class}
      width={props.size}
      height={props.size}
      viewBox="0 0 64 64"
      role={props.label ? "img" : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : "true"}
      data-team-crest={`${crest().shape}:${crest().symbol}:${crest().colour}${crest().accent ? `:${crest().accent}` : ""}`}
    >
      <path d={outline()} fill={frame()} />
      {/* a few frames carry a plain mark in the glyph colour */}
      <Show when={crest().shape === "roundel"}>
        <circle
          cx="32"
          cy="32"
          r="25.5"
          fill="none"
          stroke={glyph()}
          stroke-width="2.4"
        />
      </Show>
      <Show when={crest().shape === "royal"}>
        <For each={[15.5, 32, 48.5]}>
          {(x, index) => (
            <circle
              cx={x}
              cy={index() === 1 ? 6.5 : 8.6}
              r="1.7"
              fill={glyph()}
            />
          )}
        </For>
      </Show>
      <Show when={crest().shape === "chevron"}>
        <path d="M7 44.6 32 61.5 57 44.6v-3.6L32 57.9 7 41z" fill={glyph()} />
      </Show>
      <Show
        when={emblem()}
        fallback={
          <g transform={symbolAt()} fill={glyph()}>
            <path
              d={BADGE_PATHS[crest().symbol as never]}
              fill-rule="evenodd"
            />
            <Show when={BADGE_CUTS[crest().symbol as never]}>
              {(cut) => (
                <path
                  d={cut()}
                  fill="none"
                  stroke={frame()}
                  stroke-width="1.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              )}
            </Show>
            <Show when={BADGE_STROKES[crest().symbol as never]}>
              {(line) => (
                <path
                  d={line()}
                  fill="none"
                  stroke={glyph()}
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
              )}
            </Show>
          </g>
        }
      >
        {(art) => (
          <g transform={emblemAt()}>
            <For each={art().lines ?? []}>
              {(line) => (
                <path
                  d={line.d}
                  fill="none"
                  stroke={glyph()}
                  stroke-width={line.w}
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              )}
            </For>
            <path d={art().body} fill={glyph()} />
            <Show when={art().cuts}>
              {(cuts) => <path d={cuts()} fill={frame()} />}
            </Show>
            <For each={art().cutLines ?? []}>
              {(line) => (
                <path
                  d={line.d}
                  fill="none"
                  stroke={frame()}
                  stroke-width={line.w}
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              )}
            </For>
            <Show when={art().over}>
              {(over) => <path d={over()} fill={glyph()} />}
            </Show>
          </g>
        )}
      </Show>
    </svg>
  );
}

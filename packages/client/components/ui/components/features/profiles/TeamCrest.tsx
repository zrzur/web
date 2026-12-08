import { For, Show, createUniqueId } from "solid-js";

import {
  type TeamCrest as Crest,
  type TeamCrestColour,
  type TeamCrestShape,
  crestOf,
} from "@revolt/client/teams";

import { BADGE_CUTS, BADGE_PATHS, BADGE_STROKES } from "./TeamBadge";
import { type EmblemPart, type EmblemTone, CREST_EMBLEMS } from "./crestArt";

/**
 * A team's ready-made crest (no upload), drawn as an esports emblem on a
 * 64 grid: a frame (shield, blade, royal, winged, roundel…) in a two-tone
 * or metal fill with a rim and a light, and on it either a drawn emblem (in
 * the recipe of the profile badges: ink outline, silver rim, a body in the
 * second colour, flat details in the main colour, glass) or one of the
 * badge symbols. The same crest looks the same everywhere.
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
  light: string;
  deep: string;
  ink: string;
  /** a metal: the fill gets a band of shine across it */
  metal?: boolean;
};

/** Each colour: light and deep stops, and the ink of a badge symbol */
export const CREST_COLOURS: Record<TeamCrestColour, Tone> = {
  raspberry: { light: "#ff5c8d", deep: "#a3124a", ink: "#ffffff" },
  crimson: { light: "#ff4d5e", deep: "#8a0d1d", ink: "#ffffff" },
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
  aurum: { light: "#fff0b3", deep: "#a86b06", ink: "#3a2400", metal: true },
  silver: { light: "#ffffff", deep: "#6e7889", ink: "#1b2130", metal: true },
  bronze: { light: "#ffc896", deep: "#7c3f14", ink: "#2c1404", metal: true },
  obsidian: { light: "#3e4258", deep: "#06070c", ink: "#ffd766", metal: true },
};

/** The second colour when none is chosen: gold, or night on gold */
const accentFor = (colour: TeamCrestColour): TeamCrestColour =>
  colour === "gold" || colour === "aurum" || colour === "bronze"
    ? "night"
    : "gold";

/** The ink of the frame's edge */
const INK = "#0b0c14";

/** An emblem's body for colours too dark to carry details: lifted a little */
const BODY_LIFT: Partial<Record<TeamCrestColour, Tone>> = {
  night: { light: "#6e76a3", deep: "#1c1f3a", ink: "#ffd766" },
  obsidian: { light: "#666b86", deep: "#101219", ink: "#ffd766", metal: true },
  slate: { light: "#b3bfd1", deep: "#46536a", ink: "#ffffff" },
};

/** The flat paint of each tone of an emblem's details */
function paintOf(tone: EmblemTone, id: string, body: Tone): string {
  switch (tone) {
    case "base":
      return `url(#${id}-body)`;
    case "deep":
      return body.deep;
    case "ink":
      return "#10111a";
    case "shine":
    case "sheen":
      return "#ffffff";
    case "glow":
      return "#fff3c4";
    case "crest":
      return `url(#${id}-crest)`;
    case "steel":
      return `url(#${id}-steel)`;
    case "steelDeep":
      return "#7a8397";
    case "gold":
      return `url(#${id}-gold)`;
    case "pearl":
      return `url(#${id}-pearl)`;
  }
}

/** How strongly a tone is laid on, unless the part says */
const opacityOf = (part: EmblemPart) =>
  part.opacity ?? (part.tone === "sheen" ? 0.16 : 1);

/** Below this size an emblem shows its silhouette and main parts only */
const FINE_FROM = 28;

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
  const accent = () =>
    CREST_COLOURS[crest().accent ?? accentFor(crest().colour)];
  const outline = () => CREST_SHAPES[crest().shape];
  const place = () => PLACE[crest().shape];
  const emblem = () =>
    crest().figure ? CREST_EMBLEMS[crest().figure!] : undefined;
  /** The emblem's body colour: the second colour, lifted when too dark */
  const body = () => {
    const key = crest().accent ?? accentFor(crest().colour);
    return BODY_LIFT[key] ?? CREST_COLOURS[key];
  };
  const fine = () => props.size >= FINE_FROM;
  const parts = () =>
    (emblem()?.parts ?? []).filter((part) => fine() || !part.fine);
  // an emblem is drawn on the 48 grid, a badge on the 24 grid
  const emblemAt = () => {
    const scale = 0.96 * place().scale;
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
      <defs>
        <Show
          when={tone().metal}
          fallback={
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stop-color={tone().light} />
              <stop offset="1" stop-color={tone().deep} />
            </linearGradient>
          }
        >
          {/* metal: a bright band across a deep fill */}
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stop-color={tone().light} />
            <stop offset="0.38" stop-color={tone().deep} />
            <stop offset="0.52" stop-color={tone().light} />
            <stop offset="0.7" stop-color={tone().deep} />
            <stop offset="1" stop-color={tone().deep} />
          </linearGradient>
        </Show>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={accent().light} />
          <stop offset="1" stop-color={accent().deep} />
        </linearGradient>
        <radialGradient id={`${id}-light`} cx="0.3" cy="0.05" r="0.75">
          <stop offset="0" stop-color="#fff" stop-opacity="0.4" />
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
            dy="1"
            stdDeviation="0.9"
            flood-color="#000"
            flood-opacity="0.4"
          />
        </filter>
      </defs>
      {/* a dark edge under the frame, so it reads on any background */}
      <path
        d={outline()}
        fill={INK}
        transform="translate(0 0.8)"
        opacity="0.55"
      />
      <path d={outline()} fill={`url(#${id}-fill)`} />
      <g clip-path={`url(#${id}-clip)`}>
        <rect width="64" height="64" fill={`url(#${id}-light)`} />
        {/* a darker floor, so the shape has weight */}
        <path
          d="M0 46c12 6 24 8 32 8s20-2 32-8v18H0z"
          fill="#000"
          opacity="0.16"
        />
        <Show when={crest().shape === "chevron"}>
          <path
            d="M0 44 32 62 64 44v6L32 68 0 50z"
            fill={`url(#${id}-rim)`}
            opacity="0.9"
          />
        </Show>
      </g>
      {/* the rim: the second colour on roundels and royal crests */}
      <Show
        when={crest().shape === "roundel"}
        fallback={
          <path
            d={outline()}
            fill="none"
            stroke="#fff"
            stroke-opacity="0.3"
            stroke-width="1.6"
            transform="translate(32 32) scale(0.86) translate(-32 -32)"
            vector-effect="non-scaling-stroke"
          />
        }
      >
        <circle
          cx="32"
          cy="32"
          r="25.5"
          fill="none"
          stroke={`url(#${id}-rim)`}
          stroke-width="4.5"
        />
        <circle
          cx="32"
          cy="32"
          r="23"
          fill="none"
          stroke={INK}
          stroke-opacity="0.35"
          stroke-width="0.8"
        />
        <For each={[-1, 1]}>
          {(side) => (
            <path
              d={star(5, 2.1, 0.9, 0)}
              transform={`translate(${side * 25.5} 32)`}
              fill="#fff"
            />
          )}
        </For>
      </Show>
      <Show when={crest().shape === "royal"}>
        <For each={[15.5, 32, 48.5]}>
          {(x, index) => (
            <circle
              cx={x}
              cy={index() === 1 ? 6.5 : 8.6}
              r="1.7"
              fill={`url(#${id}-rim)`}
              stroke={INK}
              stroke-opacity="0.4"
              stroke-width="0.5"
            />
          )}
        </For>
      </Show>
      {/* the outer edge */}
      <path
        d={outline()}
        fill="none"
        stroke={INK}
        stroke-opacity="0.45"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
      />
      <Show
        when={emblem()}
        fallback={
          <g
            transform={symbolAt()}
            fill={tone().ink}
            filter={`url(#${id}-shadow)`}
          >
            <path
              d={BADGE_PATHS[crest().symbol as never]}
              fill-rule="evenodd"
            />
            <Show when={BADGE_CUTS[crest().symbol as never]}>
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
            <Show when={BADGE_STROKES[crest().symbol as never]}>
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
        }
      >
        <defs>
          <Show
            when={body().metal}
            fallback={
              <linearGradient
                id={`${id}-body`}
                x1="0.15"
                y1="0"
                x2="0.85"
                y2="1"
              >
                <stop offset="0" stop-color={body().light} />
                <stop offset="1" stop-color={body().deep} />
              </linearGradient>
            }
          >
            <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stop-color={body().light} />
              <stop offset="0.45" stop-color={body().deep} />
              <stop offset="0.62" stop-color={body().light} />
              <stop offset="1" stop-color={body().deep} />
            </linearGradient>
          </Show>
          <linearGradient id={`${id}-crest`} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" stop-color={tone().light} />
            <stop offset="1" stop-color={tone().deep} />
          </linearGradient>
          <linearGradient id={`${id}-rim2`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.42" stop-color="#dde2ea" />
            <stop offset="0.62" stop-color="#9aa3b5" />
            <stop offset="1" stop-color="#5e6678" />
          </linearGradient>
          <linearGradient id={`${id}-steel`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.5" stop-color="#d4d9e3" />
            <stop offset="1" stop-color="#99a2b4" />
          </linearGradient>
          <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stop-color="#fff0b8" />
            <stop offset="0.45" stop-color="#f2c255" />
            <stop offset="1" stop-color="#b87a12" />
          </linearGradient>
          <radialGradient id={`${id}-pearl`} cx="0.5" cy="0.42" r="0.6">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.7" stop-color="#eef1f8" />
            <stop offset="1" stop-color="#bfc7d8" />
          </radialGradient>
          <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.34" />
            <stop offset="0.48" stop-color="#fff" stop-opacity="0.07" />
            <stop offset="0.5" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
          {/* the inner light edge: the body less itself moved down, so
              only edges that face up catch it, inner seams never */}
          <mask
            id={`${id}-edge`}
            maskUnits="userSpaceOnUse"
            x="-4"
            y="-4"
            width="56"
            height="56"
          >
            <rect x="-4" y="-4" width="56" height="56" fill="#fff" />
            <path d={emblem()!.body} fill="#000" transform="translate(0 1.1)" />
          </mask>
          <clipPath id={`${id}-body-clip`}>
            <path d={emblem()!.body} />
          </clipPath>
          <filter
            id={`${id}-lift`}
            x="-25%"
            y="-25%"
            width="150%"
            height="150%"
          >
            <feDropShadow
              dx="0"
              dy="1.1"
              stdDeviation="0.9"
              flood-color="#000"
              flood-opacity="0.45"
            />
          </filter>
        </defs>
        <g transform={emblemAt()}>
          {/* thin pieces behind (a bowstring): a line with an ink edge */}
          <For each={emblem()!.behind ?? []}>
            {(part) => (
              <>
                <path
                  d={part.d}
                  fill="none"
                  stroke="#000"
                  stroke-opacity="0.45"
                  stroke-width={(part.line ?? 1) + 1.4}
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d={part.d}
                  fill="none"
                  stroke={paintOf(part.tone, id, body())}
                  stroke-opacity={opacityOf(part)}
                  stroke-width={part.line ?? 1}
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </>
            )}
          </For>
          {/* the badge recipe: ink outline, silver rim, the body */}
          <g filter={`url(#${id}-lift)`}>
            <path
              d={emblem()!.body}
              fill="none"
              stroke="#000"
              stroke-opacity="0.38"
              stroke-width="4"
              stroke-linejoin="round"
            />
            <path
              d={emblem()!.body}
              fill="none"
              stroke={`url(#${id}-rim2)`}
              stroke-width="3.1"
              stroke-linejoin="round"
            />
            <path d={emblem()!.body} fill={`url(#${id}-body)`} />
          </g>
          {/* flat details, the glass and the inner light edge */}
          <g clip-path={`url(#${id}-body-clip)`}>
            <For each={parts()}>
              {(part) =>
                part.line ? (
                  <path
                    d={part.d}
                    fill="none"
                    stroke={paintOf(part.tone, id, body())}
                    stroke-opacity={opacityOf(part)}
                    stroke-width={part.line}
                    stroke-dasharray={part.dash}
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                ) : (
                  <path
                    d={part.d}
                    fill={paintOf(part.tone, id, body())}
                    fill-opacity={opacityOf(part)}
                    stroke={part.edge ? "#000" : undefined}
                    stroke-opacity={part.edge ? 0.4 : undefined}
                    stroke-width={part.edge ? 0.6 : undefined}
                    stroke-linejoin="round"
                  />
                )
              }
            </For>
            <rect width="48" height="48" fill={`url(#${id}-glass)`} />
            <path
              d={emblem()!.body}
              fill="#fff"
              fill-opacity="0.32"
              mask={`url(#${id}-edge)`}
            />
          </g>
        </g>
      </Show>
    </svg>
  );
}

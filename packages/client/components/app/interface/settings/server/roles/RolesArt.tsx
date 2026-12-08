import { For } from "solid-js";

import { brandMarkSrc } from "@revolt/common/lib/brandMark";

/** One member card of the drawing */
type CardSpec = {
  x: number;
  y: number;
  turn: number;
  banner: string;
  avatar: string;
  chips: { w: number; dot: string }[][];
};

const CARDS: CardSpec[] = [
  {
    x: 26,
    y: 46,
    turn: -9,
    banner: "#7B61FF",
    avatar: "#2A2350",
    chips: [
      [
        { w: 44, dot: "#3DD6B5" },
        { w: 50, dot: "#64A9FF" },
      ],
      [
        { w: 58, dot: "#B98CFF" },
        { w: 36, dot: "#F5A524" },
      ],
    ],
  },
  {
    x: 132,
    y: 22,
    turn: 8,
    banner: "var(--z-accent, #E0195F)",
    avatar: "#3A1426",
    chips: [
      [
        { w: 40, dot: "#3DD6B5" },
        { w: 62, dot: "#FF5C8A" },
      ],
      [
        { w: 54, dot: "#F5C04A" },
        { w: 34, dot: "#64A9FF" },
      ],
    ],
  },
];

const W = 148;
const H = 132;

/**
 * Two member cards with their roles as coloured chips, tilted towards each
 * other: the picture of what roles do, for the empty roles page (owner,
 * 2026-12-07: drawings with character, like a finished app's). Drawn for
 * Zrzur with its own mascot; words are bars, so it needs no translation.
 */
export function RolesArt() {
  const mark = brandMarkSrc(true);
  return (
    <svg
      width="300"
      height="200"
      viewBox="0 0 300 200"
      fill="none"
      aria-hidden="true"
      style={{ display: "block", "max-width": "100%", height: "auto" }}
    >
      <defs>
        <filter
          id="roles-art-shadow"
          x="-30%"
          y="-30%"
          width="160%"
          height="170%"
        >
          <feDropShadow
            dx="0"
            dy="10"
            stdDeviation="10"
            flood-color="#000"
            flood-opacity="0.45"
          />
        </filter>
        <radialGradient id="roles-art-glow" cx="50%" cy="55%" r="50%">
          <stop offset="0%" stop-color="#7B61FF" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#7B61FF" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="150" cy="112" rx="140" ry="82" fill="url(#roles-art-glow)" />
      <For each={CARDS}>
        {(card) => (
          <g
            transform={`rotate(${card.turn} ${card.x + W / 2} ${card.y + H / 2})`}
            filter="url(#roles-art-shadow)"
          >
            {/* the card */}
            <rect
              x={card.x}
              y={card.y}
              width={W}
              height={H}
              rx="14"
              fill="var(--z-box-solid, #191B2A)"
              stroke="rgb(255 255 255 / 0.10)"
            />
            {/* its banner, clipped to the card's top corners */}
            <path
              d={`M${card.x} ${card.y + 14}a14 14 0 0 1 14 -14h${W - 28}a14 14 0 0 1 14 14v24h-${W}z`}
              fill={card.banner}
            />
            {/* the avatar with the mascot, ringed in the card's colour */}
            <circle
              cx={card.x + 30}
              cy={card.y + 42}
              r="19"
              fill={card.avatar}
              stroke="var(--z-box-solid, #191B2A)"
              stroke-width="4"
            />
            <image
              href={mark}
              x={card.x + 18}
              y={card.y + 30}
              width="24"
              height="24"
            />
            {/* the name */}
            <rect
              x={card.x + 12}
              y={card.y + 68}
              width="62"
              height="8"
              rx="4"
              fill="rgb(255 255 255 / 0.85)"
            />
            {/* the roles */}
            <For each={card.chips}>
              {(row, r) => {
                let at = card.x + 12;
                return (
                  <For each={row}>
                    {(chip) => {
                      const x = at;
                      at += chip.w + 6;
                      const y = card.y + 86 + r() * 20;
                      return (
                        <g>
                          <rect
                            x={x}
                            y={y}
                            width={chip.w}
                            height="15"
                            rx="5"
                            fill="rgb(255 255 255 / 0.06)"
                            stroke="rgb(255 255 255 / 0.12)"
                          />
                          <circle
                            cx={x + 8}
                            cy={y + 7.5}
                            r="3.5"
                            fill={chip.dot}
                          />
                          <rect
                            x={x + 15}
                            y={y + 5.5}
                            width={chip.w - 22}
                            height="4"
                            rx="2"
                            fill="rgb(255 255 255 / 0.45)"
                          />
                        </g>
                      );
                    }}
                  </For>
                );
              }}
            </For>
          </g>
        )}
      </For>
      {/* the "add a role" plus beside the front card's chips */}
      <g transform="rotate(8 206 88)">
        <circle cx="262" cy="130" r="9" fill="var(--z-accent, #E0195F)" />
        <path
          d="M262 125.5v9M257.5 130h9"
          stroke="#fff"
          stroke-width="2"
          stroke-linecap="round"
        />
      </g>
    </svg>
  );
}

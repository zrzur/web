import { For, JSX, createUniqueId } from "solid-js";

/**
 * Small drawings for the Plus perks, in the same hand as the Plus
 * feathers: a soft dark outline, a body gradient, a gloss over the top
 * half and a fine light edge. Decorative: always hidden from screen
 * readers.
 */
export type PerkArtName =
  | "scroll"
  | "plane"
  | "screen"
  | "seal"
  | "shield"
  | "chats";

type Part = {
  d: string;
  /** a gradient (stops from top to bottom) or a plain colour */
  fill: string[] | string;
  /** gloss and a light edge on this part */
  shine?: boolean;
};

/** a rounded rectangle as a path */
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/** a hand-pressed wax blob: a circle with soft bumps */
function wobble(cx: number, cy: number, r: number, bumps: number) {
  const points = Array.from({ length: bumps * 2 }, (_, i) => {
    const angle = (i / (bumps * 2)) * Math.PI * 2 - Math.PI / 2;
    const radius = r + (i % 2 ? -0.9 : 0.9) + (i % 3 === 0 ? 0.35 : 0);
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  });
  const mid = (a: number[], b: number[]) => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ];
  const start = mid(points.at(-1)!, points[0]);
  let d = `M${start[0].toFixed(2)} ${start[1].toFixed(2)}`;
  points.forEach((point, i) => {
    const next = mid(point, points[(i + 1) % points.length]);
    d += `Q${point[0].toFixed(2)} ${point[1].toFixed(2)} ${next[0].toFixed(2)} ${next[1].toFixed(2)}`;
  });
  return `${d}Z`;
}

const PARCHMENT = ["#FFF8EA", "#F3E0B8", "#D9B97C"];

const ART: Record<
  PerkArtName,
  { parts: Part[]; ink?: { d: string; color: string; width: number }[] }
> = {
  // longer messages: an unrolled letter, written in crimson ink
  scroll: {
    parts: [
      { d: rr(14.5, 12, 19, 25, 1.2), fill: PARCHMENT, shine: true },
      {
        d: rr(10.5, 8.5, 27, 6.5, 3.25),
        fill: ["#FF9CC8", "#FF5BA8", "#B02A6B"],
        shine: true,
      },
      {
        d: rr(10.5, 34, 27, 6.5, 3.25),
        fill: ["#FF9CC8", "#FF5BA8", "#B02A6B"],
        shine: true,
      },
    ],
    ink: [
      { d: "M18.5 19.5H29.5", color: "#B3123F", width: 1.3 },
      { d: "M18.5 23.5H28", color: "#B3123F", width: 1.3 },
      { d: "M18.5 27.5H30", color: "#B3123F", width: 1.3 },
      { d: "M18.5 31.2Q21 29.8 23.5 31.2", color: "#B3123F", width: 1 },
    ],
  },
  // bigger uploads: a folded paper plane taking off
  plane: {
    parts: [
      { d: "M21 27.5L41 9L24.5 36Z", fill: ["#3D7BE0", "#2456B8", "#163A84"] },
      {
        d: "M6.5 22.5L41 9L21 27.5Z",
        fill: ["#CFE6FF", "#8EC4FF", "#64A9FF"],
        shine: true,
      },
      {
        d: "M21 27.5L41 9L29.5 39.5Z",
        fill: ["#9ACCFF", "#64A9FF", "#3A79D6"],
        shine: true,
      },
    ],
    ink: [
      { d: "M6 34.5Q11 31.5 14 36.5", color: "#8EC4FF", width: 1.1 },
      { d: "M4.5 40Q8 38 10 41", color: "#8EC4FF", width: 0.9 },
    ],
  },
  // sharper screen share: a little monitor with the picture going up
  screen: {
    parts: [
      {
        d: "M20.5 31L19.5 36.5H28.5L27.5 31Z",
        fill: ["#9B82F5", "#6C4FDB", "#47309F"],
      },
      {
        d: rr(15, 35.5, 18, 3.4, 1.7),
        fill: ["#C9B8FF", "#8E72F2", "#5A3EC0"],
        shine: true,
      },
      {
        d: rr(7.5, 9.5, 33, 23, 4.5),
        fill: ["#D8CCFF", "#A890FF", "#5B3FCF"],
        shine: true,
      },
      {
        d: rr(10.8, 12.8, 26.4, 16.4, 2.2),
        fill: ["#2B1D57", "#1A1238", "#120C27"],
      },
    ],
    ink: [
      { d: "M24 25.8V16.8", color: "#EDE6FF", width: 2 },
      { d: "M20 20.4L24 16.4L28 20.4", color: "#EDE6FF", width: 2 },
    ],
  },
  // the Plus badge: a wax seal pressed with a feather
  seal: {
    parts: [
      {
        d: "M18.5 29L14 42.5L18 40.6L20.2 44L24 31Z",
        fill: ["#B81E45", "#8E1234", "#5E0A22"],
      },
      {
        d: "M29.5 29L34 42.5L30 40.6L27.8 44L24 31Z",
        fill: ["#B81E45", "#8E1234", "#5E0A22"],
      },
      {
        d: wobble(24, 21, 12.5, 9),
        fill: ["#FF6B8E", "#D92654", "#8A0F31"],
        shine: true,
      },
    ],
    ink: [
      // the ring the seal stamp left, and the feather pressed in it
      { d: "M24 12.6A8.4 8.4 0 1 1 23.99 12.6", color: "#7C0D27", width: 1 },
      {
        d: "M19.2 26.2C20.4 21.6 24 17.6 29 15.8C28.2 20.6 24.6 24.6 19.2 26.2Z",
        color: "#7C0D27",
        width: 1.1,
      },
      { d: "M19.2 26.2L27.2 17.6", color: "#7C0D27", width: 0.8 },
    ],
  },
  // reviewed first: a green shield with a tick
  shield: {
    parts: [
      {
        d: "M24 6.5L38.5 11.8V22.4C38.5 31 32.4 37.4 24 41.5C15.6 37.4 9.5 31 9.5 22.4V11.8Z",
        fill: ["#A6F3D0", "#3FB68B", "#1C7552"],
        shine: true,
      },
    ],
    ink: [{ d: "M17.4 23.6L22 28.2L31 18.6", color: "#F2FFF8", width: 3 }],
  },
  // the lounge: two speech bubbles
  chats: {
    parts: [
      {
        d: "M22 17H38A4 4 0 0 1 42 21V29A4 4 0 0 1 38 33H37V38L32 33H22A4 4 0 0 1 18 29V21A4 4 0 0 1 22 17Z",
        fill: ["#3FA88E", "#2A7D69", "#1B5446"],
      },
      {
        d: "M10 9H28A4 4 0 0 1 32 13V22A4 4 0 0 1 28 26H16L10.5 31V26H10A4 4 0 0 1 6 22V13A4 4 0 0 1 10 9Z",
        fill: ["#B4F4E2", "#6FE0C4", "#33A88B"],
        shine: true,
      },
    ],
    ink: [
      {
        d: "M13 17.5H13.01M19 17.5H19.01M25 17.5H25.01",
        color: "#1B5446",
        width: 2.6,
      },
    ],
  },
};

export function PerkArt(props: { name: PerkArtName; size: number }) {
  const id = `pa${createUniqueId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const art = () => ART[props.name];
  const fill = (part: Part, index: number) =>
    typeof part.fill === "string" ? part.fill : `url(#${id}f${index})`;

  return (
    <svg
      width={props.size}
      height={props.size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ overflow: "visible", "flex-shrink": 0 }}
    >
      <defs>
        <For each={art().parts}>
          {(part, index) =>
            typeof part.fill === "string" ? null : (
              <linearGradient
                id={`${id}f${index()}`}
                x1="0.2"
                y1="0"
                x2="0.8"
                y2="1"
              >
                <For each={part.fill as string[]}>
                  {(color, stop) => (
                    <stop
                      offset={stop() / ((part.fill as string[]).length - 1)}
                      stop-color={color}
                    />
                  )}
                </For>
              </linearGradient>
            )
          }
        </For>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity=".34" />
          <stop offset=".46" stop-color="#fff" stop-opacity=".06" />
          <stop offset=".5" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
        <filter id={`${id}s`} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow
            dx="0"
            dy="1.1"
            stdDeviation=".9"
            flood-color="#000"
            flood-opacity=".45"
          />
        </filter>
      </defs>
      <g filter={`url(#${id}s)`}>
        <For each={art().parts}>
          {(part, index): JSX.Element => (
            <>
              <path
                d={part.d}
                fill="none"
                stroke="#000"
                stroke-opacity=".32"
                stroke-width="2.2"
                stroke-linejoin="round"
              />
              <path d={part.d} fill={fill(part, index())} />
              {part.shine && (
                <>
                  <path d={part.d} fill={`url(#${id}g)`} />
                  <path
                    d={part.d}
                    fill="none"
                    stroke="#fff"
                    stroke-opacity=".28"
                    stroke-width=".6"
                    stroke-linejoin="round"
                  />
                </>
              )}
            </>
          )}
        </For>
        <For each={art().ink ?? []}>
          {(line) => (
            <path
              d={line.d}
              fill="none"
              stroke={line.color}
              stroke-width={line.width}
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-opacity=".9"
            />
          )}
        </For>
      </g>
    </svg>
  );
}

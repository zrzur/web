import { For } from "solid-js";

import { type DrawnFeatherTone, DrawnFeather } from "./DrawnFeather";

/**
 * Hand-drawn touches for the premium screens: Zrzur's own drawn feathers
 * drifting behind a header, and a wavy white line where two colours meet.
 */

/**
 * where the feathers float: x%, y%, size px, rotation, opacity. They keep
 * to the top and the outer edges, clear of titles and progress lines.
 * Small ones are further away: softer and fainter, like depth of field.
 */
const DRIFT: [number, number, number, number, number][] = [
  [4, 10, 40, -12, 0.55],
  [2, 50, 20, 30, 0.32],
  [27, 5, 16, 70, 0.3],
  [73, 7, 30, 16, 0.5],
  [88, 30, 36, -28, 0.45],
  [83, 2, 15, -55, 0.3],
  [0, 76, 22, 44, 0.32],
  [94, 84, 18, -68, 0.3],
];

/**
 * Drawn feathers scattered over a header (absolute, fills its parent)
 */
export function FeatherField(props: {
  /** which of the drawn feathers: white (default) or gold */
  tone?: DrawnFeatherTone;
  /** keep to the right half, for headers whose text sits on the left */
  endOnly?: boolean;
  /** the feathers float slowly, as if on air (never with reduced motion) */
  drift?: boolean;
}) {
  const float = (element: HTMLDivElement, index: number) => {
    if (!props.drift) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const rise = 4 + (index % 3) * 2;
    element.animate?.(
      [
        { transform: "translate(0, 0) rotate(0deg)" },
        {
          transform: `translate(${index % 2 ? 2 : -2}px, -${rise}px) rotate(${index % 2 ? 6 : -6}deg)`,
        },
      ],
      {
        duration: 4200 + index * 650,
        delay: index * 180,
        direction: "alternate",
        iterations: Infinity,
        easing: "ease-in-out",
      },
    );
  };
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: "0",
        overflow: "hidden",
        "pointer-events": "none",
        "z-index": "-1",
      }}
    >
      <For each={props.endOnly ? DRIFT.filter(([x]) => x >= 45) : DRIFT}>
        {([x, y, size, rotate, opacity], index) => (
          <div
            style={{
              position: "absolute",
              left: `${x}%`,
              top: `${y}%`,
              opacity,
              rotate: `${rotate}deg`,
              // far feathers are a little out of focus
              filter: size < 24 ? "blur(0.7px)" : "none",
            }}
          >
            <div ref={(element) => float(element, index())}>
              <DrawnFeather tone={props.tone ?? "white"} size={size} />
            </div>
          </div>
        )}
      </For>
    </div>
  );
}

/**
 * A wavy edge between two colours: fills with `fill` below the wave and
 * draws a white line along it. Pinned to the bottom of a positioned
 * header, so the header ends in a wave instead of a straight cut.
 */
export function WaveEdge(props: {
  fill: string;
  height?: number;
  /** how strong the white line is, 0 to 1 */
  line?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 40"
      preserveAspectRatio="none"
      style={{
        position: "absolute",
        left: "0",
        bottom: "-1px",
        display: "block",
        width: "100%",
        height: `${props.height ?? 34}px`,
        "pointer-events": "none",
      }}
    >
      <path
        d="M0 18 C 90 4, 170 30, 260 18 S 430 2, 520 16 S 590 26, 600 20 L600 40 L0 40 Z"
        style={{ fill: props.fill }}
      />
      <path
        d="M0 18 C 90 4, 170 30, 260 18 S 430 2, 520 16 S 590 26, 600 20"
        fill="none"
        stroke="#fff"
        stroke-width="1.6"
        vector-effect="non-scaling-stroke"
        opacity={props.line ?? 0.9}
      />
    </svg>
  );
}

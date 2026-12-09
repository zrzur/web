import { Show } from "solid-js";

import { styled } from "styled-system/jsx";

/**
 * Flag beside each language in the language picker (owner, 2026-12-06:
 * every language with its flag; Arabic with the flag of the Arab League,
 * since it is the language of many countries). The flags are the Twemoji
 * ones the app already ships (public/emoji/flags-twemoji-14.0.2, CC BY 4.0),
 * so they look the same on every system; Windows has no flag emoji.
 */
const TWEMOJI_FLAG: Record<string, string> = {
  en: "1f1ec-1f1e7",
  "en-US": "1f1fa-1f1f8",
  de: "1f1e9-1f1ea",
  fr: "1f1eb-1f1f7",
  es: "1f1ea-1f1f8",
  ru: "1f1f7-1f1fa",
  "zh-Hans": "1f1e8-1f1f3",
};

const FLAG_BASE = `${import.meta.env.BASE_URL}emoji/flags-twemoji-14.0.2/`;

/**
 * @param props.id Language id, e.g. "de"
 * @param props.fallback Shown when there is no flag (the short code)
 */
export function LanguageFlag(props: { id: string; fallback: string }) {
  return (
    <Show
      when={props.id !== "ar"}
      fallback={
        <Flag aria-hidden="true">
          <ArabLeague />
        </Flag>
      }
    >
      <Show
        when={TWEMOJI_FLAG[props.id]}
        fallback={<Code aria-hidden="true">{props.fallback}</Code>}
      >
        {(key) => (
          <Flag aria-hidden="true">
            <img src={`${FLAG_BASE}${key()}.svg`} alt="" draggable={false} />
          </Flag>
        )}
      </Show>
    </Show>
  );
}

/**
 * The Arab League's flag, drawn small: the white ring with the crescent
 * inside and the laurel around it on green. Zrzur's own drawing.
 */
function ArabLeague() {
  return (
    <svg viewBox="0 0 30 20" role="presentation">
      <rect width="30" height="20" fill="#007a3d" />
      <g fill="none" stroke="#fff" stroke-linecap="round">
        {/* the ring */}
        <circle cx="15" cy="9.6" r="4.6" stroke-width="0.9" />
        {/* the laurel: two branches meeting under the ring */}
        <path
          d="M9.6 6.4c-1.4 2.6-1 5.8 1.4 7.6 1.3 1 2.6 1.4 4 1.4"
          stroke-width="0.8"
        />
        <path
          d="M20.4 6.4c1.4 2.6 1 5.8-1.4 7.6-1.3 1-2.6 1.4-4 1.4"
          stroke-width="0.8"
        />
      </g>
      <g fill="#fff">
        {/* leaves along the branches */}
        <ellipse
          cx="9.4"
          cy="8.4"
          rx="0.5"
          ry="1"
          transform="rotate(-20 9.4 8.4)"
        />
        <ellipse
          cx="9.8"
          cy="11.2"
          rx="0.5"
          ry="1"
          transform="rotate(-50 9.8 11.2)"
        />
        <ellipse
          cx="11.6"
          cy="13.6"
          rx="0.5"
          ry="1"
          transform="rotate(-70 11.6 13.6)"
        />
        <ellipse
          cx="20.6"
          cy="8.4"
          rx="0.5"
          ry="1"
          transform="rotate(20 20.6 8.4)"
        />
        <ellipse
          cx="20.2"
          cy="11.2"
          rx="0.5"
          ry="1"
          transform="rotate(50 20.2 11.2)"
        />
        <ellipse
          cx="18.4"
          cy="13.6"
          rx="0.5"
          ry="1"
          transform="rotate(70 18.4 13.6)"
        />
        {/* the crescent inside the ring */}
        <path d="M16.6 6.9a3 3 0 1 0 0 5.4 2.4 2.4 0 1 1 0-5.4Z" />
      </g>
    </svg>
  );
}

const Flag = styled("span", {
  base: {
    position: "relative",
    flexShrink: 0,
    display: "inline-grid",
    placeItems: "center",
    width: "27px",
    height: "18px",
    borderRadius: "4px",
    overflow: "hidden",
    // a hairline over the flag so a pale edge keeps its shape
    outline: "1px solid rgb(255 255 255 / 12%)",
    outlineOffset: "-1px",
    background: "var(--z-bg-raised)",

    // laid exactly over the frame: as a grid item the picture kept its own
    // square size and sat at the top, leaving a band above the flag
    "& img, & svg": {
      position: "absolute",
      inset: 0,
      display: "block",
      width: "100%",
      height: "100%",
      // Twemoji draws its flags across the full width and 26 of its 36
      // units high: cover crops only the empty rows above and below
      objectFit: "cover",
    },
    // Twemoji rounds its flags' corners (4 of 36 units), which showed as a
    // gap at the top and the edges (owner, 2026-12-06): a little larger, so
    // the frame cuts the rounding off and the flag fills it edge to edge
    "& img": { transform: "scale(1.12)" },
  },
});

const Code = styled("span", {
  base: {
    flexShrink: 0,
    minWidth: "27px",
    fontSize: "11px",
    fontWeight: 600,
    textAlign: "center",
    color: "var(--z-fg-muted)",
  },
});

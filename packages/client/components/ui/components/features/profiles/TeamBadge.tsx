import { type TeamBadgeName, teamBadgeOf } from "@revolt/client/teams";

/**
 * The badge icons of team tags (proposal 0008): one small filled shape each,
 * on a 24 grid, in the current colour, like the rest of the app's icons.
 * The names are the server's (`tag_badge`); an unknown one draws the shield.
 * The ids follow the server's list (`v0::TEAM_BADGES`).
 */
export const BADGE_PATHS: Record<TeamBadgeName, string> = {
  shield: "M12 2.2 20 5.2v6c0 5.1-3.4 9.4-8 10.9-4.6-1.5-8-5.8-8-10.9v-6z",
  sword:
    "M21 3v4.2l-9.4 9.4-3.8-3.8L17.2 3zM5.6 11.9l6.5 6.5-1.6 1.6-1.4-1.4-2.9 2.9-1.7-1.7 2.9-2.9-1.4-1.4z",
  crown: "M3 7.5 7.6 11 12 4l4.4 7L21 7.5 19.2 18H4.8zM5 19.5h14V21H5z",
  star: "m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z",
  flame:
    "M12.4 2c.9 3.6 5.6 5.7 5.6 11.2A6 6 0 0 1 6 13.4c0-2.7 1.3-4.4 2.8-5.5-.1 2.2.8 3.4 2.1 3.9C10.6 9 10.6 5.3 12.4 2z",
  bolt: "M13.8 2 4 13.6h6.6L9.2 22 20 9.9h-6.8z",
  skull:
    "M12 2.5c-4.7 0-8 3.3-8 7.7 0 2.6 1.2 4.5 3 5.6V19c0 .8.7 1.5 1.5 1.5H10v-2h1.2v2h1.6v-2H14v2h1.5c.8 0 1.5-.7 1.5-1.5v-3.2c1.8-1.1 3-3 3-5.6 0-4.4-3.3-7.7-8-7.7M8.9 9.6a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8m6.2 0a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8",
  heart:
    "M12 21S3.5 15.8 3.5 9.8A4.8 4.8 0 0 1 12 6.7a4.8 4.8 0 0 1 8.5 3.1C20.5 15.8 12 21 12 21",
  leaf: "M20.5 3C11.2 3 4.5 7.6 4.5 14.8c0 1.3.3 2.6.8 3.7L3 20.8 4.2 22l2.3-2.3c1.1.6 2.4.9 3.7.9 7.2 0 10.3-7.2 10.3-17.6",
  moon: "M20.6 14.6A8.6 8.6 0 1 1 9.4 3.4a7 7 0 0 0 11.2 11.2",
  gem: "M7 3.5h10l4.2 5.6L12 21 2.8 9.1z",
  dragon:
    "M4 9.5 9 4l1.2 3.3L15 5l-1 3.4 4.4.6 2.6 3.5-4.3.9 1.6 3.4-4.4-1.2L12 20l-2.2-4.4-5.8.9 2.4-3.4zm9.3 3.1a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2",
  wolf: "M3.5 2.5 9 7h6l5.5-4.5-1 8.5L17 15l-5 7-5-7-2.5-4zm5 7.7 2.2 1.1-2.2.7zm7 0-2.2 1.1 2.2.7z",
  falcon:
    "M12 4.5c1.2 0 2 .9 2 2v1.3c2.5-1.8 5.6-2.6 8-2.3-1.2 3.5-4.2 6.2-8 6.8l1.4 4.7L18 20h-4.2L12 18.5 10.2 20H6l2.6-3 1.4-4.7c-3.8-.6-6.8-3.3-8-6.8 2.4-.3 5.5.5 8 2.3V6.5c0-1.1.8-2 2-2",
  lion: "m12 2 2.4 2.6 3.4-.9.6 3.5 3.1 1.6-1.6 3.1 1.6 3.1-3.1 1.6-.6 3.5-3.4-.9L12 22l-2.4-2.6-3.4.9-.6-3.5-3.1-1.6 1.6-3.1-1.6-3.1 3.1-1.6.6-3.5 3.4.9z",
  bird: "M3 13.5c2-1 4-1.1 6-.3 0-4.2 3-7.2 7-7.2 1.5 0 2.7.5 3.5 1.5L22 8.3l-2 1.1C20 15.3 16 19 10 19c-3 0-5-1-7-3l3-1.1z",
  trophy: "M6 3h12v5a6 6 0 0 1-5 5.9V17h3.5v3h-9v-3H11v-3.1A6 6 0 0 1 6 8z",
  target:
    "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20m0 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13m0 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7",
  rocket:
    "M12 2c3 2 5 5.5 5 9.5V15l2.5 2.5V21L16 19.5H8L4.5 21v-3.5L7 15v-3.5C7 7.5 9 4 12 2m0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  sun: "M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10",
  wave: "M2 13.5c3 0 4-4 7-4s3.6 4 6.5 4c2.4 0 3.6-2 6.5-2V21H2z",
  mountain: "M2 20 9 7l4 6.5 2.5-3.5L22 20z",
  ghost:
    "M12 2.5a7.5 7.5 0 0 1 7.5 7.5v11L17 19l-2.5 2-2.5-2-2.5 2L7 19l-2.5 2V10A7.5 7.5 0 0 1 12 2.5M9.3 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m5.4 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3",
  controller:
    "M7.5 6h9a5.5 5.5 0 0 1 5.5 5.5v3.3a3.2 3.2 0 0 1-5.8 1.9L14.6 15H9.4l-1.6 1.7A3.2 3.2 0 0 1 2 14.8v-3.3A5.5 5.5 0 0 1 7.5 6M7 9v1.5H5.5V12H7v1.5h1.5V12H10v-1.5H8.5V9zm9.5 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2m-2 2.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2",
};

/** Lines cut into the fill (the facet of the gem, the lion's face) */
export const BADGE_CUTS: Partial<Record<TeamBadgeName, string>> = {
  gem: "M2.8 9.1h18.4",
  lion: "M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6",
  mountain: "m7.2 10.3 1.8 1.4 1.6-1.4",
};

/** Lines in the badge's own colour (the sun's rays, the cup's handles, spray) */
export const BADGE_STROKES: Partial<Record<TeamBadgeName, string>> = {
  sun: "M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8",
  trophy:
    "M6.2 5H3.6v1.8a3.4 3.4 0 0 0 3 3.4M17.8 5h2.6v1.8a3.4 3.4 0 0 1-3 3.4",
  wave: "M2 7.5c3 0 4-3 7-3s3.6 3 6.5 3c2.4 0 3.6-1.5 6.5-1.5",
};

export function TeamBadge(props: {
  name?: string | null;
  size?: number;
  class?: string;
}) {
  const name = () => teamBadgeOf(props.name);
  return (
    <svg
      class={props.class}
      width={props.size ?? 12}
      height={props.size ?? 12}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-team-badge={name()}
    >
      <path d={BADGE_PATHS[name()]} fill-rule="evenodd" />
      {BADGE_CUTS[name()] && (
        <path
          d={BADGE_CUTS[name()]}
          fill="none"
          stroke="var(--team-badge-cut, rgb(0 0 0 / 35%))"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      )}
      {BADGE_STROKES[name()] && (
        <path
          d={BADGE_STROKES[name()]}
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      )}
    </svg>
  );
}

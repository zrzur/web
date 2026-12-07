import { type TeamBadgeName, teamBadgeOf } from "@revolt/client/teams";

/**
 * The badge icons of team tags (proposal 0008): one small filled shape each,
 * on a 24 grid, in the current colour, like the rest of the app's icons.
 * The names are the server's (`tag_badge`); an unknown one draws the shield.
 */
const PATHS: Record<TeamBadgeName, string> = {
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
  feather:
    "M21 3c-7.6 0-13.2 4.9-13.8 12.1L3.5 18.8 5.2 20.5l3.7-3.7C16.1 16.2 21 10.6 21 3",
};

/** Shapes drawn as a line over the fill (the facet of the gem, the shaft of the feather) */
const LINES: Partial<Record<TeamBadgeName, string>> = {
  gem: "M2.8 9.1h18.4",
  feather: "m8.5 15.5 7.5-7.5",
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
      <path d={PATHS[name()]} fill-rule="evenodd" />
      {LINES[name()] && (
        <path
          d={LINES[name()]}
          fill="none"
          stroke="var(--team-badge-cut, rgb(0 0 0 / 35%))"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      )}
    </svg>
  );
}

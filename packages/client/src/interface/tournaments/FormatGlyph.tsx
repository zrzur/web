import type { TournamentFormat as Format } from "./tournamentApi";

/**
 * A small drawing of each format, for the format choice (owner, 2026-12-07:
 * boxes with character): the shape of the bracket, the table or the groups,
 * drawn in the text colour so it follows the theme and the selection.
 */
const PATHS: Record<string, string> = {
  // four entries meet in pairs, the two winners meet
  SingleElimination:
    "M4 5h5v6H4M4 17h5v6H4M9 8h5M9 20h5M14 8v12M14 14h10",
  // a winners' bracket above a losers' bracket, both into the final
  DoubleElimination:
    "M4 4h5v5H4M9 6.5h4M4 13h5v5H4M9 15.5h4M13 6.5v9M13 11h4M4 21.5h13M17 11v10.5M17 16h7",
  // everyone against everyone: a table
  RoundRobin: "M4 9h20M4 15h20M11 5v18",
  // two groups (small tables) feeding a knockout
  GroupsKnockout: "M4 4.5h7v7H4zM4 16.5h7v7H4zM11 8h4M11 20h4M15 8v12M15 14h9",
};

export function FormatGlyph(props: { format: Format }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      {props.format === "RoundRobin" && (
        <rect
          x="4"
          y="5"
          width="20"
          height="18"
          rx="3.5"
          stroke="currentColor"
          stroke-width="1.7"
        />
      )}
      <path
        d={PATHS[props.format] ?? PATHS.SingleElimination}
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      {/* the winner */}
      {props.format !== "RoundRobin" && (
        <circle
          cx="24"
          cy={props.format === "DoubleElimination" ? 16 : 14}
          r="2.2"
          fill="currentColor"
          stroke="none"
        />
      )}
    </svg>
  );
}

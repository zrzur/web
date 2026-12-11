import {
  type PackBadgeName,
  type ServerTagBadgeName,
  serverTagBadgeOf,
} from "@revolt/client/serverTags";

import { BADGE_CUTS, BADGE_PATHS, BADGE_STROKES } from "./TeamBadge";

/**
 * The badge packs of server tags (proposal 0025): one small filled shape
 * each, on the same 24 grid and in the same flat style as the base badges
 * (`TeamBadge`), in the current colour. Holes are cut with the even-odd
 * rule; legs, stems and feelers are round lines in the badge's colour.
 */
export const PACK_PATHS: Record<PackBadgeName, string> = {
  // critters
  beetle:
    "M12 2.6a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4M12 7.7c3.2 0 5.4 2.7 5.4 6.4S15.2 21.6 12 21.6 6.6 17.8 6.6 14.1 8.8 7.7 12 7.7",
  spider:
    "M12 5.8a2 2 0 1 1 0 4 2 2 0 0 1 0-4m0 4.3a4 4 0 1 1 0 8 4 4 0 0 1 0-8",
  butterfly:
    "M11 11C9 5.5 5.5 3.5 3 4.5 2.2 8 4 11.2 8 12zm0 2c-3.2 0-6.5 1.5-6.5 4.5 0 2 2 3 4 2 1.5-1 2.3-3.5 2.5-6.5m2-2c2-5.5 5.5-7.5 8-6.5.8 3.5-1 6.7-5 7.5zm0 2c3.2 0 6.5 1.5 6.5 4.5 0 2-2 3-4 2-1.5-1-2.3-3.5-2.5-6.5M12 7.5a.8.8 0 0 1 .8.8v10.4a.8.8 0 0 1-1.6 0V8.3a.8.8 0 0 1 .8-.8",
  snail:
    "M13.5 5a6 6 0 1 1 0 12 6 6 0 0 1 0-12M3 20.5V12a1.5 1.5 0 0 1 3 0v5.6h14a1.45 1.45 0 0 1 0 2.9z",
  bee: "M12 8c2.8 0 4.5 2.6 4.5 6s-1.7 6.8-4.5 8c-2.8-1.2-4.5-4.6-4.5-8S9.2 8 12 8M6.8 3.4a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6m10.4 0a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6",
  ant: "M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4m0 5.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6m0 4.3c1.8 0 3.2 1.8 3.2 4s-1.4 4-3.2 4-3.2-1.8-3.2-4 1.4-4 3.2-4",
  // pets
  cat: "M4.5 3 9 7.2c1-.3 2-.4 3-.4s2 .1 3 .4L19.5 3l.5 8c.6 1.1 1 2.4 1 3.7 0 4.1-4 6.8-9 6.8s-9-2.7-9-6.8c0-1.3.4-2.6 1-3.7zm4.3 9.6a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4m6.4 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4",
  dog: "M7 5.5h10c1.5 0 2.5.8 3 2l1.5 5c.3 1-.3 2-1.3 2-.9 0-1.4-.6-1.7-1.4L18 11v4.5c0 3.6-2.7 6-6 6s-6-2.4-6-6V11l-.5 2.1c-.3.8-.8 1.4-1.7 1.4-1 0-1.6-1-1.3-2l1.5-5c.5-1.2 1.5-2 3-2m2.5 4.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2m5 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2m-4 5.6h3L12 17.2z",
  rabbit:
    "M12 21a5.5 5.5 0 0 1-4-9.27V4a1.3 1.3 0 0 1 2.6 0v6.18a5.5 5.5 0 0 1 2.8 0V4a1.3 1.3 0 0 1 2.6 0v7.73A5.5 5.5 0 0 1 12 21m-2.2-7a1 1 0 1 0 0 2 1 1 0 0 0 0-2m4.4 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2",
  fish: "M2 12c2.5-4 6-5.5 9.5-5.5 3.3 0 5.5 1.8 7 3.9L22 7.5v9l-3.5-2.9c-1.5 2.1-3.7 3.9-7 3.9C8 17.5 4.5 16 2 12m5-2a1.1 1.1 0 1 0 0 2.2A1.1 1.1 0 0 0 7 10",
  hamster:
    "M12 7c4.4 0 8 3.1 8 7s-3.6 7-8 7-8-3.1-8-7 3.6-7 8-7M5 3.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4m14 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4M9 11.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2m6 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2m-4 4.3h2l-1 1.2z",
  parrot:
    "M13.5 3C9.9 3 7 5.9 7 9.5V14l-2.5 7.5h4.7l1.4-3.4c3.8-.7 6.6-3.6 7-7.1l1.9 1.6c1-1.1 1.5-2.3 1.5-3.6C21 5.7 18 3 13.5 3m.5 3.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2",
  // plants
  rose: "M12 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11M12 18c-.5-2.5-2.5-3.8-5-3.5.3 2.5 2.3 3.8 5 3.5",
  cactus:
    "M10 18.5v-3H7.5A2.5 2.5 0 0 1 5 13V9a1.25 1.25 0 0 1 2.5 0v4H10V5a2 2 0 0 1 4 0v6h2.5V7a1.25 1.25 0 0 1 2.5 0v4a2.5 2.5 0 0 1-2.5 2.5H14v5zM6.5 19h11l-1.2 3H7.7z",
  mushroom:
    "M2.5 12C2.5 6.8 6.8 3 12 3s9.5 3.8 9.5 9zM8 6.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6m6.5-1.3a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2m2 3.6a1 1 0 1 0 0 2 1 1 0 0 0 0-2M9 13.5h6l.8 6.2a2 2 0 0 1-2 2.3h-3.6a2 2 0 0 1-2-2.3z",
  clover:
    "M12 3.2a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6m-4.8 5a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6m9.6 0a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6",
  tulip:
    "M6 4l3 2.5L12 3l3 3.5L18 4v5.5a6 6 0 0 1-12 0zM12 20.5c-1-2.8-3.2-4-6-4 .6 2.8 2.8 4 6 4m0-1c1-2.4 3-3.6 5.5-3.6-.5 2.4-2.5 3.6-5.5 3.6",
  tree: "M10.8 15.39a6.5 6.5 0 1 1 2.4 0V22h-2.4z",
  // flex
  medal:
    "M6.5 2.5h4l2.4 6-2.6 1.2zm11 0h-4l-1.1 2.7 2 5zM12 10a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11",
  ring: "M9.2 2.5h5.6l2 2.4L12 8.3 7.2 4.9zM12 8.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13m0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9",
  sparkles:
    "M10 4c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7m8.5-2c.3 2 1.2 2.9 3.2 3.2-2 .3-2.9 1.2-3.2 3.2-.3-2-1.2-2.9-3.2-3.2 2-.3 2.9-1.2 3.2-3.2M18 15.5c.25 1.8 1.1 2.7 3 3-1.9.3-2.75 1.2-3 3-.25-1.8-1.1-2.7-3-3 1.9-.3 2.75-1.2 3-3",
  key: "M11.34 10.8H21v5.4h-2v-3h-1v2.3h-1.5v-2.3h-5.16a4.5 4.5 0 1 1 0-2.4M7 10.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6",
  coin: "M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19M11 8.5v7h2v-7z",
  laurel:
    "M7.7 18.9Q5.5 20.3 4.2 18.2 6.3 17.2 7.7 18.9zM5.5 15.7Q3.2 16.6 2 14.4 4.3 13.8 5.5 15.7zM4.4 11.4Q2.2 11.6 1.6 9.4 3.9 9.3 4.4 11.4zM4.5 6.6Q3.9 4.1 5.6 2.6 6.4 4.8 4.5 6.6zM6.3 17.2Q6.9 15.1 8.8 14.6 8.6 16.6 6.3 17.2zM16.3 18.9Q18.5 20.3 19.8 18.2 17.7 17.2 16.3 18.9zM18.5 15.7Q20.8 16.6 22 14.4 19.7 13.8 18.5 15.7zM19.6 11.4Q21.8 11.6 22.4 9.4 20.1 9.3 19.6 11.4zM19.5 6.6Q20.1 4.1 18.4 2.6 17.6 4.8 19.5 6.6zM17.7 17.2Q17.1 15.1 15.2 14.6 15.4 16.6 17.7 17.2z",
};

/** Lines cut into the fill (wing cases, gills, a spiral, a ring) */
export const PACK_CUTS: Partial<Record<PackBadgeName, string>> = {
  beetle: "M12 8.2v13",
  bee: "M7.9 12.6h8.2M8 16h8",
  snail: "M13.5 11a1.6 1.6 0 1 1 1.6 1.6 3.3 3.3 0 1 1-3.3-3.3",
  fish: "M10.5 9.2c1 1.8 1 3.8 0 5.6",
  parrot: "M17.4 7.6c.6 1.1.6 2.3.2 3.4",
  rose: "M7.4 6.6c2.3.2 4.6 1.8 4.6 4.6M16.6 6.6c-2.3.2-4.6 1.8-4.6 4.6M9.6 3.4c1.7.6 2.4 1.8 2.4 3.1",
  tree: "M12 15v-4.5m0 2.3 2.2-2.2M12 14l-2.2-2.2",
  medal: "M12 12.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  ring: "M7.2 4.9h9.6",
  coin: "M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13",
};

/** Lines in the badge's own colour, with their width */
export const PACK_STROKES: Partial<
  Record<PackBadgeName, { d: string; width: number }>
> = {
  beetle: {
    d: "M6.8 11 4 9.5M6.6 14.5H3.5M7 18l-2.8 1.6M17.2 11 20 9.5M17.4 14.5h3.1M17 18l2.8 1.6M10.7 3.4 9.5 1.8M13.3 3.4l1.2-1.6",
    width: 1.5,
  },
  spider: {
    d: "M9 10.8 5.5 8l-1-3.5M8.2 13.2H4.2L2.5 15M8.4 15.6 5 17l-1.5 3.5M10.2 17.6 8.5 21M15 10.8 18.5 8l1-3.5M15.8 13.2h4l1.7 1.8M15.6 15.6 19 17l1.5 3.5M13.8 17.6l1.7 3.4",
    width: 1.5,
  },
  butterfly: { d: "M11.5 7.8 10 5M12.5 7.8 14 5", width: 1.4 },
  snail: { d: "M3.8 10.5 3 8M5.2 10.5 6 8", width: 1.4 },
  bee: { d: "M11 8 9.8 5.6M13 8l1.2-2.4", width: 1.4 },
  ant: {
    d: "M10.4 9.5 6 7.5M10.3 10.8 5.5 12.5M10.8 11.6 7 16.5M13.6 9.5 18 7.5M13.7 10.8l4.8 1.7M13.2 11.6l3.8 4.9M11 3.3 9.5 1.5M13 3.3l1.5-1.8",
    width: 1.4,
  },
  rose: { d: "M12 13.5V22", width: 2 },
  clover: { d: "M12 11.5v3c0 2.6 1 4.8 3 6.8", width: 2 },
  tulip: { d: "M12 15.5V22", width: 2 },
  laurel: {
    d: "M11 21C6 19 3.5 14 4.5 6M13 21c5-2 7.5-7 6.5-15",
    width: 1.6,
  },
};

/** Shapes that overlap their own parts: filled whole, with no cut-outs */
const NONZERO = new Set<string>(["laurel", "sparkles"]);

const isPack = (name: ServerTagBadgeName): name is PackBadgeName =>
  name in PACK_PATHS;

/**
 * A server tag's badge: a base badge (the team badges) or one of the packs.
 * An unknown name draws the shield, as the server falls back.
 */
export function ServerTagBadge(props: {
  name?: string | null;
  size?: number;
  class?: string;
}) {
  const name = () => serverTagBadgeOf(props.name);
  const path = () => {
    const value = name();
    return isPack(value) ? PACK_PATHS[value] : BADGE_PATHS[value];
  };
  const cut = () => {
    const value = name();
    return isPack(value) ? PACK_CUTS[value] : BADGE_CUTS[value];
  };
  const stroke = () => {
    const value = name();
    if (isPack(value)) return PACK_STROKES[value];
    const d = BADGE_STROKES[value];
    return d ? { d, width: 2 } : undefined;
  };

  return (
    <svg
      class={props.class}
      width={props.size ?? 12}
      height={props.size ?? 12}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-server-tag-badge={name()}
    >
      <path
        d={path()}
        fill-rule={NONZERO.has(name()) ? "nonzero" : "evenodd"}
      />
      {cut() && (
        <path
          d={cut()}
          fill="none"
          stroke="var(--team-badge-cut, rgb(0 0 0 / 35%))"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      )}
      {stroke() && (
        <path
          d={stroke()!.d}
          fill="none"
          stroke="currentColor"
          stroke-width={stroke()!.width}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      )}
    </svg>
  );
}

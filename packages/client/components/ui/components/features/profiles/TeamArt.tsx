import { Show, createSignal } from "solid-js";

import { styled } from "styled-system/jsx";

import { teamColour } from "@revolt/client/teams";

import { TeamBadge } from "./TeamBadge";

/**
 * A team's banner: the picture its captain uploaded or, without one (or if
 * it fails to load), a banner drawn from the team colour: a soft gradient,
 * a fine pattern of dots and the tag's badge, large and faint, at the end.
 * Never an empty grey box. Fills its parent.
 */
export function TeamArt(props: {
  team: {
    _id?: string;
    name: string;
    tag?: string;
    tag_colour?: string | null;
    tag_badge?: string | null;
  };
  /** Address of the uploaded banner (only while its level allows one) */
  banner?: string;
  /** Whether the team's level allows its own colour */
  colourAllowed?: boolean;
  /** Load at once (the page's own banner) */
  eager?: boolean;
}) {
  const [failed, setFailed] = createSignal(false);
  const colour = () => teamColour(props.team, props.colourAllowed ?? true);

  return (
    <Frame
      aria-hidden="true"
      data-team-art={props.banner && !failed() ? "banner" : "drawn"}
      style={{ "--team-colour": colour() }}
    >
      <Show
        when={props.banner && !failed()}
        fallback={
          <Drawn>
            <TeamBadge name={props.team.tag_badge} size={96} />
          </Drawn>
        }
      >
        <img
          src={props.banner}
          alt=""
          loading={props.eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
        />
      </Show>
    </Frame>
  );
}

const Frame = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    overflow: "hidden",
    background: "var(--team-colour)",
    "& > img": {
      display: "block",
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
  },
});

const Drawn = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    // light from the start corner, deeper towards the end; dots over it
    backgroundImage: [
      "radial-gradient(circle, rgb(255 255 255 / 16%) 1px, transparent 1.4px)",
      "radial-gradient(120% 140% at 0% 0%, rgb(255 255 255 / 26%), transparent 55%)",
      "linear-gradient(135deg, color-mix(in srgb, var(--team-colour) 92%, #fff), color-mix(in srgb, var(--team-colour) 58%, #000))",
    ].join(", "),
    backgroundSize: "12px 12px, 100% 100%, 100% 100%",
    "[dir=rtl] &": {
      backgroundImage: [
        "radial-gradient(circle, rgb(255 255 255 / 16%) 1px, transparent 1.4px)",
        "radial-gradient(120% 140% at 100% 0%, rgb(255 255 255 / 26%), transparent 55%)",
        "linear-gradient(225deg, color-mix(in srgb, var(--team-colour) 92%, #fff), color-mix(in srgb, var(--team-colour) 58%, #000))",
      ].join(", "),
    },
    // the dots fade out towards the start, where the logo sits
    "& > svg": {
      position: "absolute",
      insetInlineEnd: "-10px",
      top: "50%",
      transform: "translateY(-50%) rotate(-12deg)",
      color: "rgb(255 255 255 / 16%)",
      "--team-badge-cut": "transparent",
    },
  },
});

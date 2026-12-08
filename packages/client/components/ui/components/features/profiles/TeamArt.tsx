import { Show, createSignal } from "solid-js";

import { styled } from "styled-system/jsx";

import { type Team, teamLook } from "@revolt/client/teams";

/**
 * A team's banner: the picture its captain uploaded or, without one (or if
 * it fails to load), a banner drawn from the team colour: a two-stop
 * gradient and a fine grid of dots, as tournaments draw theirs. Never an
 * empty grey box. Fills its parent.
 */
export function TeamArt(props: {
  team: {
    _id?: string;
    name: string;
    tag?: string;
    tag_colour?: string | null;
    tag_badge?: string | null;
  } & Partial<Pick<Team, "limits" | "plus" | "perks" | "level">>;
  /** Address of the uploaded banner (only while its level allows one) */
  banner?: string;
  /** Whether the team's own colour shows; by default its level decides */
  colourAllowed?: boolean;
  /** Load at once (the page's own banner) */
  eager?: boolean;
}) {
  const [failed, setFailed] = createSignal(false);
  const colour = () => teamLook(props.team, props.colourAllowed).colour;

  return (
    <Frame
      aria-hidden="true"
      data-team-art={props.banner && !failed() ? "banner" : "drawn"}
      style={{ "--team-colour": colour() }}
    >
      <Show when={props.banner && !failed()} fallback={<Drawn />}>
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

/**
 * The fallback banner, shared with tournaments: a two-stop gradient from the
 * team colour and a 6 % grid of dots. No glyph over it.
 */
const Drawn = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    backgroundImage: [
      "radial-gradient(circle, rgb(255 255 255 / 6%) 1px, transparent 1.5px)",
      "linear-gradient(135deg, var(--team-colour), color-mix(in srgb, var(--team-colour) 55%, #000))",
    ].join(", "),
    backgroundSize: "12px 12px, 100% 100%",
    "[dir=rtl] &": {
      backgroundImage: [
        "radial-gradient(circle, rgb(255 255 255 / 6%) 1px, transparent 1.5px)",
        "linear-gradient(225deg, var(--team-colour), color-mix(in srgb, var(--team-colour) 55%, #000))",
      ].join(", "),
    },
  },
});

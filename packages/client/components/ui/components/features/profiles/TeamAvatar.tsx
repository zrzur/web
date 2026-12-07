import { Show, createSignal } from "solid-js";

import { styled } from "styled-system/jsx";

import { teamColour, teamMonogram } from "@revolt/client/teams";

/**
 * A team's logo or, without one (or if it fails to load), its monogram on
 * the team colour: never an empty grey square. A rounded square, the same
 * corners as a server's icon (Avatar's `rounded-square` on its 32 grid).
 */
export function TeamAvatar(props: {
  team: { _id?: string; name: string; tag_colour?: string | null };
  /** The logo's address, when it has one */
  url?: string;
  size: number;
  /** Whether the team's level allows its own colour */
  colourAllowed?: boolean;
}) {
  const [failed, setFailed] = createSignal<string>();
  const colour = () => teamColour(props.team, props.colourAllowed ?? true);
  const letters = () => teamMonogram(props.team.name);

  return (
    <Frame
      style={{
        width: `${props.size}px`,
        height: `${props.size}px`,
        "border-radius": `calc(var(--borderRadius-md, 8px) * ${props.size / 32})`,
        "--team-colour": colour(),
      }}
    >
      <Show
        when={props.url && failed() !== props.url}
        fallback={
          <Monogram
            data-team-monogram={letters()}
            dir="auto"
            style={{
              "font-size": `${Math.round(props.size * ([...letters()].length > 1 ? 0.36 : 0.44))}px`,
            }}
          >
            {letters()}
          </Monogram>
        }
      >
        <img
          src={props.url}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(props.url)}
        />
      </Show>
    </Frame>
  );
}

const Frame = styled("span", {
  base: {
    display: "inline-block",
    flexShrink: 0,
    overflow: "hidden",
    lineHeight: 0,
    verticalAlign: "middle",
    "& > img": {
      display: "block",
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
  },
});

const Monogram = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
    fontWeight: 800,
    lineHeight: 1,
    letterSpacing: "0.02em",
    color: "#fff",
    background:
      "radial-gradient(120% 90% at 20% 0%, rgb(255 255 255 / 28%), transparent 60%), linear-gradient(145deg, var(--team-colour), color-mix(in srgb, var(--team-colour) 62%, #000))",
    textShadow: "0 1px 1px rgb(0 0 0 / 25%)",
    userSelect: "none",
  },
});

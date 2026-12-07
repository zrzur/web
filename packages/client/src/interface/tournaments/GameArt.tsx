import { Show, createEffect, createSignal, on } from "solid-js";

import { styled } from "styled-system/jsx";

import { useInstance } from "@revolt/instance";

import { type Tournament, fileUrl } from "./tournamentApi";

type WithGame = Pick<Tournament, "game"> & {
  game_ref?: Tournament["game_ref"];
};

/** The game's name: the catalogue's when one was picked */
export function gameName(tournament: WithGame) {
  return tournament.game_ref?.name || tournament.game.name;
}

/**
 * Up to two letters for a game without a picture: the first letter of the
 * first two words ("Rocket League" → "RL"), or the first two of a single
 * word ("Chess" → "CH"). Works on letters, not UTF-16 units, so Arabic and
 * emoji are not cut in half.
 */
export function gameInitials(name: string) {
  const words = name
    .trim()
    .split(/[\s\-_:·.]+/u)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (!words.length) return "?";
  const letters =
    words.length === 1
      ? Array.from(words[0]).slice(0, 2)
      : [Array.from(words[0])[0], Array.from(words[1])[0]];
  return letters.join("").toLocaleUpperCase();
}

/**
 * A steady hue for a game's name, so the same game always has the same
 * colour without a picture (FNV-1a over the lower-cased name)
 */
export function gameHue(name: string) {
  let hash = 0x811c9dc5;
  for (const char of name.trim().toLowerCase()) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 360;
}

/** Pictures for a tournament's game, best first */
export function gamePictures(
  tournament: WithGame,
  mediaUrl: string,
  prefer: "cover" | "icon",
) {
  const ref = tournament.game_ref;
  const uploaded = fileUrl(mediaUrl, tournament.game.icon, "icons");
  const list =
    prefer === "cover"
      ? [ref?.cover, ref?.icon, uploaded]
      : [ref?.icon, ref?.cover, uploaded];
  return list.filter((url): url is string => !!url);
}

/**
 * The game's picture as a square mark: the catalogue's art, an uploaded
 * icon, or else the game's initials on a colour of its own. A picture that
 * fails to load falls through to the next.
 */
export function GameArt(props: {
  tournament: WithGame;
  /** Width and height in pixels */
  size: number;
  /** Corner radius; 10px (the app's small radius) by default */
  radius?: string;
}) {
  const instance = useInstance();
  const [failed, setFailed] = createSignal(0);
  const pictures = () =>
    gamePictures(
      props.tournament,
      instance.mediaUrl,
      props.size >= 48 ? "cover" : "icon",
    );
  createEffect(on(pictures, () => setFailed(0), { defer: true }));
  const picture = () => pictures()[failed()];
  const name = () => gameName(props.tournament);

  return (
    <Mark
      aria-hidden="true"
      data-testid="game-art"
      data-initials={picture() ? undefined : ""}
      style={{
        width: `${props.size}px`,
        height: `${props.size}px`,
        "border-radius": props.radius ?? "10px",
        "font-size": `${Math.round(props.size * 0.36)}px`,
        "--game-hue": String(gameHue(name())),
      }}
    >
      <Show when={picture()} fallback={gameInitials(name())}>
        {(url) => (
          <img
            src={url()}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(failed() + 1)}
          />
        )}
      </Show>
    </Mark>
  );
}

const Mark = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    background: "var(--z-tile-bg, var(--z-bg-input))",
    fontWeight: 700,
    letterSpacing: "0.02em",
    lineHeight: 1,
    userSelect: "none",
    // the game's own colour: a deep tone of its hue, light letters on it
    "&[data-initials]": {
      background: "hsl(var(--game-hue) 42% 30%)",
      color: "hsl(var(--game-hue) 70% 90%)",
    },
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      display: "block",
    },
  },
});

/**
 * The header's cover strip, when the catalogue has art for the game; a
 * tournament without it shows no strip at all
 */
export function GameCover(props: { tournament: WithGame }) {
  const [failed, setFailed] = createSignal(false);
  const cover = () => props.tournament.game_ref?.cover;
  createEffect(on(cover, () => setFailed(false), { defer: true }));
  return (
    <Show when={cover() && !failed()}>
      <Cover data-testid="game-cover" aria-hidden="true">
        <img
          src={cover()!}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      </Cover>
    </Show>
  );
}

const Cover = styled("div", {
  base: {
    position: "relative",
    height: "132px",
    marginBlockEnd: "-48px",
    overflow: "hidden",
    borderStartStartRadius: "inherit",
    borderStartEndRadius: "inherit",
    background: "var(--z-tile-bg, var(--z-bg-input))",
    _phone: { height: "104px", marginBlockEnd: "-40px" },
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: "center 30%",
      display: "block",
    },
    // the art fades into the card, so the text under it stays readable
    _after: {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(to bottom, transparent 20%, var(--z-box-bg) 100%)",
    },
  },
});

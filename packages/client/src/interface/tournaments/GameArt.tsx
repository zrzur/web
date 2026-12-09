import { Show, createEffect, createSignal, on } from "solid-js";

import { styled } from "styled-system/jsx";

import { useInstance } from "@revolt/instance";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type Game,
  type Tournament,
  fileUrl,
  tournamentApi,
} from "./tournamentApi";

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
  const known = KNOWN[normal(name)];
  if (known) return known.short;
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
 * The hues a game may get without a picture: a small curated set that sits
 * well on the dark surfaces (no raw hash colours, layout spec §3)
 */
export const GAME_HUES = [212, 262, 328, 12, 32, 148, 184, 236] as const;

const normal = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s:_-]+/g, " ");

/** Well-known games: the short name players use, and the game's own hue */
const KNOWN: Record<string, { short: string; hue: number }> = {
  "league of legends": { short: "LoL", hue: 212 },
  "counter strike 2": { short: "CS2", hue: 32 },
  cs2: { short: "CS2", hue: 32 },
  "counter strike": { short: "CS", hue: 32 },
  valorant: { short: "VAL", hue: 12 },
  "rocket league": { short: "RL", hue: 236 },
  "dota 2": { short: "DOTA", hue: 12 },
  fortnite: { short: "FN", hue: 262 },
  "apex legends": { short: "APEX", hue: 12 },
  "overwatch 2": { short: "OW2", hue: 32 },
  "call of duty": { short: "CoD", hue: 148 },
  "ea sports fc": { short: "FC", hue: 148 },
  "ea sports fc 25": { short: "FC25", hue: 148 },
  pubg: { short: "PUBG", hue: 32 },
  "pubg mobile": { short: "PUBG", hue: 32 },
  minecraft: { short: "MC", hue: 148 },
  "free fire": { short: "FF", hue: 32 },
  "street fighter 6": { short: "SF6", hue: 328 },
  "tekken 8": { short: "T8", hue: 12 },
  "mobile legends": { short: "MLBB", hue: 212 },
  "clash royale": { short: "CR", hue: 212 },
  "brawl stars": { short: "BS", hue: 32 },
  "rainbow six siege": { short: "R6", hue: 236 },
  chess: { short: "CH", hue: 184 },
};

/**
 * A steady hue for a game's name, so the same game always has the same
 * colour without a picture: the game's own when it is well known, else one
 * of the curated hues picked by its name (FNV-1a over the lower-cased name)
 */
export function gameHue(name: string) {
  const known = KNOWN[normal(name)];
  if (known) return known.hue;
  let hash = 0x811c9dc5;
  for (const char of name.trim().toLowerCase()) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return GAME_HUES[(hash >>> 0) % GAME_HUES.length];
}

/**
 * A banner without a picture (Discover cards, layout spec §3): two stops of
 * the game's hue and a 6 % dot grid; no glyph on top
 */
export function gameBanner(name: string) {
  const hue = gameHue(name);
  return [
    "radial-gradient(rgb(255 255 255 / 6%) 1px, transparent 1.4px) 0 0 / 12px 12px",
    `linear-gradient(135deg, hsl(${hue} 46% 32%), hsl(${(hue + 24) % 360} 42% 17%))`,
  ].join(", ");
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
 * A tournament made without picking a game from the catalogue has only a
 * name; look the name up once per session and keep the catalogue game whose
 * name is the same, so the art shows instead of letters (owner, 2026-12-07).
 * Only an exact name counts: a near match would show another game's art.
 */
const lookedUp = new Map<string, Promise<Game | undefined>>();

function catalogueGame(
  search: (name: string) => Promise<Game[]>,
  name: string,
): Promise<Game | undefined> {
  const key = normal(name);
  if (key.length < 2) return Promise.resolve(undefined);
  let found = lookedUp.get(key);
  if (!found) {
    found = search(name)
      .then((games) => games.find((game) => normal(game.name) === key))
      .catch(() => undefined);
    lookedUp.set(key, found);
  }
  return found;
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
  const [found, setFound] = createSignal<Game>();
  const prefer = () => (props.size >= 48 ? "cover" : "icon");
  const own = () => gamePictures(props.tournament, instance.mediaUrl, prefer());
  // no picture of its own: ask the catalogue by name (signed in only)
  createEffect(
    on(
      () => [own().length, gameName(props.tournament)] as const,
      ([count, name]) => {
        setFound(undefined);
        if (count || !instance.client?.user) return;
        void catalogueGame(
          (query) => tournamentApi(instance.client).searchGames(query, 5),
          name,
        ).then((game) => {
          if (game && gameName(props.tournament) === name) setFound(game);
        });
      },
    ),
  );
  const pictures = () => {
    const list = own();
    const game = found();
    if (list.length || !game) return list;
    return (
      prefer() === "cover" ? [game.cover, game.icon] : [game.icon, game.cover]
    ).filter((url): url is string => !!url);
  };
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
        "font-size": `${Math.round(
          props.size * (gameInitials(name()).length > 2 ? 0.28 : 0.36),
        )}px`,
        "--game-hue": String(gameHue(name())),
      }}
    >
      <Show
        when={picture()}
        fallback={
          // no art anywhere: the game's colour and a controller, not letters
          // (owner, 2026-12-07: "VAL" and "CH" read as placeholders)
          <Icon
            name="game-controller"
            size={Math.max(16, Math.round(props.size * 0.5))}
          />
        }
      >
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
    // with a light from the top corner and a faint inner ring
    "&[data-initials]": {
      background:
        "linear-gradient(145deg, hsl(var(--game-hue) 48% 38%), hsl(var(--game-hue) 44% 22%))",
      boxShadow: "inset 0 0 0 1px hsl(var(--game-hue) 70% 80% / 0.18)",
      color: "hsl(var(--game-hue) 70% 92%)",
      "--z-icon-color": "hsl(var(--game-hue) 70% 92%)",
      letterSpacing: "0",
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
  const instance = useInstance();
  const [failed, setFailed] = createSignal(false);
  // the catalogue's wide art, sharp; else the tournament's own picture,
  // blurred into a wash; else the game's colour (owner, 2026-12-07: every
  // tournament has its band)
  const cover = () => props.tournament.game_ref?.cover;
  // no picture of its own: the catalogue's, as the mark beside it shows
  const [found, setFound] = createSignal<Game>();
  createEffect(
    on(
      () => gameName(props.tournament),
      (name) => {
        setFound(undefined);
        if (cover() || !instance.client?.user) return;
        void catalogueGame(
          (query) => tournamentApi(instance.client).searchGames(query, 5),
          name,
        ).then((game) => {
          if (game && gameName(props.tournament) === name) setFound(game);
        });
      },
    ),
  );
  const soft = () =>
    found()?.cover ??
    gamePictures(props.tournament, instance.mediaUrl, "icon")[0] ??
    found()?.icon;
  createEffect(on(cover, () => setFailed(false), { defer: true }));
  const sharp = () => !!cover() && !failed();
  const src = () => (sharp() ? cover() : soft());
  // the catalogue's wide art found by name is as good as a picked game's
  const soften = () =>
    !sharp() && !(found()?.cover && src() === found()?.cover);
  return (
    <Cover
      data-testid={sharp() ? "game-cover" : "game-band"}
      data-soft={soften() ? "" : undefined}
      aria-hidden="true"
      style={{ "--cover-fallback": gameBanner(gameName(props.tournament)) }}
    >
      <Show when={src()} keyed>
        {(url) => (
          <img
            src={url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => sharp() && setFailed(true)}
          />
        )}
      </Show>
    </Cover>
  );
}

const Cover = styled("div", {
  base: {
    position: "relative",
    height: "150px",
    marginBlockEnd: "-46px",
    overflow: "hidden",
    borderStartStartRadius: "inherit",
    borderStartEndRadius: "inherit",
    background: "var(--cover-fallback, var(--z-bg-input))",
    _phone: { height: "112px", marginBlockEnd: "-36px" },
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: "center 30%",
      display: "block",
    },
    // no wide art: the square picture, blown up and blurred into colour
    "&[data-soft] img": {
      filter: "blur(28px) saturate(1.35)",
      transform: "scale(1.5)",
      opacity: 0.75,
    },
    // the art melts into the box (a mask, so no seam against the box's
    // own two-tone fill); a light shade on top keeps the buttons readable
    maskImage: "linear-gradient(to bottom, black 25%, transparent 100%)",
    _after: {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(to bottom, rgb(0 0 0 / 0.22), transparent 45%)",
    },
  },
});

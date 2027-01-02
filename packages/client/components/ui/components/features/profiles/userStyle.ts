import { type JSX, createSignal } from "solid-js";
import { askAgainAfter } from "./askAgain";

import { saveData } from "../../../../common/lib/saveData";

/**
 * A user's chosen look, as stored by the API on the user object
 * (`style`). The server only accepts the ids and `#rrggbb` colours below,
 * so these values are safe to put into inline styles.
 */
export type UserStyle = {
  theme?: string[];
  name_font?: string;
  name_colour?: string[];
  /** one of `NAME_EFFECTS`, drawn on top of the colour */
  name_effect?: string;
  /** `c:<id>` of a community decoration */
  decoration?: string;
  /** image of a community decoration (filled in by the server) */
  decoration_file?: string;
  /** `c:<id>` of a community nameplate */
  nameplate?: string;
  /** image of a community nameplate (filled in by the server) */
  nameplate_file?: string;
  /** `c:<id>` of a community effect */
  effect?: string;
  /** file of a community effect (filled in by the server) */
  effect_file?: string;
  /** frame around the whole profile card: `c:<id>` of a community frame */
  profile_frame?: string;
  /** image of a community frame (filled in by the server) */
  profile_frame_file?: string;
};

/** Read the style the API attached to a user (absent on older servers) */
export function userStyleOf(user: unknown): UserStyle | undefined {
  const style = (user as { style?: UserStyle } | undefined)?.style;
  if (!style || typeof style !== "object") return undefined;
  // Every design is a community one (`c:<id>`). Anything else is a design
  // Zrzur no longer ships (the built-in ones were removed on 2026-11-26):
  // it counts as none, so it draws nothing and saving still works.
  const { decoration, nameplate, effect, profile_frame } = style;
  const stale = (value: string | undefined) =>
    !!value && !isCommunityRef(value);
  const staleDecoration = stale(decoration);
  const stalePlate = stale(nameplate);
  const staleEffect = stale(effect);
  const staleFrame = stale(profile_frame);
  if (!staleDecoration && !stalePlate && !staleEffect && !staleFrame)
    return style;
  const rest = { ...style };
  if (staleDecoration) {
    delete rest.decoration;
    delete rest.decoration_file;
  }
  if (stalePlate) {
    delete rest.nameplate;
    delete rest.nameplate_file;
  }
  if (staleEffect) {
    delete rest.effect;
    delete rest.effect_file;
  }
  if (staleFrame) {
    delete rest.profile_frame;
    delete rest.profile_frame_file;
  }
  return rest;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const colours = (list: unknown, most = 2) =>
  Array.isArray(list) ? list.filter((c) => HEX.test(c)).slice(0, most) : [];

/** Effects a display name can wear (same ids as the API's allow-list) */
export const NAME_EFFECTS = [
  "halo",
  "edge",
  "lifted",
  "jelly",
  "sheen",
] as const;
export type NameEffect = (typeof NAME_EFFECTS)[number];

/** Most colours in a name: three to five make a spectrum */
export const NAME_MAX_COLOURS = 5;

/** How this viewer sees names, kept in step by `useNameStyleSync` */
const [nameView, setNameView] = createSignal({
  /** "Show name styles" is off: every name is plain */
  plain: false,
  /** light surfaces: colours are darkened until they read */
  light: false,
  /** reduced motion or no motion: nothing moves */
  still: false,
});
export { setNameView };

const rgb = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const luminance = (channels: number[]) => {
  const [r, g, b] = channels.map((value) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const toHex = (channels: number[]) =>
  "#" +
  channels
    .map((v) => Math.round(Math.max(0, v)).toString(16).padStart(2, "0"))
    .join("");

/**
 * A name colour for light surfaces: the same hue, darkened step by step until
 * it reads at 4.5:1 on the darkest light surface (the rail, #E4E6F0), so it
 * reads on every lighter one too. Dark colours stay as they are.
 */
export function nameColourForLight(hex: string) {
  const base = rgb(hex);
  const rail = luminance(rgb("#E4E6F0")) + 0.05;
  const reads = (c: number[]) => rail / (luminance(c) + 0.05) >= 4.5;
  for (let k = 1; k > 0; k -= 0.02) {
    // judge the rounded colour that will be drawn, not the exact one
    const shade = toHex(base.map((v) => v * k));
    if (reads(rgb(shade))) return shade;
  }
  return "#000000";
}

/**
 * The line round cartoon letters, or the shadow of a pop, in the colour the
 * person chose for it:
 * deepened only as far as it takes to set it off from the letters it lies on.
 * The same rule as the desktop app's `tone::outline`.
 */
export function nameOutline(line: string, letters: string) {
  const [from, to] = [rgb(line), rgb("#0a0618")];
  const fill = luminance(rgb(letters)) + 0.05;
  for (let k = 0; k <= 8; k++) {
    const shade = toHex(from.map((v, i) => v + ((to[i] - v) * k) / 10));
    const own = luminance(rgb(shade)) + 0.05;
    if (Math.max(own, fill) / Math.min(own, fill) >= 2.6)
      return k ? shade : line;
  }
  return "#0a0618";
}

/**
 * A name colour for dark surfaces: as chosen when it reads at 3:1 on the
 * app's page, else lightened step by step until it does (black names were
 * gone in the chat). The same rule as the desktop app's `tone::on_page`.
 */
export function nameColourForDark(hex: string) {
  const base = rgb(hex);
  const page = luminance(rgb("#12121C")) + 0.05;
  const reads = (c: number[]) => (luminance(c) + 0.05) / page >= 3;
  if (reads(base)) return hex;
  for (let k = 0.02; k < 1; k += 0.02) {
    const shade = toHex(base.map((v) => v + (255 - v) * k));
    if (reads(rgb(shade))) return shade;
  }
  return "#ffffff";
}

/**
 * The bright band a sheen passes over the letters. On dark surfaces it is the
 * colour mixed with white. On light surfaces white would make the letters
 * vanish, so it is the lightest tint of the colour that still reads at 4.5:1
 * (the same rule as `nameColourForLight`).
 */
export function sheenHighlight(hex: string, light: boolean) {
  if (!light) return `color-mix(in srgb, ${hex} 30%, #fff)`;
  const tint = toHex(rgb(hex).map((v) => v + (255 - v) * 0.5));
  return nameColourForLight(tint);
}

/**
 * The keyframes of the names that move (a flowing spectrum, a passing sheen),
 * loaded the first time one moves: lists never ask for motion, so most
 * people never download them.
 */
let nameMotion: Promise<unknown> | undefined;
const loadNameMotion = () => (nameMotion ??= import("./nameEffects.css"));

/** Keeps Arabic in Zrzur's own face when a font has no Arabic of its own */
const ARABIC = "'IBM Plex Sans Arabic'";

/**
 * A font with a character of its own, made for names: a Latin face and an
 * Arabic face of the same mood in one file (`nameFonts/`, the same files as
 * in the desktop app, whose `assets/fonts/names/build_display.py` makes
 * them), so an Arabic name is as special as a Latin one.
 */
const display = (
  id: string,
  file: () => Promise<{ default: string }>,
  fallback = "sans-serif",
) => {
  const name = `Zrzur Name ${id[0].toUpperCase()}${id.slice(1)}`;
  return {
    id,
    family: `'${name}', ${ARABIC}, ${fallback}`,
    weight: 700,
    load: async () => {
      if (typeof FontFace === "undefined") return;
      const face = new FontFace(name, `url("${(await file()).default}")`, {
        weight: "700",
        display: "swap",
      });
      document.fonts.add(await face.load());
    },
  };
};

/**
 * Display-name fonts: what ships with the system, and open fonts already in
 * the app (all SIL OFL 1.1, `@fontsource/*` in docs/THIRD-PARTY-LICENSES.md), each
 * loaded the first time a name uses it.
 */
export const NAME_FONTS: {
  id: string;
  family: string;
  weight?: number;
  extra?: JSX.CSSProperties;
  load?: () => Promise<unknown>;
}[] = [
  { id: "default", family: "inherit" },
  display("bubble", () => import("./nameFonts/name-bubble.woff2?url")),
  display("hero", () => import("./nameFonts/name-hero.woff2?url")),
  display("castle", () => import("./nameFonts/name-castle.woff2?url"), "serif"),
  display("rocker", () => import("./nameFonts/name-rocker.woff2?url"), "serif"),
  display("spooky", () => import("./nameFonts/name-spooky.woff2?url")),
  display("orbit", () => import("./nameFonts/name-orbit.woff2?url")),
  display(
    "journal",
    () => import("./nameFonts/name-journal.woff2?url"),
    "cursive",
  ),
  display("block", () => import("./nameFonts/name-block.woff2?url")),
  display("royal", () => import("./nameFonts/name-royal.woff2?url"), "serif"),
  display("jolly", () => import("./nameFonts/name-jolly.woff2?url")),
  { id: "bold", family: "inherit", weight: 800 },
  {
    id: "serif",
    family: `Georgia, 'Times New Roman', 'Noto Serif', ${ARABIC}, serif`,
    weight: 700,
  },
  {
    id: "mono",
    family: `'JetBrains Mono', ${ARABIC}, monospace`,
    weight: 700,
    load: () => import("@fontsource/jetbrains-mono/700.css"),
  },
  display(
    "script",
    () => import("./nameFonts/name-script.woff2?url"),
    "cursive",
  ),
  display(
    "pixel",
    () => import("./nameFonts/name-pixel.woff2?url"),
    "monospace",
  ),
  {
    id: "wide",
    family: "inherit",
    weight: 800,
    extra: { "text-transform": "uppercase", "letter-spacing": "0.14em" },
  },
  {
    id: "rounded",
    family: `'Nunito', 'Varela Round', 'Arial Rounded MT Bold', ${ARABIC}, system-ui, sans-serif`,
    weight: 800,
    load: () => import("@fontsource/nunito/800.css"),
  },
  {
    id: "geo",
    family: `'Outfit', ${ARABIC}, sans-serif`,
    weight: 700,
    load: () => import("@fontsource/outfit/700.css"),
  },
  {
    id: "modern",
    family: `'Poppins', ${ARABIC}, sans-serif`,
    weight: 700,
    load: () => import("@fontsource/poppins/700.css"),
  },
  {
    id: "elegant",
    family: `'Raleway', ${ARABIC}, sans-serif`,
    weight: 700,
    extra: { "letter-spacing": "0.02em" },
    load: () => import("@fontsource/raleway/700.css"),
  },
  {
    id: "strong",
    family: `'Montserrat', ${ARABIC}, sans-serif`,
    weight: 800,
    load: () => import("@fontsource/montserrat/800.css"),
  },
  {
    id: "clear",
    family: `'Lexend', ${ARABIC}, sans-serif`,
    weight: 700,
    load: () => import("@fontsource/lexend/700.css"),
  },
  {
    id: "soft",
    family: "'Rubik', sans-serif",
    weight: 700,
    load: () => import("@fontsource/rubik/700.css"),
  },
  {
    id: "slab",
    family: `'Bitter', ${ARABIC}, serif`,
    weight: 700,
    load: () => import("@fontsource/bitter/700.css"),
  },
  {
    id: "classic",
    family: `'IBM Plex Serif', ${ARABIC}, serif`,
    weight: 700,
    load: () => import("@fontsource/ibm-plex-serif/700.css"),
  },
  {
    id: "comic",
    family: `'Comic Neue', ${ARABIC}, cursive`,
    weight: 700,
    load: () => import("@fontsource/comic-neue/700.css"),
  },
  {
    id: "typewriter",
    family: `'Space Mono', ${ARABIC}, monospace`,
    weight: 700,
    load: () => import("@fontsource/space-mono/700.css"),
  },
  {
    id: "code",
    family: `'Fira Code', ${ARABIC}, monospace`,
    weight: 700,
    load: () => import("@fontsource/fira-code/700.css"),
  },
  {
    id: "kufi",
    family: "'Noto Sans Arabic', sans-serif",
    weight: 700,
    load: () => import("@fontsource/noto-sans-arabic/arabic-700.css"),
  },
];

const loadedFonts = new Set<string>();

/** How far a fill reaches past the line above and below, in em */
const LOW = 0.22;

/** Fetch a name's font once, the first time a name is drawn with it */
function loadNameFont(font: (typeof NAME_FONTS)[number]) {
  if (!font.load || loadedFonts.has(font.id)) return;
  loadedFonts.add(font.id);
  void font.load().catch(() => loadedFonts.delete(font.id));
}

/**
 * Inline style for a display name in this user's chosen font, colours and
 * effect.
 *
 * - `colour: false` keeps someone else's colour (a server role): the font and
 *   the effects that need no colour of their own (halo, edge, lifted, jelly) stay.
 * - `ink` is that colour, when it is one plain colour: the effect is then
 *   drawn round each letter in it (a text shadow), not round the whole name
 *   as a filter (owner, 2026-11-29: "only on the letters").
 * - `moving` lets a spectrum flow and a sheen pass. Only single places ask for
 *   it (a profile, the editor); lists stay on one still frame, so a member
 *   list costs nothing to keep.
 * - `surface` and `always` are for previews: draw for that surface, and
 *   ignore the viewer's "Show name styles" switch.
 */
export function nameStyle(
  style: UserStyle | undefined,
  options: {
    colour?: boolean;
    moving?: boolean;
    surface?: "light" | "dark";
    always?: boolean;
    ink?: string;
  } = {},
): JSX.CSSProperties {
  if (!style) return {};
  const view = nameView();
  if (view.plain && !options.always) return {};
  const css: JSX.CSSProperties = {};
  const font = NAME_FONTS.find((f) => f.id === style.name_font);
  if (font && font.id !== "default") {
    // Save data: the font file is not downloaded; the name shows in the
    // fallback face of its family (system serif, monospace, the app's
    // own Arabic face)
    if (!saveData()) loadNameFont(font);
    if (font.family !== "inherit") css["font-family"] = font.family;
    if (font.weight) css["font-weight"] = font.weight;
    Object.assign(css, font.extra);
  }

  const light = options.surface ? options.surface === "light" : view.light;
  const moving = options.moving && !view.still;
  const own = options.colour !== false;
  const chosen = own ? colours(style.name_colour, NAME_MAX_COLOURS) : [];
  const effect = (NAME_EFFECTS as readonly string[]).includes(
    style.name_effect ?? "",
  )
    ? (style.name_effect as NameEffect)
    : undefined;
  // the second colour of these is their ring or their shadow
  const paired =
    (effect === "edge" || effect === "lifted") && chosen.length === 2;
  // an edge with a colour of its own reads by that ring
  const ringed = effect === "edge" && chosen.length > 1;
  const list = light
    ? chosen.map(nameColourForLight)
    : ringed
      ? chosen
      : chosen.map(nameColourForDark);

  const clip = (image: string) => {
    css["background-image"] = image;
    css["-webkit-background-clip"] = "text";
    css["background-clip"] = "text";
    css.color = "transparent";
    css["-webkit-text-fill-color"] = "transparent";
    // the fill ends with its box: letters that reach below it (ي) lost their
    // dots. On an inline name this moves nothing, on a box it is taken back
    css["padding-block"] = `${LOW}em`;
    css["margin-block"] = `-${LOW}em`;
  };

  const mix = (c: string, share: number, other: string) =>
    `color-mix(in srgb, ${c} ${share}%, ${other})`;
  /** A fill from the top of the letters to their foot, in em from the top of
   *  the line; the box reaches past the line so that no low letter is cut */
  const down = (...stops: [colour: string, at: number][]) => {
    clip(
      `linear-gradient(180deg, ${stops.map(([c, at]) => `${c} ${+(at + LOW).toFixed(3)}em`).join(", ")})`,
    );
  };
  const ring = (c: string, width: string) =>
    [
      [width, "0"],
      [`calc(-1 * ${width})`, "0"],
      ["0", width],
      ["0", `calc(-1 * ${width})`],
    ]
      .map(([x, y]) => `drop-shadow(${x} ${y} 0 ${c})`)
      .join(" ");

  // the fill
  let clipped = false;
  const first = list[0];
  if (effect === "edge" && first) {
    // (paler only as far as it reads: less on a light surface)
    // cartoon: lit from above, in a ring (the second colour, or its own dark)
    const lit = light ? chosen[0] : first;
    down(
      [mix(lit, light ? 60 : 30, "#fff"), 0.36],
      [lit, 0.74],
      [mix(lit, 84, "#000"), 1.06],
    );
    clipped = true;
  } else if (effect === "jelly" && first) {
    // jelly: a gloss with a clear edge across the letters, light at the foot
    const lit = light ? chosen[0] : first;
    const foot = light ? (chosen[1] ?? lit) : (list[1] ?? lit);
    down(
      [mix(lit, light ? 45 : 12, "#fff"), 0.32],
      [mix(lit, light ? 78 : 62, "#fff"), 0.6],
      [lit, 0.64],
      [lit, 0.82],
      [mix(foot, light ? 78 : 62, "#fff"), 1.08],
    );
    clipped = true;
  } else if (effect === "sheen" && first) {
    const b = list[1] ?? first;
    clip(
      `linear-gradient(100deg, ${first} 0 42%, ${sheenHighlight(first, light)} 50%, ${b} 58% 100%)`,
    );
    css["background-size"] = "250% 100%";
    css["background-position"] = moving ? undefined : "55% 0";
    if (moving) {
      void loadNameMotion();
      css.animation = "z-name-sheen 5s ease-in-out infinite";
    }
    clipped = true;
  } else if (list.length === 1 || paired) {
    css.color = first;
  } else if (list.length >= 2) {
    // neon letters are nearly white, lit by their own colours
    const lit =
      effect === "halo" && !light ? list.map((c) => mix(c, 45, "#fff")) : list;
    if (list.length === 2) {
      clip(`linear-gradient(90deg, ${lit[0]}, ${lit[1]})`);
    } else {
      // spectrum: the colours run round once, so the flow has no seam
      clip(`linear-gradient(90deg, ${[...lit, lit[0]].join(", ")})`);
      css["background-size"] = "200% 100%";
      css["background-position"] = moving ? undefined : "30% 0";
      if (moving) {
        void loadNameMotion();
        css.animation = "z-name-flow 9s linear infinite";
      }
    }
    clipped = true;
  }

  // the effect on top; a clipped or borrowed fill takes it as a filter
  const glow = own
    ? (first ?? "currentColor")
    : (options.ink ?? "currentColor");
  // light comes from the bright colour as chosen: on a light surface not from
  // the darkened letters (a dark blur looks smudged there)
  const shine = own
    ? ((light ? chosen[0] : first) ?? "currentColor")
    : (options.ink ?? "currentColor");
  /** The letters' one plain colour, when it is known */
  const plain = clipped ? undefined : own ? first : options.ink;
  // a known plain colour draws round each letter; a gradient's letters are
  // clipped, so its effect is a filter round the drawn letters instead
  const asFilter = clipped || (!own && !options.ink);
  if (effect === "halo") {
    // neon: pale letters, a bright line at their edge, then the light around.
    // It ends inside the room of `nameRoom`: a wider one was cut there and
    // showed as a faint box round the name
    if (plain && !light) css.color = mix(plain, 22, "#fff");
    const last = own && !light ? (list.at(-1) ?? shine) : shine;
    if (asFilter)
      css.filter = `drop-shadow(0 0 0.06em ${shine}) drop-shadow(0 0 min(0.24em, 5px) ${mix(last, light ? 45 : 80, "transparent")})`;
    else if (light)
      css["text-shadow"] =
        `0 0 min(0.2em, 4px) ${mix(shine, 60, "transparent")}, 0 0 min(0.5em, 8px) ${mix(shine, 35, "transparent")}`;
    else
      css["text-shadow"] =
        `0 0 0.05em ${shine}, 0 0 0.14em ${shine}, 0 0 min(0.3em, 6px) ${shine}, 0 0 min(0.58em, 8px) ${mix(shine, 75, "transparent")}`;
  } else if (effect === "edge") {
    const line =
      own && chosen[1]
        ? nameOutline(chosen[1], shine)
        : mix(shine, 40, "#0a0618");
    css.filter = `${ring(line, "max(0.045em, 0.8px)")} drop-shadow(0 0.05em 0 ${line})`;
  } else if (effect === "jelly") {
    const line = mix(shine, clipped ? 46 : 40, "#000");
    css.filter = ring(line, "max(0.03em, 0.7px)");
  } else if (effect === "lifted") {
    // pop: a solid shadow in the second colour; with one colour the letters
    // are pale and the shadow is that colour
    const single = !!plain && !paired;
    if (single && !light) css.color = mix(plain!, 18, "#fff");
    const under = paired
      ? light
        ? mix(chosen[1], 60, "#fff")
        : nameOutline(chosen[1], shine)
      : single
        ? light
          ? mix(shine, 50, "#fff")
          : shine
        : mix(glow, 45, "#000");
    if (asFilter)
      css.filter = `drop-shadow(0.045em 0.045em 0 ${under}) drop-shadow(0.05em 0.05em 0 ${under})`;
    else
      css["text-shadow"] = [0.035, 0.07, 0.1]
        .map((at) => `${at}em ${at}em 0 ${under}`)
        .join(", ");
  }
  return css;
}

/**
 * Whether this viewer sees the person's own chosen name colour: they chose
 * one, and "Show name styles" is on. Where it is true, it wins over a server
 * role colour (see `Username`).
 */
export function hasOwnNameColour(style: UserStyle | undefined) {
  return (
    !!style &&
    !nameView().plain &&
    colours(style.name_colour, NAME_MAX_COLOURS).length > 0
  );
}

/** The profile theme colours, if the user picked any */
export function themeColours(style: UserStyle | undefined) {
  const list = colours(style?.theme);
  if (!list.length) return undefined;
  return { top: list[0], bottom: list[1] ?? list[0] };
}

/**
 * Shape of every nameplate, in every place. Put this `aspect-ratio` on the
 * element that shows one, so the art is seen whole and nothing is cropped.
 */
export const NAMEPLATE_RATIO = "448 / 84";

/** Community items are referenced as `c:<id>` */
export const isCommunityRef = (value: string | undefined) =>
  !!value && value.startsWith("c:");

/** URL of a community image on the media server (animated original) */
export function communityFileUrl(mediaUrl: string, fileId: string | undefined) {
  const local = localDesignUrl(fileId);
  if (local) return local;
  return fileId && /^[\w-]+$/.test(fileId)
    ? `${mediaUrl}/decorations/${fileId}/original`
    : undefined;
}

/**
 * URL of one still frame of a community image, for anyone who sees no motion
 * and for lists at rest. The media server draws it.
 */
export function communityStillUrl(
  mediaUrl: string,
  fileId: string | undefined,
) {
  const local = localDesignUrl(fileId);
  if (local) return local;
  return fileId && /^[\w-]+$/.test(fileId)
    ? `${mediaUrl}/decorations/${fileId}`
    : undefined;
}

/**
 * The nameplate's art, for `--plate` on a `.z-plate` element, or undefined.
 * Every nameplate is a community image: a still unless `moving` is set, which
 * a caller does only when this viewer sees motion: on hover in a list, always
 * in a preview.
 */
export function nameplateBackground(
  style: UserStyle | undefined,
  mediaUrl: string,
  options: { moving?: boolean; rowHeight?: number } = {},
): string | undefined {
  const id = style?.nameplate;
  if (!isCommunityRef(id)) return;
  const file = style?.nameplate_file;
  const url = options.moving
    ? communityFileUrl(mediaUrl, file)
    : communityStillUrl(mediaUrl, file);
  if (!url) return undefined;
  // the drawing itself fills the box: an empty margin around it is left out
  const drawn = file
    ? plateDrawn(file, communityStillUrl(mediaUrl, file)!)
    : undefined;
  // a member row waits for the measure (a moment) rather than jump into place
  if (options.rowHeight && file && drawn === undefined) return undefined;
  const fit = drawn
    ? options.rowHeight
      ? fitRow(drawn.width, drawn.height, drawn.box, options.rowHeight)
      : fitDrawing(drawn.width, drawn.height, drawn.box)
    : undefined;
  return fit
    ? `url("${url}") ${fit.position} / ${fit.size} no-repeat`
    : `url("${url}") center / 100% 100% no-repeat`;
}

/**
 * A nameplate in a member row, as Discord shows one: never stretched out of
 * shape. The drawing is scaled to the row's height, keeping its proportions,
 * and held to the row's end (right, the emblem's side); whatever is left over
 * at the start runs under the avatar, where the mask fades it out anyway.
 */
export function fitRow(
  width: number,
  height: number,
  box: { minX: number; minY: number; maxX: number; maxY: number },
  rowHeight: number,
): PlateFit {
  const drawnH = box.maxY - box.minY + 1;
  const scale = rowHeight / drawnH;
  const px = (n: number) => `${Math.round(n * 100) / 100}px`;
  return {
    size: `${px(width * scale)} ${px(height * scale)}`,
    // held to the row's end: the drawing's right edge on the row's right.
    // Right to left the whole plate is mirrored (decorations.css), so this
    // holds there too and --z-plate-ltr stays 1; 0 would hold the left edge
    position: `calc(var(--z-plate-ltr, 1) * (100% + ${px((width - 1 - box.maxX) * scale)}) - (1 - var(--z-plate-ltr, 1)) * ${px(box.minX * scale)}) ${px(-box.minY * scale)}`,
  };
}

/** Where a nameplate's drawing sits in its image: size and position for CSS */
export type PlateFit = { size: string; position: string };

/**
 * The background size and position that stretch the drawn part of an image
 * (the box `minX..maxX`, `minY..maxY` of its pixels, in a `width` x `height`
 * image) to the whole element. Undefined when the drawing already fills it.
 * Percent positions do not depend on the element's size: the same fit holds
 * in the member list, a card or a preview.
 */
export function fitDrawing(
  width: number,
  height: number,
  box: { minX: number; minY: number; maxX: number; maxY: number },
): PlateFit | undefined {
  const drawnW = box.maxX - box.minX + 1;
  const drawnH = box.maxY - box.minY + 1;
  if (drawnW <= 0 || drawnH <= 0) return undefined;
  // a margin under 2 percent is not worth stretching for
  if (drawnW >= width * 0.98 && drawnH >= height * 0.98) return undefined;
  const at = (start: number, drawn: number, whole: number) =>
    drawn >= whole ? 50 : (start / (whole - drawn)) * 100;
  const pct = (n: number) => `${Math.round(n * 1000) / 1000}%`;
  return {
    size: `${pct((width / drawnW) * 100)} ${pct((height / drawnH) * 100)}`,
    position: `${pct(at(box.minX, drawnW, width))} ${pct(at(box.minY, drawnH, height))}`,
  };
}

/** The box of an image's visible pixels (alpha above a faint trace) */
export function drawnBox(
  data: Uint8ClampedArray,
  width: number,
  height: number,
) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? undefined : { minX, minY, maxX, maxY };
}

/** A nameplate image measured: its size and the box of its drawing */
export type PlateDrawn = {
  width: number;
  height: number;
  box: { minX: number; minY: number; maxX: number; maxY: number };
};

/**
 * Measurements kept between visits. A file never changes under its id, so
 * a plate measured once is never fetched for measuring again, and a member
 * row shows its plate at once instead of waiting for the measure (the
 * measuring copy is a second download: the media server varies by origin).
 */
const DRAWN_KEY = "zrzur:plate-drawn:v1";
const DRAWN_KEEP = 400;

type StoredDrawn = [number, number, number, number, number, number];

export function readStoredDrawns(raw: string | null) {
  const map = new Map<string, PlateDrawn | null>();
  if (!raw) return map;
  try {
    const data = JSON.parse(raw) as Record<string, StoredDrawn>;
    for (const [file, v] of Object.entries(data)) {
      if (
        Array.isArray(v) &&
        v.length === 6 &&
        v.every((n) => Number.isFinite(n))
      ) {
        const [width, height, minX, minY, maxX, maxY] = v;
        map.set(file, { width, height, box: { minX, minY, maxX, maxY } });
      }
    }
  } catch {
    // a damaged entry is measured again
  }
  return map;
}

export function writeStoredDrawns(map: Map<string, PlateDrawn | null>) {
  const out: Record<string, StoredDrawn> = {};
  // the newest last: a long list keeps the most recent ones
  const known = [...map].filter(
    (entry): entry is [string, PlateDrawn] => !!entry[1],
  );
  for (const [file, d] of known.slice(-DRAWN_KEEP)) {
    out[file] = [
      d.width,
      d.height,
      d.box.minX,
      d.box.minY,
      d.box.maxX,
      d.box.maxY,
    ];
  }
  return JSON.stringify(out);
}

function loadDrawns() {
  try {
    return readStoredDrawns(
      globalThis.localStorage?.getItem(DRAWN_KEY) ?? null,
    );
  } catch {
    return new Map<string, PlateDrawn | null>();
  }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function saveDrawns(map: Map<string, PlateDrawn | null>) {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    try {
      globalThis.localStorage?.setItem(DRAWN_KEY, writeStoredDrawns(map));
    } catch {
      // storage full or blocked: measured again next time
    }
  }, 1000);
}

/** Images measured so far, by file: null when they can't be read */
const [plateDrawns, setPlateDrawns] = createSignal(loadDrawns());
const measuring = new Set<string>();
const loading = new Map<string, HTMLImageElement>();

/**
 * Where a nameplate's drawing sits in its image, once measured (reactive: a
 * caller in a memo or JSX updates when it arrives). Measured once per file,
 * from its still, on a canvas; until then, and if the image can't be read,
 * the art is stretched whole as before.
 */
export function plateDrawn(
  file: string,
  stillUrl: string,
): PlateDrawn | null | undefined {
  // undefined: being measured; null: can't be read (the art is shown whole)
  const known = plateDrawns().get(file);
  if (known !== undefined) return known;
  if (measuring.has(file) || typeof document === "undefined") return undefined;
  measuring.add(file);
  const done = (drawn: PlateDrawn | null) => {
    loading.delete(file);
    const next = new Map(plateDrawns()).set(file, drawn);
    setPlateDrawns(next);
    if (drawn) saveDrawns(next);
  };
  const ask = (tries: number) => {
    const img = new Image();
    // held until it answers: an image nothing refers to may be collected
    // before it loads, and then it never answers at all
    loading.set(file, img);
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx || !canvas.width || !canvas.height) return done(null);
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const box = drawnBox(pixels, canvas.width, canvas.height);
        done(box ? { width: canvas.width, height: canvas.height, box } : null);
      } catch {
        done(null);
      }
    };
    img.onerror = () => {
      // there, only not to be read by a page: shown whole. Not there (a busy
      // server, no line): asked for again, and no plate until it is in
      const plain = new Image();
      loading.set(file, plain);
      plain.onload = () => done(null);
      plain.onerror = () => {
        const wait = askAgainAfter(tries);
        if (wait) setTimeout(() => ask(tries + 1), wait);
        else done(null);
      };
      plain.src = stillUrl;
    };
    img.src = stillUrl;
  };
  ask(0);
  return undefined;
}

/**
 * Designs being made in the Creator Studio: files not uploaded yet, by a
 * made-up file id, so the app's own parts (the profile card, the member
 * list) can wear them in a preview exactly as they will look
 */
const localDesigns = new Map<string, string>();
let localCount = 0;

/** Lend a picked file to the app's parts: the id to put in a style */
export function lendLocalDesign(url: string) {
  const id = `local-${++localCount}`;
  localDesigns.set(id, url);
  return { id, release: () => localDesigns.delete(id) };
}

/** The address of a lent file, if this id is one */
export const localDesignUrl = (fileId: string | undefined) =>
  fileId ? localDesigns.get(fileId) : undefined;

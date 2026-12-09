import {
  JSX,
  createEffect,
  createSignal,
  on,
  onCleanup,
  untrack,
} from "solid-js";

/**
 * A profile's own colours, taken from its banner (or avatar): the average
 * colour of the top and bottom halves, toned for a dark surface. Gives
 * every profile its own gradient without storing anything extra.
 */
export type ProfileTheme = { top: string; bottom: string };

/**
 * The gradient's two colours as real colours, so they can be animated. They
 * start see-through, so a late colour fades in over the card's own surface,
 * in any app theme.
 */
if (typeof CSS !== "undefined" && "registerProperty" in CSS) {
  for (const name of ["--profile-top", "--profile-bottom"]) {
    try {
      CSS.registerProperty({
        name,
        syntax: "<color>",
        inherits: true,
        initialValue: "transparent",
      });
    } catch {
      // already registered (a reload of this module)
    }
  }
}

/** Keep colours rich but dark enough for white text on top */
export function toneForSurface([r, g, b]: number[]) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const delta = max - min;
  let hue = 0;
  if (delta) {
    if (max === r / 255) hue = ((g - b) / 255 / delta) % 6;
    else if (max === g / 255) hue = (b - r) / 255 / delta + 2;
    else hue = (r - g) / 255 / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
  const s = Math.round(Math.min(0.75, Math.max(0.25, saturation)) * 100);
  const l = Math.round(Math.min(0.42, Math.max(0.22, lightness)) * 100);
  return `hsl(${Math.round(hue)} ${s}% ${l}%)`;
}

/** The same two colours for the same seed (a user id), never random */
export function seededTheme(
  seed: string | undefined,
): ProfileTheme | undefined {
  if (!seed) return;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return {
    top: `hsl(${hue} 42% 34%)`,
    bottom: `hsl(${(hue + 28) % 360} 38% 22%)`,
  };
}

/**
 * The banner's main colour: pixels are grouped by hue (greys apart), and the
 * group covering most of the banner, weighted toward vivid pixels, is
 * averaged. RGBA data, as a canvas gives it.
 */
export function mainColour(data: ArrayLike<number>): string | undefined {
  const groups = Array.from({ length: 13 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // skip transparent pixels
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    const delta = max - min;
    const saturation = delta ? delta / (1 - Math.abs(max + min - 1)) : 0;
    let hue = 0;
    if (delta) {
      if (max === r / 255) hue = ((g - b) / 255 / delta) % 6;
      else if (max === g / 255) hue = (b - r) / 255 / delta + 2;
      else hue = (r - g) / 255 / delta + 4;
      hue = (hue * 60 + 360) % 360;
    }
    // greys still count, a little, so a grey banner gives a grey card
    const group = groups[saturation < 0.12 ? 12 : Math.floor(hue / 30) % 12];
    const weight = 0.15 + saturation;
    group.w += weight;
    group.r += r * weight;
    group.g += g * weight;
    group.b += b * weight;
  }
  const main = groups.reduce((best, group) =>
    group.w > best.w ? group : best,
  );
  if (!main.w) return;
  return hexOf([main.r / main.w, main.g / main.w, main.b / main.w]);
}

/** One colour down the whole card: the banner's, deepening toward the end */
export const bannerTheme = (colour: string): ProfileTheme => ({
  top: colour,
  bottom: mixColours(colour, DEEPEN_TO, 0.45),
});

const banners = new Map<string, Promise<string | undefined>>();

/**
 * Banner colours already read, kept in this browser so a banner seen once
 * paints its colour at once, even after the app restarts. Keyed by the
 * file's path: the same file has the same colour on any media host.
 */
const STORE = "zrzur:banner-colours";
const STORE_LIMIT = 400;
const keyOf = (url: string) => url.replace(/^[a-z]+:\/\/[^/]+/i, "");

function loadKnown() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return new Map<string, string>(
      Object.entries(saved).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && /^#[0-9a-f]{6}$/.test(entry[1]),
      ),
    );
  } catch {
    return new Map<string, string>();
  }
}

let known: Map<string, string> | undefined;
const knownColours = () => (known ??= loadKnown());

function remember(url: string, colour: string | undefined) {
  if (!colour) return;
  const colours = knownColours();
  colours.delete(keyOf(url));
  colours.set(keyOf(url), colour);
  // the oldest go first
  while (colours.size > STORE_LIMIT) {
    colours.delete(colours.keys().next().value!);
  }
  try {
    localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(colours)));
  } catch {
    // storage full or blocked: the colour is still known for this session
  }
}

/** A banner's colour if it was read before, without waiting */
export const knownBannerColour = (url: string | undefined) =>
  url ? knownColours().get(keyOf(url)) : undefined;

/** The main colour of a banner image, read once per address */
export function readBannerColour(url: string | undefined) {
  if (!url || typeof document === "undefined")
    return Promise.resolve(undefined);
  const saved = knownBannerColour(url);
  if (saved) return Promise.resolve(saved);
  let entry = banners.get(url);
  if (!entry) {
    entry = new Promise<string | undefined>((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 48;
          canvas.height = 16;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) return resolve(undefined);
          context.drawImage(image, 0, 0, 48, 16);
          resolve(mainColour(context.getImageData(0, 0, 48, 16).data));
        } catch {
          // the media server didn't allow reading the pixels
          resolve(undefined);
        }
      };
      image.onerror = () => resolve(undefined);
      image.src = url;
    }).then((colour) => {
      remember(url, colour);
      return colour;
    });
    banners.set(url, entry);
  }
  return entry;
}

/**
 * CSS variables for a profile surface: the colours the user picked, or else
 * their banner's own colour running down the card. Without either the
 * profile keeps the site's own default look.
 */
export function createProfileTheme(
  /** the profile's banner image */
  banner: () => string | undefined,
  // kept for callers; nothing is seeded from the user id
  _seed?: () => string | undefined,
  /** colours the user picked themselves */
  chosen?: () => ProfileTheme | undefined,
  /**
   * their picture: with no banner, the card takes the picture's colour, as
   * a bot's does (owner, 2026-12-07: "the profile's colour comes by itself
   * from the banner or the picture")
   */
  picture?: () => string | undefined,
) {
  const source = () => banner() ?? picture?.();
  // a colour read before is there for the first paint
  const [colour, setColour] = createSignal(knownBannerColour(untrack(source)));
  createEffect(
    on(source, (url) => {
      // a banner read before paints at once, without a flash of the default
      const saved = knownBannerColour(url);
      setColour(saved);
      if (!url || saved) return;
      let current = true;
      onCleanup(() => (current = false));
      readBannerColour(url).then((value) => current && setColour(value));
    }),
  );

  return (): JSX.CSSProperties => {
    const read = colour();
    const own = chosen?.();
    const picked = own ?? (read ? bannerTheme(read) : undefined);
    if (!picked) return {};
    // coloured by the picture alone: the banner keeps a deeper band of the
    // same colour (ProfileBanner), so the card still has a banner
    const fromPicture = !own && !banner();
    const theme = readableTheme(picked);
    const ink = (amount: number) => overlay(theme.ink, amount);
    const away = (amount: number) => overlay(theme.away, amount);
    const chipSolid = mixColours(theme.top, theme.away, theme.chipAmount);
    return {
      "--profile-top": theme.top,
      "--profile-bottom": theme.bottom,
      // no solid ring around the avatar: the gradient shows through
      "--profile-surface": "transparent",
      "--profile-ink": theme.ink,
      "--profile-ink-2": ink(theme.mutedAmount),
      "--profile-line": ink(0.12),
      "--profile-accent": theme.ink,
      "--profile-ring": theme.top,
      // chips and fields: the darker see-through tint of the chosen colours
      "--profile-chip": away(theme.chipAmount),
      "--profile-chip-hover": away(theme.chipAmount * 1.5),
      // the panel of a linked service: the same tint, so its text reads as chips do
      "--profile-panel": away(theme.chipAmount),
      "--profile-banner-bg": ink(0.04),
      ...(fromPicture ? {} : { "--profile-banner-fallback": "none" }),
      // shared controls inside the card read the same colours
      "--z-fg-primary": theme.ink,
      "--z-fg-secondary": ink(theme.secondaryAmount),
      "--z-fg-muted": ink(theme.mutedAmount),
      "--z-border-subtle": ink(0.12),
      "--z-link": theme.ink,
      "--z-accent-text": theme.ink,
      "--z-focus": theme.ink,
      "--z-icon-muted": ink(theme.mutedAmount),
      "--z-icon-hover": theme.ink,
      "--z-nav-hover": away(theme.chipAmount),
      "--z-nav-selected": away(theme.chipAmount * 1.5),
      "--z-btn-tonal-bg": chipSolid,
      "--z-btn-tonal-border": ink(0.1),
      "--z-btn-tonal-hover": mixColours(
        theme.top,
        theme.away,
        theme.chipAmount * 1.5,
      ),
      // through the two colours, so a colour that arrives late fades in
      // from the card's own instead of jumping
      // an image over the card's own colour, which shows only while fading
      "background-image":
        "linear-gradient(180deg, var(--profile-top) 0%, var(--profile-bottom) 100%)",
      transition: "--profile-top 0.35s ease, --profile-bottom 0.35s ease",
    };
  };
}

const AA = 4.5;
const SECONDARY = 0.92;
const MUTED = 0.84;
const CHIP = 0.24;
const INK = "#ffffff";
const SHADE = "#000000";
/** Every theme is deepened this far, toward the app's darkest surface */
const DEEPEN_TO = "#11121c";
const DEEPEN = 0.22;

const channels = (colour: string) =>
  [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));

const hexOf = (value: number[]) =>
  `#${value.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;

/** `amount` of `to` over `from`, as a translucent layer would paint it */
export function mixColours(from: string, to: string, amount: number) {
  const end = channels(to);
  return hexOf(channels(from).map((n, i) => n + (end[i] - n) * amount));
}

function luminance(colour: string) {
  const [r, g, b] = channels(colour).map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two `#rrggbb` colours */
export function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const overlay = (colour: string, amount: number) =>
  `rgb(${channels(colour).join(" ")} / ${Math.round(amount * 100)}%)`;

/** Points along a gradient: its darkest point may lie between the ends */
const along = (top: string, bottom: string) =>
  [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) =>
    mixColours(top, bottom, t),
  );

/** The weakest contrast of this text on these surfaces */
const weakest = (ink: string, amount: number, surfaces: string[]) =>
  Math.min(
    ...surfaces.map((surface) =>
      contrast(mixColours(surface, ink, amount), surface),
    ),
  );

export type ReadableTheme = ProfileTheme & {
  /** Solid colour of all text on the card */
  ink: string;
  /** The opposite pole: chips and fields lean this way, so text gains */
  away: string;
  secondaryAmount: number;
  mutedAmount: number;
  chipAmount: number;
};

/**
 * The chosen colours, deepened so light text reads on them. Every theme gets
 * the same base deepening; a pale one goes further, only as far as it takes,
 * and text stays light whatever the choice.
 */
export function readableTheme(chosen: ProfileTheme): ReadableTheme {
  let top = chosen.top;
  let bottom = chosen.bottom;
  for (let deepen = DEEPEN; deepen <= 1; deepen += 0.02) {
    top = mixColours(chosen.top, DEEPEN_TO, deepen);
    bottom = mixColours(chosen.bottom, DEEPEN_TO, deepen);
    if (weakest(INK, MUTED, along(top, bottom)) >= AA) break;
  }

  return {
    top,
    bottom,
    ink: INK,
    away: SHADE,
    secondaryAmount: SECONDARY,
    mutedAmount: MUTED,
    chipAmount: CHIP,
  };
}

/** Every surface a theme's gradient paints, to judge text against */
export const themeSurfaces = (theme: ProfileTheme) =>
  along(theme.top, theme.bottom);

/** Whether a person's name colours read everywhere on their own theme */
export function readableName(colours: string[], theme: ReadableTheme) {
  const surfaces = themeSurfaces(theme);
  return colours.every((colour) =>
    surfaces.every((surface) => contrast(colour, surface) >= AA),
  );
}

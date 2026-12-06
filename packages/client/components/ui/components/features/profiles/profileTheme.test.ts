import { describe, expect, it } from "vitest";

import {
  bannerTheme,
  contrast,
  createProfileTheme,
  mainColour,
  mixColours,
  readableName,
  readableTheme,
  seededTheme,
  toneForSurface,
} from "./profileTheme";
import { THEME_PRESETS } from "./userStyleExtras";

const parts = (hsl: string) => hsl.match(/[\d.]+/g)!.map(Number);

const hex = (n: number) => n.toString(16).padStart(2, "0");

describe("readable themes", () => {
  const levels = [0, 51, 119, 136, 187, 255];
  const colours = levels.flatMap((r) =>
    levels.flatMap((g) => levels.map((b) => `#${hex(r)}${hex(g)}${hex(b)}`)),
  );
  // every colour with itself, with black and white, and the presets
  const pairs: [string, string][] = [
    ...colours.map((c): [string, string] => [c, c]),
    ...colours.map((c): [string, string] => [c, "#ffffff"]),
    ...colours.map((c): [string, string] => ["#000000", c]),
    ["#ffffff", "#000000"],
    ["#ff0000", "#00ff00"],
    ["#00ff00", "#ff00ff"],
    ...THEME_PRESETS.map((p) => p.colours),
  ];

  it("checks more than a handful of themes", () => {
    expect(pairs.length).toBeGreaterThan(600);
  });

  it("reads at AA everywhere on the gradient, for every kind of text", () => {
    for (const [top, bottom] of pairs) {
      const theme = readableTheme({ top, bottom });
      for (let t = 0; t <= 1; t += 0.125) {
        const surface = mixColours(theme.top, theme.bottom, t);
        const chip = mixColours(surface, theme.away, theme.chipAmount);
        for (const [text, amount, on] of [
          [theme.ink, 1, surface],
          [theme.ink, theme.secondaryAmount, surface],
          [theme.ink, theme.mutedAmount, surface],
          [theme.ink, 1, chip],
          [theme.ink, theme.mutedAmount, chip],
        ] as const) {
          const colour = mixColours(on, text, amount);
          expect(
            contrast(colour, on),
            `${top} ${bottom} at ${t}, amount ${amount}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("keeps light text and deepens a pale theme until it reads", () => {
    const pale = readableTheme({ top: "#ffffff", bottom: "#fecfef" });
    expect(pale.ink).toBe("#ffffff");
    expect(contrast(pale.top, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("deepens every theme by the same base amount", () => {
    const theme = readableTheme({ top: "#000000", bottom: "#000000" });
    expect(theme.top).toBe(mixColours("#000000", "#11121c", 0.22));
  });

  it("keeps a chosen name colour only where it reads", () => {
    const theme = readableTheme({ top: "#000000", bottom: "#000000" });
    expect(readableName(["#ffffff"], theme)).toBe(true);
    expect(readableName(["#000000"], theme)).toBe(false);
    expect(readableName(["#ffffff", "#111111"], theme)).toBe(false);
  });
});

describe("profile colours", () => {
  it("keeps picked colours dark enough for white text", () => {
    for (const rgb of [
      [255, 255, 255],
      [250, 220, 40],
      [0, 0, 0],
      [30, 120, 255],
    ]) {
      const [, saturation, lightness] = parts(toneForSurface(rgb));
      expect(lightness).toBeGreaterThanOrEqual(22);
      expect(lightness).toBeLessThanOrEqual(42);
      expect(saturation).toBeGreaterThanOrEqual(25);
      expect(saturation).toBeLessThanOrEqual(75);
    }
  });

  it("keeps the hue of the source colour", () => {
    expect(parts(toneForSurface([220, 40, 40]))[0]).toBe(0);
    expect(parts(toneForSurface([40, 200, 40]))[0]).toBe(120);
  });

  it("gives each user the same colours every time", () => {
    expect(seededTheme("01ABC")).toEqual(seededTheme("01ABC"));
    expect(seededTheme("01ABC")).not.toEqual(seededTheme("01XYZ"));
    expect(seededTheme(undefined)).toBeUndefined();
  });
});

describe("the Interests panel on a chosen theme", () => {
  it("is glass: a faint see-through layer of the card's ink", () => {
    const style = createProfileTheme(
      () => undefined,
      () => undefined,
      () => ({ top: "#1c8577", bottom: "#3f6ba4" }),
    )() as Record<string, string>;
    // owner, 2026-12-06: the boxes inside a profile are glass
    expect(style["--profile-panel"]).toMatch(/ \/ 7%\)$/);
    expect(style["--profile-chip"]).toMatch(/ \/ 8%\)$/);
    expect(style["--profile-chip-hover"]).toMatch(/ \/ 13%\)$/);
  });

  it("keeps the app's own panel when no theme is chosen", () => {
    expect(createProfileTheme(() => undefined)()).toEqual({});
  });
});

/** RGBA pixels: `count` of each colour */
const pixels = (...runs: [number[], number][]) =>
  runs.flatMap(([rgba, count]) =>
    Array.from({ length: count }, () => rgba).flat(),
  );

describe("colours from the banner", () => {
  it("takes the colour covering most of the banner", () => {
    // a pale green banner with a small red watermelon
    const data = pixels([[207, 231, 128, 255], 90], [[239, 108, 86, 255], 10]);
    expect(mainColour(data)).toBe("#cfe780");
  });

  it("lets vivid pixels outweigh a few more grey ones", () => {
    const data = pixels([[128, 128, 128, 255], 50], [[30, 90, 230, 255], 40]);
    expect(mainColour(data)).toBe("#1e5ae6");
  });

  it("keeps greys apart from reds", () => {
    const data = pixels([[120, 120, 120, 255], 60], [[200, 30, 30, 255], 10]);
    expect(mainColour(data)).toBe("#787878");
  });

  it("skips transparent pixels and gives nothing for an empty banner", () => {
    expect(mainColour(pixels([[255, 0, 0, 0], 20]))).toBeUndefined();
    expect(
      mainColour(pixels([[255, 0, 0, 0], 20], [[0, 200, 0, 255], 1])),
    ).toBe("#00c800");
  });

  it("runs one colour down the card, deepening toward the end", () => {
    const theme = bannerTheme("#cfe780");
    expect(theme.top).toBe("#cfe780");
    expect(theme.bottom).toBe(mixColours("#cfe780", "#11121c", 0.45));
  });

  it("colours the card from the banner when nothing was picked", () => {
    // no banner read yet: the app's own look
    expect(createProfileTheme(() => "https://cdn/banner")()).toEqual({});
  });

  it("keeps every banner colour readable", () => {
    for (const colour of [
      "#ffffff",
      "#cfe780",
      "#ffee00",
      "#000000",
      "#e0195f",
    ]) {
      const theme = readableTheme(bannerTheme(colour));
      for (let t = 0; t <= 1; t += 0.125) {
        const surface = mixColours(theme.top, theme.bottom, t);
        expect(
          contrast(mixColours(surface, theme.ink, theme.mutedAmount), surface),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

import { describe, expect, it } from "vitest";

import { ZRZUR_UNIFIED_DARK as d } from "./zrzurTheme";

/**
 * The "Night, one colour" package (owner, 2026-12-07): every text colour is
 * read on every surface it can appear on, and every filled colour carries its
 * own text. WCAG 2: text 4.5:1, icons, status dots and focus rings 3:1.
 */
function luminance(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((value) => {
      const c = parseInt(value, 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const surfaces = {
  frame: d.bgApp,
  surface: d.bgChat,
  field: d.bgInput,
  raised: d.bgRaised,
  hover: d.hover,
  selected: d.selected,
  floating: d.bgFloating,
  dialogCard: d.floatCard,
  menuHover: d.floatHover,
  button: d.floatButton,
  buttonHover: d.floatButtonHover,
};

const text: Record<string, [string, number]> = {
  primary: [d.fgPrimary, 4.5],
  secondary: [d.fgSecondary, 4.5],
  muted: [d.fgMuted, 4.5],
  sectionLabel: [d.floatLabel, 4.5],
  dialogMuted: [d.floatMuted, 4.5],
  accentText: [d.accentText, 4.5],
  link: [d.link, 4.5],
  mention: [d.mentionText, 4.5],
  success: [d.success, 4.5],
  warning: [d.warning, 4.5],
  error: [d.error, 4.5],
  rowIcon: [d.floatIcon, 3],
  offline: [d.offline, 3],
};

const fills: Record<string, [string, string]> = {
  primaryButton: [d.accentStrong, "#FFFFFF"],
  primaryHover: [d.accentHover, "#FFFFFF"],
  primaryPressed: [d.accentPressed, "#FFFFFF"],
  dangerButton: [d.danger, "#FFFFFF"],
  dangerHover: [d.dangerHover, "#FFFFFF"],
  mentionBadge: [d.mentionBadge, d.onMentionBadge],
};

describe("Night package", () => {
  for (const [role, [colour, need]] of Object.entries(text)) {
    it(`${role} text reads on every surface`, () => {
      for (const [name, surface] of Object.entries(surfaces)) {
        expect(
          contrast(colour, surface),
          `${role} ${colour} on ${name} ${surface}`,
        ).toBeGreaterThanOrEqual(need);
      }
    });
  }

  for (const [role, [fill, on]] of Object.entries(fills)) {
    it(`${role} carries its text`, () => {
      expect(contrast(fill, on)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("draws the focus ring at 3:1 on every surface", () => {
    for (const [name, surface] of Object.entries(surfaces)) {
      expect(
        contrast(d.accentFocus, surface),
        `focus on ${name}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it("orders the surfaces from the frame up", () => {
    const up = [d.bgApp, d.bgChat, d.bgRaised, d.floatButton, d.selected];
    for (let i = 1; i < up.length; i++) {
      expect(luminance(up[i])).toBeGreaterThan(luminance(up[i - 1]));
    }
    // the old Zrzur ladder (owner, 2026-12-08): a field is one soft step
    // above the raised tiles, both over the page
    expect(luminance(d.bgInput)).toBeGreaterThan(luminance(d.bgRaised));
    expect(luminance(d.bgInput)).toBeGreaterThan(luminance(d.bgChat));
  });
});

import { describe, expect, it } from "vitest";

import { BANNER_PRESETS, presetUrl } from "./bannerPresets";

describe("ready-made server banners", () => {
  it("has eight, each with its own id", () => {
    expect(BANNER_PRESETS).toHaveLength(8);
    expect(new Set(BANNER_PRESETS.map((p) => p.id)).size).toBe(8);
  });

  it("draws each at 1920 × 1080, flat, as an image address", () => {
    for (const preset of BANNER_PRESETS) {
      expect(preset.svg).toContain('viewBox="0 0 1920 1080"');
      expect(preset.svg).not.toMatch(/Gradient/);
      expect(presetUrl(preset)).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    }
  });
});

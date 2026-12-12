import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { BANNER_PRESETS } from "./bannerPresets";

const publicDir = resolve(__dirname, "../../../../../public");

describe("ready-made server banners", () => {
  it("has eight, each with its own id", () => {
    expect(BANNER_PRESETS).toHaveLength(8);
    expect(new Set(BANNER_PRESETS.map((p) => p.id)).size).toBe(8);
  });

  it("serves each as a 1920 × 1080 picture", () => {
    for (const preset of BANNER_PRESETS) {
      expect(preset.src).toBe(`/banners/${preset.id}.svg`);
      const svg = readFileSync(resolve(publicDir, `.${preset.src}`), "utf8");
      expect(svg).toContain('viewBox="0 0 1920 1080"');
    }
  });
});

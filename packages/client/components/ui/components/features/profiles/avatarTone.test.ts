import { describe, expect, it } from "vitest";

import { toneBanner, toneOfPixels } from "./avatarTone";

const px = (...colours: [number, number, number, number][]) =>
  colours.flat();

describe("avatar tone", () => {
  it("takes the vivid colour and skips black, white and clear pixels", () => {
    const tone = toneOfPixels(
      px(
        [0, 0, 0, 255],
        [255, 255, 255, 255],
        [40, 160, 220, 255],
        [40, 160, 220, 255],
        [255, 0, 0, 10],
      ),
    );
    expect(tone).toBe("#28A0DC");
  });

  it("gives nothing for a picture with no colour that counts", () => {
    expect(toneOfPixels(px([0, 0, 0, 255], [255, 255, 255, 255]))).toBe(
      undefined,
    );
  });

  it("draws the banner from the tone", () => {
    expect(toneBanner("#28A0DC")).toContain("#28A0DC 88%");
  });
});

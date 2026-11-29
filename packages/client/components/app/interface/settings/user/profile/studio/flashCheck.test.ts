import { describe, expect, it } from "vitest";

import {
  AVATAR,
  FLASH_AREA_PX,
  NAMEPLATE,
  PROFILE,
  flashResult,
  reduceFrame,
  stageOf,
} from "./flashCheck";

/** A 45 x 80 picture: `lit` rows (from, to) opaque white, the rest clear */
function picture(lit?: [number, number]) {
  const width = 45;
  const height = 80;
  const pixels = new Uint8ClampedArray(width * height * 4);
  if (lit) {
    for (let y = lit[0]; y < lit[1]; y++) {
      for (let x = 0; x < width; x++) {
        pixels.set([255, 255, 255, 255], (y * width + x) * 4);
      }
    }
  }
  return reduceFrame(pixels, width, height, PROFILE);
}

describe("the flash check", () => {
  it("refuses a large area blinking fast, and says where and when", () => {
    // the lower half on and off every 100 ms: five flashes a second
    const on = picture([40, 80]);
    const off = picture();
    const frames = Array.from({ length: 30 }, (_, i) => (i % 2 ? off : on));
    const delays = frames.map(() => 100);
    const result = flashResult(frames, delays, true, PROFILE)!;
    expect(result.over).toBe(true);
    expect(result.area).toBeGreaterThanOrEqual(FLASH_AREA_PX);
    expect(result.region).toBe("bottom");
    expect(result.from).toBe(0);
    expect(result.to).toBeGreaterThanOrEqual(2);
    expect(result.percent).toBeGreaterThan(0);
  });

  it("passes the same art changing slowly", () => {
    const on = picture([40, 80]);
    const off = picture();
    const frames = Array.from({ length: 8 }, (_, i) => (i % 2 ? off : on));
    // on and off every 500 ms: one flash a second
    const result = flashResult(
      frames,
      frames.map(() => 500),
      true,
      PROFILE,
    )!;
    expect(result.over).toBe(false);
  });

  it("passes a small part blinking fast", () => {
    const on = picture([0, 4]);
    const off = picture();
    const frames = Array.from({ length: 30 }, (_, i) => (i % 2 ? off : on));
    const result = flashResult(
      frames,
      frames.map(() => 100),
      true,
      PROFILE,
    )!;
    expect(result.over).toBe(false);
    expect(result.region).toBe("top");
  });

  it("tests each design on the grid it is shown on", () => {
    expect(stageOf("effects", 576, 1024)).toBe(PROFILE);
    expect(stageOf("decorations", 1024, 1024)).toBe(AVATAR);
    expect(stageOf("nameplates", 1024, 192)).toBe(NAMEPLATE);
    expect(stageOf("frames", 800, 1020).columns).toBe(54);
  });

  it("says nothing of a single picture", () => {
    expect(flashResult([picture()], [100], true, PROFILE)).toBeUndefined();
  });
});

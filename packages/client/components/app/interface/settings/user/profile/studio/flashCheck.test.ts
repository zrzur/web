import { describe, expect, it } from "vitest";

import {
  AVATAR,
  FLASH_AREA_PX,
  NAMEPLATE,
  PROFILE,
  flashResult,
  mostInASecond,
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
    // to a tenth of a second: the first flash is 100 ms in
    expect(result.from).toBe(0.1);
    // the box round it: the lower half, the whole width
    expect(result.box).toEqual({ x: 0, y: 0.5, width: 1, height: 0.5 });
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

  it("counts flashes in a second exactly as before, only faster", () => {
    // the old count: every flash against every other
    const slow = (list: [number, number][], times: number[]) => {
      const flashes: number[] = [];
      let index = 1;
      while (index < list.length) {
        if (list[index][1] !== list[index - 1][1]) {
          flashes.push(times[list[index][0]]);
          index++;
        }
        index++;
      }
      let most = 0;
      let first = Infinity;
      let last = -Infinity;
      for (const start of flashes) {
        const count = flashes.filter(
          (time) => time >= start && time < start + 1000,
        ).length;
        most = Math.max(most, count);
        if (count > 3) {
          first = Math.min(first, start);
          last = Math.max(last, start + 1000);
        }
      }
      return { most, first, last };
    };
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let run = 0; run < 200; run++) {
      const frames = 2 + Math.floor(random() * 300);
      const times = [0];
      for (let i = 1; i < frames; i++)
        times.push(times[i - 1] + 20 + Math.floor(random() * 300));
      const list: [number, number][] = [];
      for (let i = 1; i < frames; i++)
        if (random() < 0.6) list.push([i, random() < 0.5 ? 1 : -1]);
      expect(mostInASecond(list, times)).toEqual(slow(list, times));
    }
  });
});

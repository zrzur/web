import { describe, expect, it, vi } from "vitest";

vi.mock("./noiseFilter", () => ({
  prepareNoiseFilter: vi.fn(),
  createNoiseFilter: vi.fn(),
}));

import { filterDelay, levelDb, takeLevels } from "./micTest";

const RATE = 48000;
const tone = (seconds: number, amplitude: number) =>
  Float32Array.from(
    { length: seconds * RATE },
    (_, i) => amplitude * Math.sin((2 * Math.PI * 440 * i) / RATE),
  );

describe("mic test levels", () => {
  it("measures a level in dBFS", () => {
    // a sine of amplitude 1 is -3 dBFS RMS
    expect(levelDb(tone(1, 1))).toBeCloseTo(-3, 0);
    expect(levelDb(new Float32Array(480))).toBe(-100);
  });

  it("tells the background from the voice in a take", () => {
    const take = new Float32Array(2 * RATE);
    take.set(tone(1, 0.001), 0); // quiet room, -63 dB
    take.set(tone(1, 0.3), RATE); // talking, -13 dB
    const { noise, voice } = takeLevels(take);
    expect(noise).toBeCloseTo(-63, 0);
    expect(voice).toBeCloseTo(-13.5, 0);
  });

  it("finds how far a filter delays the take", () => {
    const original = new Float32Array(RATE);
    for (let i = 0; i < original.length; i += 4800)
      original.fill(0.5, i, i + 960);
    const late = new Float32Array(RATE);
    late.set(original.subarray(0, RATE - 1440), 1440);
    expect(filterDelay(original, late)).toBe(1440);
    expect(filterDelay(original, original)).toBe(0);
  });
});

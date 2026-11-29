import { describe, expect, it } from "vitest";

import { animationLengthMs } from "./animationLength";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const le32 = (n: number) => [
  n & 255,
  (n >> 8) & 255,
  (n >> 16) & 255,
  n >>> 24,
];
const be32 = (n: number) => [
  n >>> 24,
  (n >> 16) & 255,
  (n >> 8) & 255,
  n & 255,
];

/** An animated WebP whose frames last `times` ms (pixel data left empty) */
function webp(times: number[]) {
  const chunks: number[] = [
    ...ascii("VP8X"),
    ...le32(10),
    2,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    ...ascii("ANIM"),
    ...le32(6),
    0,
    0,
    0,
    0,
    1,
    0,
  ];
  for (const ms of times) {
    // x, y, width-1, height-1 (3 bytes each), then the time and a flag byte
    chunks.push(...ascii("ANMF"), ...le32(16));
    chunks.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    chunks.push(ms & 255, (ms >> 8) & 255, (ms >> 16) & 255, 0);
  }
  return new Uint8Array([
    ...ascii("RIFF"),
    ...le32(4 + chunks.length),
    ...ascii("WEBP"),
    ...chunks,
  ]);
}

/** A GIF whose frames wait `delays` hundredths of a second */
function gif(delays: number[]) {
  const out: number[] = [...ascii("GIF89a"), 1, 0, 1, 0, 0x80, 0, 0];
  out.push(0, 0, 0, 255, 255, 255); // a global colour table of two
  for (const delay of delays) {
    out.push(0x21, 0xf9, 4, 0, delay & 255, delay >> 8, 0, 0);
    out.push(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0);
    out.push(2, 2, 0x4c, 0x01, 0); // one sub-block of image data
  }
  out.push(0x3b);
  return new Uint8Array(out);
}

/** An APNG whose frames last num/den seconds */
function apng(delays: [number, number][]) {
  const chunk = (type: string, data: number[]) => [
    ...be32(data.length),
    ...ascii(type),
    ...data,
    0,
    0,
    0,
    0,
  ];
  const out: number[] = [137, 80, 78, 71, 13, 10, 26, 10];
  out.push(...chunk("IHDR", new Array(13).fill(0)));
  out.push(...chunk("acTL", [...be32(delays.length), ...be32(1)]));
  delays.forEach(([num, den], i) => {
    out.push(
      ...chunk("fcTL", [
        ...be32(i),
        ...be32(1),
        ...be32(1),
        ...be32(0),
        ...be32(0),
        num >> 8,
        num & 255,
        den >> 8,
        den & 255,
        0,
        0,
      ]),
    );
  });
  out.push(...chunk("IEND", []));
  return new Uint8Array(out);
}

describe("animationLengthMs", () => {
  it("adds up an animated WebP's frames", () => {
    // owner, 2026-11-29: an 8 s effect was cut off after 4 s on the profile
    expect(animationLengthMs(webp(new Array(64).fill(125)))).toBe(8000);
    expect(animationLengthMs(webp([40, 40, 33]))).toBe(113);
  });

  it("adds up a GIF's delays, slow-playing 0 and 1 as browsers do", () => {
    expect(animationLengthMs(gif([5, 5, 10]))).toBe(200);
    expect(animationLengthMs(gif([0, 1]))).toBe(200);
  });

  it("adds up an APNG's frames, hundredths without a denominator", () => {
    expect(
      animationLengthMs(
        apng([
          [1, 10],
          [1, 10],
          [50, 0],
        ]),
      ),
    ).toBe(700);
  });

  it("says nothing for a still picture or other bytes", () => {
    expect(animationLengthMs(webp([100]))).toBeUndefined();
    expect(animationLengthMs(gif([10]))).toBeUndefined();
    expect(animationLengthMs(new Uint8Array([1, 2, 3]))).toBeUndefined();
  });
});

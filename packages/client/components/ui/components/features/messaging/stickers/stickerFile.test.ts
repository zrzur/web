import { describe, expect, it } from "vitest";

import {
  STICKER_ACCEPT,
  fitWithin,
  isAnimatedPicture,
  stickerNameFromFile,
} from "./stickerFile";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : part,
    ),
  );

/** A PNG chunk: length, type, data, (fake) crc */
const chunk = (type: string, length = 0) =>
  [[0, 0, 0, length], type, new Array(length).fill(0), [0, 0, 0, 0]] as (
    | string
    | number[]
  )[];

const PNG = [[0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]] as (string | number[])[];

describe("moving pictures", () => {
  it("tells an APNG from a still PNG", () => {
    const still = bytes(...PNG, ...chunk("IHDR", 13), ...chunk("IDAT", 4));
    const moving = bytes(
      ...PNG,
      ...chunk("IHDR", 13),
      ...chunk("acTL", 8),
      ...chunk("IDAT", 4),
    );
    expect(isAnimatedPicture(still)).toBe(false);
    expect(isAnimatedPicture(moving)).toBe(true);
  });

  it("reads the animation flag of a WebP", () => {
    const header = (flags: number) =>
      bytes("RIFF", [0, 0, 0, 0], "WEBP", "VP8X", [10, 0, 0, 0], [flags]);
    expect(isAnimatedPicture(header(0x02))).toBe(true);
    expect(isAnimatedPicture(header(0x10))).toBe(false);
    expect(isAnimatedPicture(bytes("RIFF", [0, 0, 0, 0], "WEBP", "VP8 "))).toBe(
      false,
    );
  });

  it("counts the frames of a GIF", () => {
    const head = ["GIF89a", new Array(7).fill(0)] as (string | number[])[];
    const frame = [0x21, 0xf9, 4, 0, 0, 0, 0, 0];
    expect(isAnimatedPicture(bytes(...head, frame))).toBe(false);
    expect(isAnimatedPicture(bytes(...head, frame, frame))).toBe(true);
  });

  it("anything else is not moving", () => {
    expect(isAnimatedPicture(bytes("hello world"))).toBe(false);
  });
});

describe("sizes and names", () => {
  it("fits a picture in 320 px, shape kept, never enlarged", () => {
    expect(fitWithin(640, 320, 320)).toEqual({ width: 320, height: 160 });
    expect(fitWithin(100, 1000, 320)).toEqual({ width: 32, height: 320 });
    expect(fitWithin(120, 80, 320)).toEqual({ width: 120, height: 80 });
  });

  it("names a sticker after its file", () => {
    expect(stickerNameFromFile("party_parrot-2.gif")).toBe("party parrot 2");
    expect(stickerNameFromFile("x.png")).toBe("");
    expect(stickerNameFromFile("a".repeat(40) + ".webp")).toHaveLength(30);
  });

  it("offers only the sticker file types", () => {
    expect(STICKER_ACCEPT).toContain("image/webp");
    expect(STICKER_ACCEPT).not.toContain("svg");
  });
});

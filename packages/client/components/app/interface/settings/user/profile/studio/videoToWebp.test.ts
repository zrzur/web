import { describe, expect, it } from "vitest";

import { animatedWebp, webpChunks } from "./videoToWebp";

/** A still WebP of one chunk (its picture data is not a real picture) */
function still(type: "VP8 " | "VP8L", data: number[], alpha?: number[]) {
  const chunk = (name: string, bytes: number[]) => {
    const padded = bytes.length + (bytes.length & 1);
    const out = new Uint8Array(8 + padded);
    for (let i = 0; i < 4; i++) out[i] = name.charCodeAt(i);
    new DataView(out.buffer).setUint32(4, bytes.length, true);
    out.set(bytes, 8);
    return out;
  };
  const parts = [
    ...(alpha
      ? [chunk("VP8X", new Array(10).fill(0)), chunk("ALPH", alpha)]
      : []),
    chunk(type, data),
  ];
  const size = parts.reduce((sum, part) => sum + part.length, 4);
  const file = new Uint8Array(8 + size);
  file.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(file.buffer).setUint32(4, size, true);
  file.set([0x57, 0x45, 0x42, 0x50], 8);
  let at = 12;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

const uint24 = (bytes: Uint8Array, at: number) =>
  bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);

describe("a video made into an animated WebP", () => {
  it("puts the still pictures together as frames", () => {
    const frames = [still("VP8 ", [1, 2, 3]), still("VP8 ", [4, 5, 6, 7])];
    const file = animatedWebp(frames, [33.4, 66], 576, 1024);
    const view = new DataView(file.buffer);
    // the RIFF size is the whole file less its first 8 bytes
    expect(view.getUint32(4, true)).toBe(file.length - 8);
    const chunks = webpChunks(file);
    expect(chunks.map((chunk) => chunk.type)).toEqual([
      "VP8X",
      "ANIM",
      "ANMF",
      "ANMF",
    ]);
    const [vp8x, anim, first, second] = chunks;
    // animated, no transparency in these frames
    expect(vp8x.data[0]).toBe(0b10);
    expect(uint24(vp8x.data, 4) + 1).toBe(576);
    expect(uint24(vp8x.data, 7) + 1).toBe(1024);
    // plays for ever
    expect(
      new DataView(anim.data.buffer, anim.data.byteOffset).getUint16(4, true),
    ).toBe(0);
    // each frame: the full size, its own time, replacing the one before
    expect(uint24(first.data, 6) + 1).toBe(576);
    expect(uint24(first.data, 9) + 1).toBe(1024);
    expect(uint24(first.data, 12)).toBe(33);
    expect(uint24(second.data, 12)).toBe(66);
    expect(first.data[15]).toBe(0b10);
    // the frame holds the still's own picture chunk, not its header
    const inner = first.data.subarray(16);
    expect(String.fromCharCode(...inner.subarray(0, 4))).toBe("VP8 ");
    expect([...inner.subarray(8, 11)]).toEqual([1, 2, 3]);
    // an odd chunk is padded to an even length
    expect(inner.length).toBe(8 + 4);
  });

  it("keeps transparency, and marks the file as having it", () => {
    const frames = [
      still("VP8 ", [1, 2], [9, 9, 9]),
      still("VP8 ", [3, 4], [8, 8, 8]),
    ];
    const chunks = webpChunks(animatedWebp(frames, [50, 50], 10, 10));
    expect(chunks[0].data[0]).toBe(0b10010);
    const inner = webpChunks(
      // a frame's own chunks, read as if they were a file's
      (() => {
        const body = chunks[2].data.subarray(16);
        const file = new Uint8Array(12 + body.length);
        file.set([0x52, 0x49, 0x46, 0x46], 0);
        new DataView(file.buffer).setUint32(4, 4 + body.length, true);
        file.set([0x57, 0x45, 0x42, 0x50], 8);
        file.set(body, 12);
        return file;
      })(),
    );
    expect(inner.map((chunk) => chunk.type)).toEqual(["ALPH", "VP8 "]);
  });

  it("refuses what is not a WebP", () => {
    expect(() => webpChunks(new Uint8Array(16))).toThrow();
  });
});

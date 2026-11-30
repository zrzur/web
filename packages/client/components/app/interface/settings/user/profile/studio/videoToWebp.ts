/**
 * A WebM video made into an animated WebP in the browser, before it is sent.
 *
 * The media server used to turn WebM into a picture itself; that was slow and
 * failed too often, so WebM was refused (owner, 2026-11-30: videos in a pack
 * took far too long). Here the browser plays the video frame by frame, draws
 * each frame, encodes it as a WebP picture and puts the pictures together as
 * one animated WebP. The server receives a picture like any other; the flash
 * check and the preview see exactly what will be shown.
 */

/** Most frames in a design, as the server's own limit */
export const VIDEO_MOST_FRAMES = 120;
/** Frames a second at most */
const MOST_FPS = 30;
/** The qualities tried, best first, until the file fits its limit */
const QUALITIES = [0.85, 0.72, 0.6, 0.48];

export class VideoError extends Error {
  constructor(public reason: "unreadable" | "too-big" | "unsupported") {
    super(reason);
  }
}

/** One RIFF chunk of a WebP file */
type Chunk = { type: string; data: Uint8Array };

const ascii = (bytes: Uint8Array, at: number) =>
  String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);

/** The chunks inside a WebP file (after "RIFF <size> WEBP") */
export function webpChunks(file: Uint8Array): Chunk[] {
  if (ascii(file, 0) !== "RIFF" || ascii(file, 8) !== "WEBP")
    throw new VideoError("unsupported");
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const chunks: Chunk[] = [];
  let at = 12;
  while (at + 8 <= file.length) {
    const type = ascii(file, at);
    const size = view.getUint32(at + 4, true);
    chunks.push({ type, data: file.subarray(at + 8, at + 8 + size) });
    at += 8 + size + (size & 1);
  }
  return chunks;
}

function chunkBytes(type: string, data: Uint8Array) {
  const padded = data.length + (data.length & 1);
  const out = new Uint8Array(8 + padded);
  for (let i = 0; i < 4; i++) out[i] = type.charCodeAt(i);
  new DataView(out.buffer).setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

function uint24(target: Uint8Array, at: number, value: number) {
  target[at] = value & 0xff;
  target[at + 1] = (value >> 8) & 0xff;
  target[at + 2] = (value >> 16) & 0xff;
}

/**
 * Still WebP pictures put together as one animated WebP, each shown for its
 * own time (ms). Every picture is the full size and replaces the one before.
 */
export function animatedWebp(
  frames: Uint8Array[],
  durations: number[],
  width: number,
  height: number,
  /** 0: plays for ever */
  loops = 0,
): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  let alpha = false;
  for (const [index, frame] of frames.entries()) {
    // the picture itself: a lossy one with its transparency (ALPH + VP8),
    // or a lossless one (VP8L); never the still file's own header
    const image = webpChunks(frame).filter((chunk) =>
      ["ALPH", "VP8 ", "VP8L"].includes(chunk.type),
    );
    if (!image.length) throw new VideoError("unsupported");
    if (image.some((chunk) => chunk.type === "ALPH" || chunk.type === "VP8L"))
      alpha = true;
    const body = image.map((chunk) => chunkBytes(chunk.type, chunk.data));
    const header = new Uint8Array(16);
    // at 0, 0; the size less one; how long it shows
    uint24(header, 6, width - 1);
    uint24(header, 9, height - 1);
    uint24(header, 12, Math.max(1, Math.round(durations[index])));
    // no blending: each picture replaces the one before; no disposal
    header[15] = 0b10;
    const length = body.reduce((sum, part) => sum + part.length, 16);
    const data = new Uint8Array(length);
    data.set(header, 0);
    let at = 16;
    for (const part of body) {
      data.set(part, at);
      at += part.length;
    }
    parts.push(chunkBytes("ANMF", data));
  }

  const vp8x = new Uint8Array(10);
  // animation, and transparency when any picture has it
  vp8x[0] = 0b10 | (alpha ? 0b10000 : 0);
  uint24(vp8x, 4, width - 1);
  uint24(vp8x, 7, height - 1);
  const anim = new Uint8Array(6);
  // a clear background, then the loop count
  new DataView(anim.buffer).setUint16(4, loops, true);

  const body = [chunkBytes("VP8X", vp8x), chunkBytes("ANIM", anim), ...parts];
  const size = body.reduce((sum, part) => sum + part.length, 4);
  const out = new Uint8Array(8 + size);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(out.buffer).setUint32(4, size, true);
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  let at = 12;
  for (const part of body) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** A video's real length: a recorded WebM often says "Infinity" at first */
async function lengthOf(video: HTMLVideoElement) {
  if (Number.isFinite(video.duration) && video.duration > 0)
    return video.duration;
  await new Promise<void>((done) => {
    const settle = () => {
      if (Number.isFinite(video.duration)) {
        video.removeEventListener("durationchange", settle);
        done();
      }
    };
    video.addEventListener("durationchange", settle);
    // asking for a time past the end makes the browser read to it
    video.currentTime = 1e7;
    setTimeout(done, 3000);
  });
  return Number.isFinite(video.duration) ? video.duration : 0;
}

function seek(video: HTMLVideoElement, time: number) {
  return new Promise<void>((done, fail) => {
    const ok = () => {
      video.removeEventListener("error", bad);
      done();
    };
    const bad = () => {
      video.removeEventListener("seeked", ok);
      fail(new VideoError("unreadable"));
    };
    video.addEventListener("seeked", ok, { once: true });
    video.addEventListener("error", bad, { once: true });
    video.currentTime = time;
  });
}

export type VideoPicture = {
  blob: Blob;
  width: number;
  height: number;
  /** one play, in ms */
  length: number;
  frames: number;
};

/**
 * The video as an animated WebP of at most `maxBytes`: up to 30 frames a
 * second and 120 frames, at the best quality that fits.
 * @param maxSeconds frames past this are not read (the caller refuses a
 *   longer video before, with its own words)
 */
export async function videoToWebp(
  source: Blob,
  options: { maxBytes: number; maxSeconds: number; loops?: number },
): Promise<VideoPicture> {
  if (typeof OffscreenCanvas === "undefined")
    throw new VideoError("unsupported");
  const url = URL.createObjectURL(source);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    await new Promise<void>((done, fail) => {
      video.onloadeddata = () => done();
      video.onerror = () => fail(new VideoError("unreadable"));
      video.src = url;
    });
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) throw new VideoError("unreadable");
    const seconds = Math.min(await lengthOf(video), options.maxSeconds);
    if (!seconds) throw new VideoError("unreadable");

    const count = Math.max(
      2,
      Math.min(VIDEO_MOST_FRAMES, Math.round(seconds * MOST_FPS)),
    );
    const step = seconds / count;
    // every frame drawn once; each quality only encodes them again
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new VideoError("unsupported");
    const pictures: ImageBitmap[] = [];
    try {
      for (let index = 0; index < count; index++) {
        // the middle of each frame's time: never the black before the first
        await seek(video, Math.min(seconds - 0.001, (index + 0.5) * step));
        pictures.push(await createImageBitmap(video));
      }
      const durations = pictures.map(() => step * 1000);
      for (const quality of QUALITIES) {
        const frames: Uint8Array[] = [];
        for (const picture of pictures) {
          context.clearRect(0, 0, width, height);
          context.drawImage(picture, 0, 0);
          const still = await canvas.convertToBlob({
            type: "image/webp",
            quality,
          });
          // a browser that can't write WebP gives a PNG
          if (still.type !== "image/webp") throw new VideoError("unsupported");
          frames.push(new Uint8Array(await still.arrayBuffer()));
        }
        const bytes = animatedWebp(
          frames,
          durations,
          width,
          height,
          options.loops,
        );
        if (bytes.length <= options.maxBytes)
          return {
            blob: new Blob([bytes], { type: "image/webp" }),
            width,
            height,
            length: Math.round(seconds * 1000),
            frames: count,
          };
      }
      throw new VideoError("too-big");
    } finally {
      pictures.forEach((picture) => picture.close());
    }
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

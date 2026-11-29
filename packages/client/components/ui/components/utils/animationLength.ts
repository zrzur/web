/**
 * How long one play of an animated picture lasts, read from its bytes: the
 * frame times of an animated WebP, GIF or APNG added up. Undefined for a
 * still picture or a file that can't be read, so the caller keeps its own
 * default.
 *
 * Browsers show a GIF frame of 0 or 1 hundredths as 1/10 s, and an APNG
 * delay with no denominator as hundredths: the same here, so the length is
 * what a viewer sees.
 */
export function animationLengthMs(bytes: Uint8Array): number | undefined {
  if (isWebp(bytes)) return webpLength(bytes);
  if (isGif(bytes)) return gifLength(bytes);
  if (isPng(bytes)) return apngLength(bytes);
  return undefined;
}

/** The same, for a file */
export async function animationLengthOf(file: Blob) {
  try {
    return animationLengthMs(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return undefined;
  }
}

const text = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

const isWebp = (bytes: Uint8Array) =>
  bytes.length >= 12 &&
  text(bytes, 0, 4) === "RIFF" &&
  text(bytes, 8, 4) === "WEBP";

const isGif = (bytes: Uint8Array) =>
  bytes.length >= 13 && text(bytes, 0, 4) === "GIF8";

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const isPng = (bytes: Uint8Array) =>
  bytes.length >= 8 && PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);

/** Each ANMF chunk carries its frame's time in ms (24 bits, little endian) */
function webpLength(bytes: Uint8Array) {
  let at = 12;
  let total = 0;
  let frames = 0;
  while (at + 8 <= bytes.length) {
    const type = text(bytes, at, 4);
    const size =
      (bytes[at + 4] |
        (bytes[at + 5] << 8) |
        (bytes[at + 6] << 16) |
        (bytes[at + 7] << 24)) >>>
      0;
    if (type === "ANMF" && at + 8 + 15 <= bytes.length) {
      const d = at + 8 + 12;
      total += bytes[d] | (bytes[d + 1] << 8) | (bytes[d + 2] << 16);
      frames++;
    }
    at += 8 + size + (size & 1);
  }
  return frames > 1 ? total : undefined;
}

/** Each frame's Graphic Control Extension says its delay in 1/100 s */
function gifLength(bytes: Uint8Array) {
  let at = 13;
  // the global colour table follows the screen descriptor
  const packed = bytes[10];
  if (packed & 0x80) at += 3 * 2 ** ((packed & 0x07) + 1);
  let total = 0;
  let frames = 0;
  let delay = 0;
  while (at < bytes.length) {
    const block = bytes[at];
    if (block === 0x3b) break; // trailer
    if (block === 0x21) {
      // extension: a graphic control one holds the next frame's delay
      if (bytes[at + 1] === 0xf9 && bytes[at + 2] === 4) {
        delay = bytes[at + 4] | (bytes[at + 5] << 8);
      }
      at += 2;
      while (at < bytes.length && bytes[at] !== 0) at += bytes[at] + 1;
      at += 1;
    } else if (block === 0x2c) {
      // image descriptor, its own colour table, then the image data
      const local = bytes[at + 9];
      at += 10;
      if (local & 0x80) at += 3 * 2 ** ((local & 0x07) + 1);
      at += 1; // LZW minimum code size
      while (at < bytes.length && bytes[at] !== 0) at += bytes[at] + 1;
      at += 1;
      total += (delay <= 1 ? 10 : delay) * 10;
      frames++;
      delay = 0;
    } else {
      return undefined;
    }
  }
  return frames > 1 ? total : undefined;
}

/** An APNG has an acTL chunk, and each frame an fcTL with its delay */
function apngLength(bytes: Uint8Array) {
  let at = 8;
  let total = 0;
  let frames = 0;
  let animated = false;
  while (at + 8 <= bytes.length) {
    const size =
      ((bytes[at] << 24) |
        (bytes[at + 1] << 16) |
        (bytes[at + 2] << 8) |
        bytes[at + 3]) >>>
      0;
    const type = text(bytes, at + 4, 4);
    const data = at + 8;
    if (type === "acTL") animated = true;
    if (type === "fcTL" && data + 24 <= bytes.length) {
      const num = (bytes[data + 20] << 8) | bytes[data + 21];
      const den = (bytes[data + 22] << 8) | bytes[data + 23];
      total += (num * 1000) / (den || 100);
      frames++;
    }
    if (type === "IEND") break;
    at = data + size + 4;
  }
  return animated && frames > 1 ? Math.round(total) : undefined;
}

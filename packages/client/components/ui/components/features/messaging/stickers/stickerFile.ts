/**
 * Checks on a sticker picture before it is uploaded (the server checks it
 * again): PNG, APNG, GIF or WebP, at most 512 KB, at most 320 px a side. A
 * still picture that is larger is scaled down here; a moving one can't be
 * without losing its animation, so it is refused with the reason.
 */

/** Longest side of a sticker, in pixels (the server's limit) */
export const STICKER_MAX_SIDE = 320;
/** Largest sticker file when the server names no limit */
export const STICKER_DEFAULT_BYTES = 512_000;

/** File types a sticker may be */
export const STICKER_TYPES = [
  "image/png",
  "image/apng",
  "image/gif",
  "image/webp",
];
/** What the file picker offers */
export const STICKER_ACCEPT =
  ".png,.apng,.gif,.webp," + STICKER_TYPES.join(",");

export type StickerProblem =
  | "type"
  | "size"
  | "animated_too_big"
  | "unreadable";

/** Whether the bytes are a moving picture (APNG, animated WebP, or a GIF of more than one frame) */
export function isAnimatedPicture(bytes: Uint8Array): boolean {
  const at = (offset: number, text: string) =>
    [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  // PNG: an animation control chunk before the image data
  if (bytes[0] === 0x89 && at(1, "PNG")) {
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      const length =
        ((bytes[offset] << 24) |
          (bytes[offset + 1] << 16) |
          (bytes[offset + 2] << 8) |
          bytes[offset + 3]) >>>
        0;
      if (at(offset + 4, "acTL")) return true;
      if (at(offset + 4, "IDAT")) return false;
      offset += 12 + length;
    }
    return false;
  }
  // WebP: the extended header's animation flag
  if (at(0, "RIFF") && at(8, "WEBP")) {
    return at(12, "VP8X") && (bytes[20] & 0x02) !== 0;
  }
  // GIF: more than one image in the file
  if (at(0, "GIF8")) {
    let images = 0;
    for (let i = 13; i < bytes.length - 1; i++) {
      // a graphic control block comes before each frame
      if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && ++images > 1)
        return true;
    }
    return false;
  }
  return false;
}

/** Width and height that fit in a square of `max`, shape kept */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** A name from the file name: no extension, separators as spaces, 2-30 characters */
export function stickerNameFromFile(fileName: string): string {
  const name = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 30)
    .trim();
  return name.length >= 2 ? name : "";
}

/**
 * The file to upload for this picture: as it is, or scaled down to 320 px if
 * it is a still picture that is larger. Returns the problem instead when it
 * can't be a sticker.
 */
export async function prepareStickerFile(
  file: File,
  maxBytes: number,
): Promise<{ file: File; animated: boolean } | { problem: StickerProblem }> {
  if (!STICKER_TYPES.includes(file.type)) return { problem: "type" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const animated = isAnimatedPicture(bytes);

  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    return { problem: "unreadable" };
  }
  const { width, height } = picture;
  if (Math.max(width, height) <= STICKER_MAX_SIDE) {
    picture.close();
    return file.size > maxBytes ? { problem: "size" } : { file, animated };
  }
  if (animated) {
    picture.close();
    return { problem: "animated_too_big" };
  }

  // a still picture: drawn again at 320 px, as PNG (keeps transparency)
  const size = fitWithin(width, height, STICKER_MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    picture.close();
    return { problem: "unreadable" };
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, size.width, size.height);
  picture.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) return { problem: "unreadable" };
  if (blob.size > maxBytes) return { problem: "size" };
  const name = file.name.replace(/\.[^.]+$/, "") + ".png";
  return {
    file: new File([blob], name, { type: "image/png" }),
    animated: false,
  };
}

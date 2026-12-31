/**
 * Pictures between a page and the person. Whatever comes in is drawn anew,
 * so nothing hidden in the file (where it was taken, by what) goes on, and
 * no file that is not a picture ever does.
 */
const READ = 16 << 20;
const SIDE = 8192;
const GIVEN = 2 << 20;

export type PictureKind = "png" | "jpeg" | "webp" | "gif";

/** By what is in it, not by its name */
export function kindOf(b: Uint8Array): PictureKind | undefined {
  const is = (at: number, ...bytes: number[]) =>
    bytes.every((x, i) => b[at + i] === x);
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (is(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50))
    return "webp";
  if (is(0, 0x47, 0x49, 0x46, 0x38)) return "gif";
  return undefined;
}

/** `data:image/…;base64,…` and nothing else */
export function fromData(url: string): Uint8Array | undefined {
  const match =
    /^data:image\/[a-z+.-]{1,20};base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
  if (!match || match[1].length > READ * 1.4) return undefined;
  try {
    return Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0));
  } catch {
    return undefined;
  }
}

/** @returns a data URL of a new PNG or JPEG, at most 2 MB; none: no picture */
export async function madeAnew(bytes: Uint8Array): Promise<string | undefined> {
  const kind = kindOf(bytes);
  if (!kind || bytes.length > READ) return undefined;
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(
      new Blob([bytes as BlobPart], { type: `image/${kind}` }),
    );
  } catch {
    return undefined;
  }
  try {
    if (Math.max(picture.width, picture.height) > SIDE) return undefined;
    for (const side of [1920, 1280, 800]) {
      const less = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * less));
      canvas.height = Math.max(1, Math.round(picture.height * less));
      const draw = canvas.getContext("2d");
      if (!draw) return undefined;
      draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const type = kind === "jpeg" ? "image/jpeg" : "image/png";
      const url = canvas.toDataURL(type, 0.9);
      if ((url.length * 3) / 4 <= GIVEN) return url;
    }
    return undefined;
  } finally {
    picture.close();
  }
}

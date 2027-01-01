/**
 * The own pictures of the tall arrangement: a small copy of each, kept in
 * this browser only (IndexedDB) and never sent anywhere. Copies nothing
 * shows any more go when the arranging ends.
 */
import { diskGet, diskSet } from "../disk";

import { ownFile } from "./screenPart";

/** The longest side of the copy (px) */
const LONGEST = 1600;
const INDEX = "screenPictures";
const keyOf = (file: string) => `screenPicture:${file}`;

/** What the file dialog offers */
export const PICTURE_TYPES = "image/png,image/jpeg,image/webp,image/gif";

async function names(): Promise<string[]> {
  const list = await diskGet<unknown>(INDEX);
  return Array.isArray(list) ? list.filter(ownFile) : [];
}

/** The size of the copy of a picture */
export function smallSize(w: number, h: number): { w: number; h: number } {
  const k = Math.min(1, LONGEST / Math.max(w, h, 1));
  return {
    w: Math.max(1, Math.round(w * k)),
    h: Math.max(1, Math.round(h * k)),
  };
}

/** A small copy of the picture; throws when it is none */
async function smallCopy(
  from: Blob,
): Promise<{ blob: Blob; kind: "png" | "jpg" }> {
  const picture = await createImageBitmap(from);
  const { w, h } = smallSize(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, w, h);
  picture.close();
  // see-through places stay so
  let clear = false;
  if (from.type !== "image/jpeg") {
    const { data } = context.getImageData(0, 0, w, h);
    for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 255;
  }
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, clear ? "image/png" : "image/jpeg", 0.85),
  );
  if (!blob) throw new Error("no copy");
  return { blob, kind: clear ? "png" : "jpg" };
}

/** Keeps a small copy; its name, or nothing when the file is no picture */
export async function keepPicture(
  part: string,
  from: Blob,
): Promise<string | undefined> {
  try {
    const { blob, kind } = await smallCopy(from);
    // a name of its own each time
    const file = `${part.replace(/[^A-Za-z0-9]/g, "")}-${Date.now()}.${kind}`;
    await diskSet(keyOf(file), blob);
    await diskSet(INDEX, [...(await names()), file]);
    return file;
  } catch {
    return undefined;
  }
}

export async function readPicture(file: string): Promise<Blob | undefined> {
  if (!ownFile(file)) return undefined;
  const kept = await diskGet<unknown>(keyOf(file)).catch(() => null);
  return kept instanceof Blob ? kept : undefined;
}

/** Copies no arrangement shows any more go */
export async function sweepPictures(used: Set<string>) {
  try {
    const all = await names();
    const gone = all.filter((file) => !used.has(file));
    if (!gone.length) return;
    for (const file of gone) await diskSet(keyOf(file), null);
    await diskSet(
      INDEX,
      all.filter((file) => used.has(file)),
    );
  } catch {
    // storage is closed (private window): nothing was kept either
  }
}

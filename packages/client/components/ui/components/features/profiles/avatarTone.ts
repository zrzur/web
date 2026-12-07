/**
 * The colour of a picture, for a profile with no banner of its own (owner,
 * 2026-12-07: "each person's profile takes its colour from their picture
 * when they chose none"). Vivid, mid-light pixels count most; near-black,
 * near-white and see-through ones not at all, so a dark outline or a white
 * background does not wash the colour out.
 */

/** The weighted colour of RGBA pixels, as #RRGGBB; undefined when none counts */
export function toneOfPixels(data: ArrayLike<number>): string | undefined {
  let r = 0;
  let g = 0;
  let b = 0;
  let total = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const pr = data[i] / 255;
    const pg = data[i + 1] / 255;
    const pb = data[i + 2] / 255;
    const max = Math.max(pr, pg, pb);
    const min = Math.min(pr, pg, pb);
    const light = (max + min) / 2;
    if (light < 0.12 || light > 0.92) continue;
    const chroma = max - min;
    const saturation =
      chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * light - 1));
    const weight = saturation * (1 - Math.abs(light - 0.5)) + 0.05;
    r += data[i] * weight;
    g += data[i + 1] * weight;
    b += data[i + 2] * weight;
    total += weight;
  }
  if (!total) return undefined;
  const hex = (value: number) =>
    Math.round(value / total)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

const tones = new Map<string, Promise<string | undefined>>();

/**
 * The colour of the picture at an address, read once per address. A
 * picture the browser may not read (no CORS) gives undefined, and the
 * banner keeps the theme's colour.
 */
export function avatarTone(url: string): Promise<string | undefined> {
  let tone = tones.get(url);
  if (tone) return tone;
  tone = new Promise<string | undefined>((resolve) => {
    if (typeof Image === "undefined" || typeof document === "undefined")
      return resolve(undefined);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return resolve(undefined);
        context.drawImage(image, 0, 0, 24, 24);
        resolve(toneOfPixels(context.getImageData(0, 0, 24, 24).data));
      } catch {
        resolve(undefined);
      }
    };
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
  tones.set(url, tone);
  return tone;
}

/** The banner drawn in a picture's colour: full at the top corner, deeper below */
export function toneBanner(tone: string) {
  return `linear-gradient(135deg, color-mix(in srgb, ${tone} 72%, var(--z-bg-raised)), color-mix(in srgb, ${tone} 34%, var(--z-bg-app)))`;
}

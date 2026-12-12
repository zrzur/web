/**
 * Ready-made server banners (owner, 2026-12-12): a server without a
 * picture of its own picks one of these. Flat vector art, one colour each
 * with a few shapes in its own tones (no gradients, no cross shapes; see
 * docs/design/README.md). A pick is drawn at 1920 × 1080 and uploaded as
 * the server's banner like any picture, so nothing new is stored.
 */

export interface BannerPreset {
  id: string;
  /** The colour the thumbnail shows while it draws */
  colour: string;
  /** The picture, as SVG in a 1920 × 1080 box */
  svg: string;
}

const W = 1920;
const H = 1080;

function frame(background: string, shapes: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ` +
    `width="${W}" height="${H}"><rect width="${W}" height="${H}" ` +
    `fill="${background}"/>${shapes}</svg>`
  );
}

/** Small round "stars" spread over the sky, the same every time */
function dots(colour: string, count: number, seed: number, maxY: number) {
  let value = seed;
  const next = () => {
    value = (value * 9301 + 49297) % 233280;
    return value / 233280;
  };
  let out = "";
  for (let i = 0; i < count; i++) {
    const r = 3 + Math.round(next() * 5);
    out += `<circle cx="${Math.round(next() * W)}" cy="${Math.round(
      next() * maxY,
    )}" r="${r}" fill="${colour}"/>`;
  }
  return out;
}

export const BANNER_PRESETS: BannerPreset[] = [
  {
    id: "rose",
    colour: "#e0195f",
    svg: frame(
      "#e0195f",
      `<circle cx="1640" cy="180" r="420" fill="#e83a75"/>` +
        `<circle cx="1500" cy="900" r="260" fill="#c8114f"/>` +
        `<circle cx="260" cy="980" r="320" fill="#e83a75"/>` +
        `<circle cx="420" cy="160" r="90" fill="#c8114f"/>`,
    ),
  },
  {
    id: "night",
    colour: "#1e2550",
    svg: frame(
      "#1e2550",
      dots("#8f9bd6", 70, 7, 760) +
        `<circle cx="1520" cy="300" r="150" fill="#f4d35e"/>` +
        `<circle cx="1585" cy="255" r="150" fill="#1e2550"/>` +
        `<path d="M0 860 Q480 700 960 860 T1920 840 V1080 H0Z" fill="#161b3d"/>`,
    ),
  },
  {
    id: "meadow",
    colour: "#2f9e5b",
    svg: frame(
      "#8fd3a8",
      `<circle cx="1560" cy="260" r="120" fill="#fff3b0"/>` +
        `<path d="M0 700 Q520 480 1040 680 T1920 620 V1080 H0Z" fill="#3fb46c"/>` +
        `<path d="M0 860 Q640 700 1280 860 T1920 820 V1080 H0Z" fill="#2f9e5b"/>`,
    ),
  },
  {
    id: "ocean",
    colour: "#1c7ed6",
    svg: frame(
      "#1c7ed6",
      `<path d="M0 520 Q240 440 480 520 T960 520 T1440 520 T1920 520 V1080 H0Z" fill="#339af0"/>` +
        `<path d="M0 700 Q240 620 480 700 T960 700 T1440 700 T1920 700 V1080 H0Z" fill="#1971c2"/>` +
        `<path d="M0 880 Q240 800 480 880 T960 880 T1440 880 T1920 880 V1080 H0Z" fill="#1864ab"/>`,
    ),
  },
  {
    id: "sunset",
    colour: "#f76707",
    svg: frame(
      "#f76707",
      `<circle cx="960" cy="640" r="300" fill="#ffd43b"/>` +
        `<path d="M0 1080 L520 560 L900 900 L1260 520 L1920 1080Z" fill="#d9480f"/>` +
        `<path d="M0 1080 L360 820 L760 1080Z" fill="#c2410c"/>`,
    ),
  },
  {
    id: "grape",
    colour: "#6741d9",
    svg: frame(
      "#6741d9",
      Array.from({ length: 9 }, (_, row) =>
        Array.from(
          { length: 16 },
          (_, col) =>
            `<circle cx="${60 + col * 120 + (row % 2) * 60}" cy="${
              60 + row * 120
            }" r="14" fill="#7950f2"/>`,
        ).join(""),
      ).join(""),
    ),
  },
  {
    id: "slate",
    colour: "#343a40",
    svg: frame(
      "#343a40",
      Array.from(
        { length: 14 },
        (_, i) =>
          `<path d="M${i * 220 - 1080} 1080 L${i * 220} 0 L${
            i * 220 + 90
          } 0 L${i * 220 - 990} 1080Z" fill="#3d444b"/>`,
      ).join(""),
    ),
  },
  {
    id: "sand",
    colour: "#f2c66d",
    svg: frame(
      "#f2c66d",
      `<circle cx="300" cy="260" r="200" fill="#f6d58e"/>` +
        `<circle cx="1700" cy="820" r="340" fill="#e8b04b"/>` +
        `<circle cx="1180" cy="180" r="70" fill="#e8b04b"/>` +
        `<circle cx="760" cy="900" r="120" fill="#f6d58e"/>`,
    ),
  },
];

/** The preset as an image address, for its thumbnail */
export function presetUrl(preset: BannerPreset): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(preset.svg)}`;
}

/** The preset drawn at 1920 × 1080, as a file to upload */
export async function presetFile(preset: BannerPreset): Promise<File> {
  const image = new Image();
  image.decoding = "async";
  image.src = presetUrl(preset);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.getContext("2d")!.drawImage(image, 0, 0, W, H);
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/webp", 0.92),
  );
  if (!blob) throw new Error("Could not draw the banner");
  return new File([blob], `banner-${preset.id}.webp`, { type: "image/webp" });
}

/**
 * Ready-made server banners (owner, 2026-12-12): a server without a
 * picture of its own picks one of these scenes. Smooth vector art at
 * 1920 × 1080 in public/banners, drawn by docs/design/banners/make-banners.py
 * in the workspace (no cross shapes; stars are round). A pick is drawn to a
 * WebP and put in as the server's banner like any upload, so nothing new
 * is stored.
 */

export interface BannerPreset {
  id: string;
  /** The colour the thumbnail shows while it loads */
  colour: string;
  /** Where the picture is served */
  src: string;
}

const W = 1920;
const H = 1080;

const scene = (id: string, colour: string): BannerPreset => ({
  id,
  colour,
  src: `/banners/${id}.svg`,
});

export const BANNER_PRESETS: BannerPreset[] = [
  scene("aurora", "#0a1d38"),
  scene("dunes", "#ff9a5c"),
  scene("ocean", "#6b3a7d"),
  scene("mist", "#7aaba7"),
  scene("city", "#24114a"),
  scene("space", "#1a0f3d"),
  scene("rose", "#3a0c2a"),
  scene("lake", "#bcd3f0"),
];

/** The preset drawn at 1920 × 1080, as a file to upload */
export async function presetFile(preset: BannerPreset): Promise<File> {
  const image = new Image();
  image.decoding = "async";
  image.src = preset.src;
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

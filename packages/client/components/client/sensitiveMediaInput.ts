/**
 * The model's input from a 224 x 224 RGBA picture: open_nsfw's own
 * preparation (BGR order, mean subtracted, one row after the other,
 * channels last)
 */
const MEAN_BGR = [104, 117, 123];

/**
 * @param rgba 224 * 224 * 4 bytes, as `getImageData` gives them
 * @returns 224 * 224 * 3 floats
 */
export function modelInput(rgba: Uint8ClampedArray | Uint8Array): Float32Array {
  const pixels = rgba.length / 4;
  const out = new Float32Array(pixels * 3);
  for (let i = 0; i < pixels; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    out[i * 3] = b - MEAN_BGR[0];
    out[i * 3 + 1] = g - MEAN_BGR[1];
    out[i * 3 + 2] = r - MEAN_BGR[2];
  }
  return out;
}

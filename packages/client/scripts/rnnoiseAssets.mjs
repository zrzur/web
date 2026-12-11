import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

/** The camera background's model and licence (vendor/mediapipe/SOURCES.md) */
export const MEDIAPIPE_VENDOR_FILES = ["selfie_segmenter.tflite", "LICENSE"];

/** MediaPipe's WebAssembly, from node_modules (not kept in git) */
export const MEDIAPIPE_WASM_FILES = [
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
  "vision_wasm_nosimd_internal.js",
  "vision_wasm_nosimd_internal.wasm",
];

/**
 * `wasm/` of the @mediapipe/tasks-vision that @livekit/track-processors
 * uses (its own dependency, so it is found from there)
 */
export function mediapipeWasmFolder(from = import.meta.url) {
  const require = createRequire(from);
  const processors = require.resolve("@livekit/track-processors/package.json");
  const vision = createRequire(processors).resolve("@mediapipe/tasks-vision");
  return resolve(dirname(vision), "wasm");
}

/** Copy the model and the WebAssembly into `<assets>/mediapipe/` */
export function copyMediapipe(
  assets,
  vendor = resolve("vendor", "mediapipe"),
  wasm = mediapipeWasmFolder(),
) {
  const target = resolve(assets, "mediapipe");
  mkdirSync(target, { recursive: true });
  for (const file of MEDIAPIPE_VENDOR_FILES)
    copyFileSync(resolve(vendor, file), resolve(target, file));
  for (const file of MEDIAPIPE_WASM_FILES)
    copyFileSync(resolve(wasm, file), resolve(target, file));
  return target;
}

/** The noise filter's files (vendor/rnnoise/SOURCES.md), served at /assets/rnnoise/ */
export const RNNOISE_FILES = ["RNNoiseWorklet.js", "rnnoise.wasm", "LICENSE"];

/**
 * Copy the vendored files into `<assets>/rnnoise/`. `assets` is the folder
 * public/assets points to (the real assets or scripts/assets_fallback);
 * both ignore rnnoise/ in git.
 */
export function copyRnnoise(assets, vendor = resolve("vendor", "rnnoise")) {
  const target = resolve(assets, "rnnoise");
  mkdirSync(target, { recursive: true });
  for (const file of RNNOISE_FILES)
    copyFileSync(resolve(vendor, file), resolve(target, file));
  return target;
}

/** DeepFilterNet's files (vendor/deepfilter/SOURCES.md), served at /assets/deepfilter/ */
export const DEEPFILTER_FILES = [
  "DeepFilterWorklet.js",
  "DeepFilterWorker.js",
  "shim.js",
  "df.js",
  "df_bg.wasm",
  "DeepFilterNet3_onnx.bin",
  "LICENSE-MIT",
  "LICENSE-APACHE",
];

/** Copy the vendored DeepFilterNet files into `<assets>/deepfilter/` */
export function copyDeepFilter(
  assets,
  vendor = resolve("vendor", "deepfilter"),
) {
  const target = resolve(assets, "deepfilter");
  mkdirSync(target, { recursive: true });
  for (const file of DEEPFILTER_FILES)
    copyFileSync(resolve(vendor, file), resolve(target, file));
  return target;
}

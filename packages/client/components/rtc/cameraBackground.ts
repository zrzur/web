/**
 * Camera background: off, blurred, or replaced by a picture. The choice is
 * kept on this device only (the voice store is not synced), and a picture
 * the person adds stays in this browser's local storage: it is never sent
 * anywhere except, as part of the camera picture, to the call.
 *
 * Everything here is plain data, so it loads with the settings; the effect
 * itself (MediaPipe and WebGL) loads only when it is used, see
 * cameraBackgroundEffect.ts.
 */
import { createSignal } from "solid-js";

/** What is done to the camera's background */
export type CameraBackgroundMode = "off" | "blur" | "image";

export const CAMERA_BACKGROUND_MODES: CameraBackgroundMode[] = [
  "off",
  "blur",
  "image",
];

/** Pictures that come with Zrzur (our own artwork, public/camera-backgrounds) */
export const BUILT_IN_BACKGROUNDS = [
  "dusk",
  "raspberry",
  "aurora",
  "studio",
] as const;

export type BuiltInBackground = (typeof BUILT_IN_BACKGROUNDS)[number];

/** A picture from the list above, or the person's own ("custom") */
export type CameraBackgroundImage = BuiltInBackground | "custom";

export const DEFAULT_BACKGROUND_IMAGE: CameraBackgroundImage = "dusk";

/** Processor name of the effect on a camera track */
export const CAMERA_EFFECT_NAME = "zrzur-camera-background";

/** Blur strength handed to the effect (pixels at the camera's size) */
export const BLUR_RADIUS = 12;

/** Is this a picture the app knows? */
export function isBackgroundImage(
  value: unknown,
): value is CameraBackgroundImage {
  return (
    value === "custom" ||
    (BUILT_IN_BACKGROUNDS as readonly unknown[]).includes(value)
  );
}

/** Address of a built-in picture, following the build's base path */
export function builtInBackgroundUrl(
  id: BuiltInBackground,
  base: string,
  page: string,
): string {
  const folder = base.endsWith("/") ? base : `${base}/`;
  return new URL(`${folder}camera-backgrounds/${id}.svg`, page).href;
}

/**
 * Where MediaPipe's files are: the app's own copy at `<base>assets/mediapipe/`
 * (the WebAssembly copied from node_modules by scripts/copyAssets.mjs, the
 * model from vendor/mediapipe). Without this the library fetches them from
 * jsDelivr and Google, which the page policy refuses and which would tell
 * those hosts that a camera effect is in use.
 */
export function mediapipeAssets(base: string, page: string) {
  const folder = new URL(
    `${base.endsWith("/") ? base : `${base}/`}assets/mediapipe/`,
    page,
  ).href;
  return {
    // FilesetResolver adds "/vision_wasm_internal.js" itself
    tasksVisionFileSet: folder.replace(/\/$/, ""),
    modelAssetPath: `${folder}selfie_segmenter.tflite`,
  };
}

/** What the effect is asked to do; undefined when the camera is sent as it is */
export type BackgroundEffect =
  | { mode: "background-blur"; blurRadius: number }
  | { mode: "virtual-background"; imagePath: string };

/**
 * The effect for a choice. A picture that is missing (the person's own was
 * removed, or local storage was cleared) falls back to the first built-in
 * one, so the background stays hidden as the person asked.
 */
export function backgroundEffect(
  mode: CameraBackgroundMode,
  image: CameraBackgroundImage,
  custom: string | undefined,
  url: (id: BuiltInBackground) => string,
): BackgroundEffect | undefined {
  switch (mode) {
    case "blur":
      return { mode: "background-blur", blurRadius: BLUR_RADIUS };
    case "image":
      return {
        mode: "virtual-background",
        imagePath:
          image === "custom"
            ? (custom ?? url(BUILT_IN_BACKGROUNDS[0]))
            : url(image),
      };
    default:
      return undefined;
  }
}

/** The effect for the person's choice on this device (reactive) */
export function chosenBackgroundEffect(
  mode: CameraBackgroundMode,
  image: CameraBackgroundImage,
): BackgroundEffect | undefined {
  return backgroundEffect(
    mode,
    image,
    mode === "image" && image === "custom" ? customBackground() : undefined,
    (id) => builtInBackgroundUrl(id, import.meta.env.BASE_URL, location.href),
  );
}

/**
 * Can this browser run the effect? It needs WebGL 2, OffscreenCanvas,
 * VideoFrame and either insertable streams or canvas capture (the same
 * checks @livekit/track-processors makes, without loading it).
 */
export function backgroundEffectSupported(
  scope: typeof globalThis = globalThis,
): boolean {
  try {
    const doc = scope.document;
    if (
      !doc ||
      typeof scope.OffscreenCanvas === "undefined" ||
      typeof scope.VideoFrame === "undefined" ||
      typeof scope.createImageBitmap === "undefined"
    )
      return false;
    const streams =
      "MediaStreamTrackProcessor" in scope &&
      "MediaStreamTrackGenerator" in scope;
    const capture =
      typeof scope.HTMLCanvasElement !== "undefined" &&
      "captureStream" in scope.HTMLCanvasElement.prototype;
    if (!streams && !capture) return false;
    return !!doc.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------
 * The person's own picture: local storage on this device only
 * ---------------------------------------------------------------------- */

const CUSTOM_KEY = "zrzur:camera-background";

/** Largest side of a stored picture: the camera is sent at 720p at most */
export const CUSTOM_MAX = { width: 1280, height: 720 };

/** Pictures above this are refused before they are read (bytes) */
export const CUSTOM_FILE_LIMIT = 15 * 1024 * 1024;

/** The stored picture as a data: URL, or undefined */
export function loadCustomBackground(
  storage: Pick<Storage, "getItem"> | undefined = safeStorage(),
): string | undefined {
  try {
    const value = storage?.getItem(CUSTOM_KEY);
    return value && value.startsWith("data:image/") ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Keep a picture (a data: URL); false when the browser refused it (full) */
export function saveCustomBackground(
  dataUrl: string,
  storage: Pick<Storage, "setItem"> | undefined = safeStorage(),
): boolean {
  if (!dataUrl.startsWith("data:image/")) return false;
  try {
    storage?.setItem(CUSTOM_KEY, dataUrl);
    return !!storage;
  } catch {
    return false;
  }
}

/** Forget the person's picture */
export function removeCustomBackground(
  storage: Pick<Storage, "removeItem"> | undefined = safeStorage(),
) {
  try {
    storage?.removeItem(CUSTOM_KEY);
  } catch {
    /* storage refused: nothing was kept */
  }
}

/** Size that fits `max` and keeps the picture's shape (never enlarged) */
export function fitWithin(
  width: number,
  height: number,
  max: { width: number; height: number } = CUSTOM_MAX,
) {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, max.width / width, max.height / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Read a picture the person chose and make it small enough to keep: at most
 * 1280 × 720, as JPEG. Anything that is not a picture is refused.
 */
export async function prepareCustomBackground(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  if (file.size > CUSTOM_FILE_LIMIT) throw new Error("too large");
  const bitmap = await createImageBitmap(file);
  try {
    const size = fitWithin(bitmap.width, bitmap.height);
    if (!size.width) throw new Error("empty image");
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    // JPEG has no transparency: see-through parts would turn black, so they
    // get the app's raised surface instead (the Blur tile's colour)
    context.fillStyle = "#191B2A";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

const [custom, setCustom] = createSignal<string | undefined>();
let customRead = false;

/** The person's picture, read from local storage once (reactive) */
export function customBackground(): string | undefined {
  if (!customRead) {
    customRead = true;
    setCustom(loadCustomBackground());
  }
  return custom();
}

/** Keep (or with undefined, forget) the person's picture; false if refused */
export function setCustomBackground(dataUrl: string | undefined): boolean {
  customRead = true;
  if (dataUrl === undefined) {
    removeCustomBackground();
    setCustom(undefined);
    return true;
  }
  if (!saveCustomBackground(dataUrl)) return false;
  setCustom(dataUrl);
  return true;
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

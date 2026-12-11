import { afterEach, describe, expect, it, vi } from "vitest";

import type { State } from "../state";
import { Voice } from "../state/stores/Voice";

import {
  BLUR_RADIUS,
  BUILT_IN_BACKGROUNDS,
  backgroundEffect,
  backgroundEffectSupported,
  builtInBackgroundUrl,
  fitWithin,
  isBackgroundImage,
  loadCustomBackground,
  mediapipeAssets,
  prepareCustomBackground,
  removeCustomBackground,
  saveCustomBackground,
} from "./cameraBackground";

const url = (id: string) =>
  `https://app.zrzur.com/camera-backgrounds/${id}.svg`;

describe("camera background effect", () => {
  it("sends the camera as it is when off", () => {
    expect(backgroundEffect("off", "dusk", undefined, url)).toBeUndefined();
  });

  it("blurs with the app's radius", () => {
    expect(backgroundEffect("blur", "dusk", undefined, url)).toEqual({
      mode: "background-blur",
      blurRadius: BLUR_RADIUS,
    });
  });

  it("uses a built-in picture", () => {
    expect(backgroundEffect("image", "aurora", undefined, url)).toEqual({
      mode: "virtual-background",
      imagePath: url("aurora"),
    });
  });

  it("uses the person's own picture", () => {
    const own = "data:image/jpeg;base64,AAAA";
    expect(backgroundEffect("image", "custom", own, url)).toEqual({
      mode: "virtual-background",
      imagePath: own,
    });
  });

  it("keeps the room hidden when the person's picture is gone", () => {
    expect(backgroundEffect("image", "custom", undefined, url)).toEqual({
      mode: "virtual-background",
      imagePath: url(BUILT_IN_BACKGROUNDS[0]),
    });
  });
});

describe("camera background files", () => {
  it("come from the app itself, following the base path", () => {
    expect(
      builtInBackgroundUrl("dusk", "/beta/", "https://zrzur.example/beta/x"),
    ).toBe("https://zrzur.example/beta/camera-backgrounds/dusk.svg");
    const assets = mediapipeAssets("/", "https://app.zrzur.com/server/x");
    expect(assets).toEqual({
      tasksVisionFileSet: "https://app.zrzur.com/assets/mediapipe",
      modelAssetPath:
        "https://app.zrzur.com/assets/mediapipe/selfie_segmenter.tflite",
    });
  });

  it("never point at a public CDN or Google", () => {
    const assets = mediapipeAssets("/", "http://127.0.0.1:5173/");
    expect(JSON.stringify(assets)).not.toMatch(/jsdelivr|googleapis/);
  });
});

describe("the person's own picture", () => {
  function memory() {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
  }

  it("is kept and forgotten in local storage", () => {
    const storage = memory();
    expect(saveCustomBackground("data:image/jpeg;base64,AA", storage)).toBe(
      true,
    );
    expect(loadCustomBackground(storage)).toBe("data:image/jpeg;base64,AA");
    removeCustomBackground(storage);
    expect(loadCustomBackground(storage)).toBeUndefined();
  });

  it("must be a picture", () => {
    const storage = memory();
    expect(saveCustomBackground("javascript:alert(1)", storage)).toBe(false);
    storage.setItem("zrzur:camera-background", "https://evil.example/x.png");
    expect(loadCustomBackground(storage)).toBeUndefined();
  });

  it("says so when the browser refuses it (storage full)", () => {
    const full = {
      setItem() {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    expect(saveCustomBackground("data:image/jpeg;base64,AA", full)).toBe(false);
  });

  it("is made no larger than 720p, keeping its shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 960, height: 720 });
    expect(fitWithin(3840, 1080)).toEqual({ width: 1280, height: 360 });
    expect(fitWithin(640, 480)).toEqual({ width: 640, height: 480 });
    expect(fitWithin(0, 10)).toEqual({ width: 0, height: 0 });
  });
});

describe("own picture", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("puts a surface under see-through parts before saving as JPEG", async () => {
    const calls: string[] = [];
    const context = {
      fillStyle: "",
      fillRect: () => calls.push(`fill ${context.fillStyle}`),
      drawImage: () => calls.push("draw"),
    };
    vi.stubGlobal("createImageBitmap", async () => ({
      width: 400,
      height: 400,
      close: () => undefined,
    }));
    vi.stubGlobal("document", {
      createElement: () => ({
        getContext: () => context,
        toDataURL: (type: string) => `data:${type};base64,AAAA`,
      }),
    });
    const file = new File([new Uint8Array(8)], "badge.png", {
      type: "image/png",
    });
    expect(await prepareCustomBackground(file)).toBe(
      "data:image/jpeg;base64,AAAA",
    );
    expect(calls).toEqual(["fill #191B2A", "draw"]);
  });
});

describe("support check", () => {
  it("is false without WebGL 2 or video frames", () => {
    expect(backgroundEffectSupported({} as typeof globalThis)).toBe(false);
    const noGl = {
      document: { createElement: () => ({ getContext: () => null }) },
      OffscreenCanvas: class {},
      VideoFrame: class {},
      createImageBitmap: () => undefined,
      MediaStreamTrackProcessor: class {},
      MediaStreamTrackGenerator: class {},
    } as unknown as typeof globalThis;
    expect(backgroundEffectSupported(noGl)).toBe(false);
  });

  it("is true with WebGL 2 and insertable streams", () => {
    const ok = {
      document: { createElement: () => ({ getContext: () => ({}) }) },
      OffscreenCanvas: class {},
      VideoFrame: class {},
      createImageBitmap: () => undefined,
      MediaStreamTrackProcessor: class {},
      MediaStreamTrackGenerator: class {},
    } as unknown as typeof globalThis;
    expect(backgroundEffectSupported(ok)).toBe(true);
  });
});

describe("voice store: camera background", () => {
  const store = () => new Voice({} as State);

  it("is off with the first picture by default", () => {
    const data = store().default();
    expect(data.cameraBackground).toBe("off");
    expect(data.cameraBackgroundImage).toBe("dusk");
  });

  it("keeps valid choices and drops unknown ones", () => {
    expect(
      store().clean({
        cameraBackground: "blur",
        cameraBackgroundImage: "studio",
      }),
    ).toMatchObject({
      cameraBackground: "blur",
      cameraBackgroundImage: "studio",
    });
    expect(
      store().clean({
        cameraBackground: "sparkles" as never,
        cameraBackgroundImage: "../x" as never,
      }),
    ).toMatchObject({ cameraBackground: "off", cameraBackgroundImage: "dusk" });
    expect(isBackgroundImage("custom")).toBe(true);
  });
});

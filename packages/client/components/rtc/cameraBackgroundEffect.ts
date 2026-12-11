/**
 * The camera background effect, loaded only when someone uses it: it brings
 * @livekit/track-processors (Apache-2.0) and MediaPipe's selfie segmenter
 * (Apache-2.0), whose WebAssembly and model the app serves itself
 * (cameraBackground.ts, mediapipeAssets).
 *
 * The effect fails closed. The person chose to hide their room, so when the
 * segmenter cannot start, the camera sends a black picture (never the room)
 * and `onFail` is told, so the call can turn the camera off and say why.
 */
import {
  BackgroundProcessor,
  type BackgroundProcessorWrapper,
  supportsBackgroundProcessors,
} from "@livekit/track-processors";
import type { Track, TrackProcessor, VideoProcessorOptions } from "livekit-client";

import {
  type BackgroundEffect,
  CAMERA_EFFECT_NAME,
  backgroundEffectSupported,
  mediapipeAssets,
} from "./cameraBackground";

/** Does the library agree that this browser can run the effect? */
export function effectSupported(): boolean {
  try {
    return backgroundEffectSupported() && supportsBackgroundProcessors();
  } catch {
    return false;
  }
}

const EFFECT_NAME = CAMERA_EFFECT_NAME;

/**
 * A camera processor that hides the background and never lets the room
 * through: not on the first frame (the library sends that one untouched to
 * show something quickly), and not when the segmenter fails to start.
 */
export class CameraBackgroundEffect
  implements TrackProcessor<Track.Kind.Video, VideoProcessorOptions>
{
  name = EFFECT_NAME;
  processedTrack?: MediaStreamTrack;

  /** True once the effect could not start; the camera then sends black */
  failed = false;

  #inner: BackgroundProcessorWrapper;
  #blank?: { track: MediaStreamTrack; stop: () => void };
  #onFail?: (error: unknown) => void;

  constructor(
    effect: BackgroundEffect,
    onFail?: (error: unknown) => void,
    page = location.href,
  ) {
    this.#onFail = onFail;
    this.#inner = BackgroundProcessor(
      {
        ...effect,
        assetPaths: mediapipeAssets(import.meta.env.BASE_URL, page),
        // soft edges around hair and shoulders, steadier between frames
        maskBlending: "alpha",
        temporalSmoothing: true,
      },
      EFFECT_NAME,
    );
  }

  async init(options: VideoProcessorOptions) {
    // the library shows the first frame as it is while the segmenter warms
    // up; here the first frame waits for the mask like every other one
    this.#inner.transformer.isFirstFrame = false;
    try {
      await this.#inner.init(options);
      this.processedTrack = this.#inner.processedTrack;
      this.failed = false;
    } catch (error) {
      this.#fail(error);
    }
  }

  async restart(options: VideoProcessorOptions) {
    this.#inner.transformer.isFirstFrame = false;
    try {
      await this.#inner.restart(options);
      this.processedTrack = this.#inner.processedTrack;
    } catch (error) {
      this.#fail(error);
    }
  }

  async destroy() {
    this.#blank?.stop();
    this.#blank = undefined;
    try {
      await this.#inner.destroy();
    } catch (error) {
      console.warn("[camera background] not released", error);
    }
  }

  /** Change blur or picture on the running camera, without a gap */
  async switchTo(effect: BackgroundEffect) {
    await this.#inner.switchTo(effect);
  }

  #fail(error: unknown) {
    console.warn("[camera background] could not start", error);
    this.failed = true;
    this.#blank ??= blankTrack();
    this.processedTrack = this.#blank.track;
    this.#onFail?.(error);
  }
}

/** One black frame a second: what is sent while the effect is broken */
function blankTrack() {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 9;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const stream = canvas.captureStream(1);
  const [track] = stream.getVideoTracks();
  return { track, stop: () => track.stop() };
}

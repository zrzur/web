
import { CONFIGURATION } from "@revolt/common";

import { rnnoiseFolder } from "./rnnoiseUrl";

/**
 * The noise filters a call (and the microphone test) can run on the device:
 *
 * - `rnnoise`: RNNoise, small and light (keyboard, fans, hum);
 * - `deepfilter`: DeepFilterNet 3, a larger model for full-band 48 kHz
 *   speech that also takes out music, claps and street noise, at about four
 *   times RNNoise's processor time. Its files (about 10 MB) are fetched the
 *   first time it is chosen, never before.
 *
 * Neither isolates one voice from other people talking: that needs a
 * speaker model too heavy for a live call on a laptop.
 */
/**
 * The RNNoise package declares `class extends AudioWorkletNode` when it loads,
 * so a static import throws wherever that API is missing (plain-http pages
 * other than localhost, some WebKit builds) and breaks every screen that
 * imports this file, settings included. Load it only once we know it can run.
 */
const loadRNNoise = () =>
  import("livekit-rnnoise-processor").then((module) => module.RNNoiseNode);

export type NoiseFilterKind = "rnnoise" | "deepfilter";

/** A running filter: its node in the graph and how hard it works */
export type NoiseFilter = {
  node: AudioNode;
  setStrong(strong: boolean): void;
  /** take it out and free what it holds (DeepFilterNet's worker) */
  dispose(): void;
};

/**
 * Strong noise suppression with RNNoise: frames it rates below this as
 * speech are quietened. 0.6 keeps soft speech and cuts typing, clicks and
 * breath.
 */
export const STRONG_VAD_THRESHOLD = 0.6;

/**
 * Strong with DeepFilterNet: its post filter, which turns down what is left
 * between words (upstream's suggested range is 0 to 0.05)
 */
export const STRONG_POST_FILTER = 0.02;

const DEEPFILTER_WORKLET = "deepfilter-processor";

/** One channel in, one out: the microphone is mono */
const DEEPFILTER_NODE: AudioWorkletNodeOptions = {
  numberOfInputs: 1,
  numberOfOutputs: 1,
  outputChannelCount: [1],
  channelCount: 1,
  channelCountMode: "explicit",
};

/** The folder with the DeepFilterNet files (served by the app itself) */
export function deepFilterFolder(base: string, page: string): string {
  const path = `${base.endsWith("/") ? base : `${base}/`}assets/deepfilter/`;
  return new URL(path, page).href;
}

const pageUrl = () => globalThis.location?.href ?? "http://localhost/";

let deepFilterFiles:
  | Promise<{ module: WebAssembly.Module; model: ArrayBuffer }>
  | undefined;

/** The compiled model engine and the model, fetched once per page */
function loadDeepFilterFiles() {
  deepFilterFiles ??= (async () => {
    const folder = deepFilterFolder(import.meta.env.BASE_URL, pageUrl());
    const [module, model] = await Promise.all([
      fetch(`${folder}df_bg.wasm`).then(async (response) => {
        if (!response.ok) throw new Error(`df_bg.wasm: ${response.status}`);
        return WebAssembly.compile(await response.arrayBuffer());
      }),
      fetch(`${folder}DeepFilterNet3_onnx.bin`).then((response) => {
        if (!response.ok) throw new Error(`model: ${response.status}`);
        return response.arrayBuffer();
      }),
    ]);
    return { module, model };
  })();
  // a failed download is tried again next time
  deepFilterFiles.catch(() => (deepFilterFiles = undefined));
  return deepFilterFiles;
}

/** Contexts that already have a filter's worklet, by filter */
const loaded = new WeakMap<
  BaseAudioContext,
  Map<NoiseFilterKind, Promise<boolean>>
>();

/**
 * Make a filter ready in an audio context (its worklet and files). False
 * when it cannot run there: no audio worklets, not 48 kHz, a file missing.
 * The microphone then goes out unfiltered rather than not at all.
 */
export function prepareNoiseFilter(
  context: BaseAudioContext,
  kind: NoiseFilterKind,
): Promise<boolean> {
  let byKind = loaded.get(context);
  if (!byKind) loaded.set(context, (byKind = new Map()));
  let ready = byKind.get(kind);
  if (!ready) {
    ready = (async () => {
      if (!context.audioWorklet || typeof AudioWorkletNode === "undefined")
        return false;
      // both models are trained on 48 kHz audio
      if (context.sampleRate !== 48000) return false;
      try {
        if (kind === "rnnoise") {
          // its typings ask for a live context; an offline one works too
          const RNNoiseNode = await loadRNNoise();
          await RNNoiseNode.loadModule(
            context as AudioContext,
            rnnoiseFolder(
              CONFIGURATION.RNNOISE_WORKLET_CDN_URL,
              import.meta.env.BASE_URL,
              pageUrl(),
            ),
          );
        } else {
          await Promise.all([
            loadDeepFilterFiles(),
            context.audioWorklet.addModule(
              `${deepFilterFolder(import.meta.env.BASE_URL, pageUrl())}DeepFilterWorklet.js`,
            ),
          ]);
        }
        return true;
      } catch (error) {
        console.warn(`[rtc] noise filter ${kind} unavailable`, error);
        byKind.delete(kind);
        return false;
      }
    })();
    byKind.set(kind, ready);
  }
  return ready;
}

/**
 * A filter node for a context `prepareNoiseFilter` made ready. Undefined
 * when it cannot be made (the context closed, the model failed to start).
 */
export async function createNoiseFilter(
  context: BaseAudioContext,
  kind: NoiseFilterKind,
  strong: boolean,
): Promise<NoiseFilter | undefined> {
  if (context.state === "closed") return undefined;
  try {
    if (kind === "rnnoise") {
      const RNNoiseNode = await loadRNNoise();
      const node = new RNNoiseNode(context as AudioContext);
      const setStrong = (on: boolean) =>
        node.port?.postMessage({
          message: "SET_VAD_GATE",
          threshold: on ? STRONG_VAD_THRESHOLD : 0,
        });
      setStrong(strong);
      return { node, setStrong, dispose: () => node.disconnect() };
    }

    const { module, model } = await loadDeepFilterFiles();
    const postFilterBeta = strong ? STRONG_POST_FILTER : 0;
    const folder = deepFilterFolder(import.meta.env.BASE_URL, pageUrl());

    // the microphone test renders faster than real time: the model runs in
    // the worklet itself there
    if (
      typeof OfflineAudioContext !== "undefined" &&
      context instanceof OfflineAudioContext
    ) {
      const node = new AudioWorkletNode(context, DEEPFILTER_WORKLET, {
        ...DEEPFILTER_NODE,
        processorOptions: { module, model, attenLimDb: 100, postFilterBeta },
      });
      return {
        node,
        setStrong: (on) =>
          node.port.postMessage({
            postFilterBeta: on ? STRONG_POST_FILTER : 0,
          }),
        dispose: () => node.disconnect(),
      };
    }

    // a call: the model runs in a worker, never on the audio thread (one
    // frame there took most of a render slice and the audio dropped out)
    const worker = new Worker(`${folder}DeepFilterWorker.js`, {
      type: "module",
      name: "DeepFilterNet",
    });
    const channel = new MessageChannel();
    const frame = await new Promise<number | undefined>((resolve) => {
      const timer = setTimeout(() => resolve(undefined), 10_000);
      worker.onmessage = (event) => {
        if (!event.data?.ready && !event.data?.error) return;
        clearTimeout(timer);
        if (event.data.error)
          console.warn("[rtc] DeepFilterNet did not start", event.data.error);
        resolve(event.data.ready ? event.data.frame : undefined);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        console.warn("[rtc] DeepFilterNet worker failed", event.message);
        resolve(undefined);
      };
      worker.postMessage(
        { module, model, attenLimDb: 100, postFilterBeta, port: channel.port2 },
        [channel.port2],
      );
    });
    // the call may have ended while the model started (the state changes
    // across the await, which the type narrowing above does not know)
    if (!frame || (context.state as AudioContextState) === "closed") {
      worker.terminate();
      return undefined;
    }
    const node = new AudioWorkletNode(context, DEEPFILTER_WORKLET, {
      ...DEEPFILTER_NODE,
      processorOptions: { frame },
    });
    node.port.postMessage({ worker: channel.port1 }, [channel.port1]);
    return {
      node,
      setStrong: (on) =>
        worker.postMessage({ postFilterBeta: on ? STRONG_POST_FILTER : 0 }),
      dispose: () => {
        node.disconnect();
        worker.terminate();
      },
    };
  } catch (error) {
    console.warn(`[rtc] noise filter ${kind} could not start`, error);
    return undefined;
  }
}

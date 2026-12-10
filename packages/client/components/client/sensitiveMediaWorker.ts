/// <reference lib="webworker" />
/**
 * Sensitive-media filter: the on-device check (workspace proposal 0026).
 *
 * Runs open_nsfw (Yahoo, BSD-2 weights, as exported by OpenNSFW2, MIT) with
 * onnxruntime-web. The model and the runtime's WebAssembly come from the
 * address the server gives (`features.media_safety.url`, Zrzur's own CDN),
 * the first time a picture needs checking. The picture is read here and
 * never sent anywhere.
 *
 * Message in: `{ id, pictureUrl, modelUrl }`. Message out: `{ id, score }`,
 * the probability (0 to 1) that the picture is sexual; 0 when it can't be
 * checked.
 */
import type { InferenceSession } from "onnxruntime-web";

import { modelInput } from "./sensitiveMediaInput";

let session: Promise<InferenceSession> | undefined;
let sessionFor: string | undefined;

async function load(modelUrl: string) {
  const ort = await import("onnxruntime-web");
  // the runtime's WebAssembly sits next to the model on Zrzur's CDN, so it
  // is not part of the app's own download
  ort.env.wasm.wasmPaths = new URL("./", modelUrl).href;
  ort.env.wasm.numThreads = 1;
  return ort.InferenceSession.create(modelUrl, {
    executionProviders: ["wasm"],
  });
}

async function score(pictureUrl: string, modelUrl: string): Promise<number> {
  if (!session || sessionFor !== modelUrl) {
    sessionFor = modelUrl;
    session = load(modelUrl);
  }
  const model = await session;
  const ort = await import("onnxruntime-web");

  const response = await fetch(pictureUrl, { credentials: "omit" });
  if (!response.ok) return 0;
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = new OffscreenCanvas(256, 256);
  const context = canvas.getContext("2d");
  if (!context) return 0;
  context.drawImage(bitmap, 0, 0, 256, 256);
  bitmap.close();
  const pixels = context.getImageData(16, 16, 224, 224).data;

  const input = new ort.Tensor("float32", modelInput(pixels), [1, 224, 224, 3]);
  const output = await model.run({ [model.inputNames[0]]: input });
  const probabilities = output[model.outputNames[0]].data as Float32Array;
  // [safe, sexual]
  return probabilities.length > 1 ? probabilities[1] : 0;
}

self.onmessage = async (
  event: MessageEvent<{ id: number; pictureUrl: string; modelUrl: string }>,
) => {
  const { id, pictureUrl, modelUrl } = event.data;
  let result = 0;
  try {
    result = await score(pictureUrl, modelUrl);
  } catch (error) {
    console.warn("[sensitive-media] picture not checked", error);
  }
  self.postMessage({ id, score: result });
};

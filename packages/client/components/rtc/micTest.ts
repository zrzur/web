import type { AudioCaptureOptions } from "livekit-client";

import {
  type NoiseFilterKind,
  createNoiseFilter,
  prepareNoiseFilter,
} from "./noiseFilter";

/**
 * The microphone test in Settings › Voice: a few seconds are recorded with
 * the call's own capture settings and no filter, then the same take is run
 * through each on-device filter exactly as a call wires it (highpass,
 * filter, compressor), so the person hears and sees what others would get.
 */

export const MIC_TEST_SECONDS = 5;
const RATE = 48000;

/** What the call captures with: the filter, not the browser, removes noise */
export type MicTestCapture = {
  deviceId?: string;
  echoCancellation: boolean;
  autoGainControl: boolean;
  /** the input volume of Settings › Voice (1 = as is) */
  inputVolume: number;
};

/**
 * Record `seconds` of the microphone at 48 kHz, mono. `onLevel` hears the
 * level (dBFS) about ten times a second; `signal` stops early.
 */
export async function recordMic(
  capture: MicTestCapture,
  seconds = MIC_TEST_SECONDS,
  onLevel?: (db: number) => void,
  signal?: AbortSignal,
): Promise<Float32Array> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: capture.deviceId ? { exact: capture.deviceId } : undefined,
      echoCancellation: capture.echoCancellation,
      autoGainControl: capture.autoGainControl,
      noiseSuppression: false,
      channelCount: 1,
      sampleRate: RATE,
    },
  });
  const context = new AudioContext({ sampleRate: RATE });
  try {
    await context.resume();
    const source = context.createMediaStreamSource(stream);
    const volume = context.createGain();
    volume.gain.value = capture.inputVolume;
    // a script processor: the one recorder every browser runs without
    // loading another file (the page policy allows no blob: worklets)
    const recorder = context.createScriptProcessor(4096, 1, 1);
    const mute = context.createGain();
    mute.gain.value = 0;
    source.connect(volume);
    volume.connect(recorder);
    recorder.connect(mute);
    mute.connect(context.destination);

    const want = Math.round(seconds * RATE);
    const take = new Float32Array(want);
    let filled = 0;
    let sinceLevel = 0;
    await new Promise<void>((resolve, reject) => {
      const stop = () => {
        recorder.onaudioprocess = null;
        resolve();
      };
      signal?.addEventListener("abort", () => {
        recorder.onaudioprocess = null;
        reject(new DOMException("stopped", "AbortError"));
      });
      recorder.onaudioprocess = (event) => {
        const block = event.inputBuffer.getChannelData(0);
        const n = Math.min(block.length, want - filled);
        take.set(block.subarray(0, n), filled);
        filled += n;
        sinceLevel += n;
        if (onLevel && sinceLevel >= RATE / 10) {
          sinceLevel = 0;
          onLevel(levelDb(block));
        }
        if (filled >= want) stop();
      };
    });
    recorder.disconnect();
    volume.disconnect();
    source.disconnect();
    return take;
  } finally {
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  }
}

/** RMS level of samples in dBFS (silence: -100) */
export function levelDb(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / Math.max(samples.length, 1));
  return Math.max(-100, 20 * Math.log10(Math.max(rms, 1e-5)));
}

/**
 * The background noise and the voice of a take, from 20 ms frames: noise is
 * the quietest tenth, voice the loudest tenth (dBFS)
 */
export function takeLevels(samples: Float32Array): {
  noise: number;
  voice: number;
} {
  const frame = RATE / 50;
  const levels: number[] = [];
  for (let at = 0; at + frame <= samples.length; at += frame)
    levels.push(levelDb(samples.subarray(at, at + frame)));
  if (!levels.length) return { noise: -100, voice: -100 };
  levels.sort((a, b) => a - b);
  const pick = (q: number) =>
    levels[Math.min(levels.length - 1, Math.floor(q * levels.length))];
  return { noise: pick(0.1), voice: pick(0.9) };
}

/**
 * The take as a call with `kind` would send it. Undefined when that filter
 * cannot run in this browser.
 */
export async function filterTake(
  take: Float32Array,
  kind: NoiseFilterKind,
  strong: boolean,
): Promise<Float32Array | undefined> {
  // the filters answer a little late (DeepFilterNet about 20 ms): a tail of
  // silence lets the end of the take through, and is cut off again
  const tail = Math.round(RATE * 0.1);
  const context = new OfflineAudioContext(1, take.length + tail, RATE);
  if (!(await prepareNoiseFilter(context, kind))) return undefined;
  const filter = await createNoiseFilter(context, kind, strong);
  if (!filter) return undefined;

  const buffer = context.createBuffer(1, take.length, RATE);
  // a copy on its own ArrayBuffer: copyToChannel takes no shared memory
  buffer.copyToChannel(new Float32Array(take), 0);
  const source = context.createBufferSource();
  source.buffer = buffer;

  // the call's own chain (VoiceProcessor.wire)
  const highpass = context.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 50;
  highpass.Q.value = Math.SQRT1_2;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -3;
  compressor.knee.value = 0;
  compressor.ratio.value = 20;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.05;

  source.connect(highpass);
  highpass.connect(filter.node);
  filter.node.connect(compressor);
  compressor.connect(context.destination);
  source.start();

  const rendered = (await context.startRendering()).getChannelData(0);
  const delay = filterDelay(take, rendered);
  return rendered.slice(delay, delay + take.length);
}

/**
 * How many samples the filtered take lags the original: the lag (up to
 * 50 ms) where their envelopes match best
 */
export function filterDelay(original: Float32Array, filtered: Float32Array) {
  const step = 48;
  const env = (a: Float32Array) => {
    const out = new Float32Array(Math.floor(a.length / step));
    for (let i = 0; i < out.length; i++) {
      let s = 0;
      for (let k = 0; k < step; k++) s += Math.abs(a[i * step + k]);
      out[i] = s;
    }
    return out;
  };
  const a = env(original);
  const b = env(filtered);
  let best = 0;
  let bestScore = -Infinity;
  for (let lag = 0; lag <= 50; lag++) {
    let score = 0;
    for (let i = 0; i + lag < b.length && i < a.length; i++)
      score += a[i] * b[i + lag];
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  return best * step;
}

/** Play a take through the speakers; the returned function stops it */
export function playTake(
  samples: Float32Array,
  onEnd?: () => void,
  outputDevice?: string,
): () => void {
  const context = new AudioContext({ sampleRate: RATE });
  const sink = context as AudioContext & {
    setSinkId?: (id: string) => Promise<void>;
  };
  if (outputDevice && sink.setSinkId)
    sink.setSinkId(outputDevice).catch(() => undefined);
  const buffer = context.createBuffer(1, samples.length, RATE);
  buffer.copyToChannel(new Float32Array(samples), 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      source.stop();
    } catch {
      // already ended
    }
    void context.close();
    onEnd?.();
  };
  source.onended = stop;
  source.start();
  return stop;
}

/** What the live check plays: the call's capture and its on-device filter */
export type LiveListenOptions = {
  /** getUserMedia audio constraints, as a call captures (audioCaptureFor) */
  constraints: MediaTrackConstraints;
  /** the on-device filter a call would use, or none */
  filter: NoiseFilterKind | "none";
  strong: boolean;
  /** the input volume of Settings › Voice (1 = as is) */
  inputVolume: number;
  outputDevice?: string;
  /** the level (dBFS) about ten times a second */
  onLevel?: (db: number) => void;
};

/**
 * Hear yourself live: the microphone, captured and filtered as a call does
 * it, straight to the speakers. Nothing is recorded or sent. The returned
 * function stops it and lets go of the microphone.
 */
export async function listenLive(
  options: LiveListenOptions,
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: options.constraints,
  });
  const context = new AudioContext({ sampleRate: RATE });
  const sink = context as AudioContext & {
    setSinkId?: (id: string) => Promise<void>;
  };
  let filter: Awaited<ReturnType<typeof createNoiseFilter>> | undefined;
  let ticker: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(ticker);
    for (const track of stream.getTracks()) track.stop();
    filter?.dispose();
    void context.close();
  };

  try {
    if (options.outputDevice && sink.setSinkId)
      await sink.setSinkId(options.outputDevice).catch(() => undefined);
    await context.resume();

    const source = context.createMediaStreamSource(stream);
    const volume = context.createGain();
    volume.gain.value = options.inputVolume;
    const meter = context.createAnalyser();
    meter.fftSize = 2048;
    source.connect(volume);

    let last: AudioNode = volume;
    if (
      options.filter !== "none" &&
      (await prepareNoiseFilter(context, options.filter))
    )
      filter = await createNoiseFilter(context, options.filter, options.strong);
    if (filter) {
      // the call's own chain (VoiceProcessor.wire)
      const highpass = context.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 50;
      highpass.Q.value = Math.SQRT1_2;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -3;
      compressor.knee.value = 0;
      compressor.ratio.value = 20;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.05;
      volume.connect(highpass);
      highpass.connect(filter.node);
      filter.node.connect(compressor);
      last = compressor;
    }
    last.connect(meter);
    meter.connect(context.destination);

    if (options.onLevel) {
      const samples = new Float32Array(meter.fftSize);
      ticker = setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        options.onLevel?.(levelDb(samples));
      }, 100);
    }
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}

/** The audio constraints of a call's capture, for getUserMedia */
export function captureConstraints(
  capture: AudioCaptureOptions,
): MediaTrackConstraints {
  const { deviceId, ...rest } = capture;
  return {
    ...(rest as MediaTrackConstraints),
    deviceId:
      typeof deviceId === "string" && deviceId && deviceId !== "default"
        ? { exact: deviceId }
        : undefined,
    sampleRate: RATE,
  };
}

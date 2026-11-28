import { AudioProcessorOptions, Track, TrackProcessor } from "livekit-client";
import { createEffect, createRoot, on } from "solid-js";

import { Voice } from "@revolt/state/stores/Voice";

import { setCallInputLevel } from "./inputLevel";
import {
  type NoiseFilter,
  type NoiseFilterKind,
  createNoiseFilter,
  prepareNoiseFilter,
} from "./noiseFilter";
import {
  type GateConfig,
  GATE_HOLD_MS,
  VOICE_GATE_WORKLET,
  voiceGateWorkletUrl,
} from "./voiceGate";

/** Audio contexts that already have the gate worklet */
const gateLoaded = new WeakMap<BaseAudioContext, Promise<boolean>>();

/**
 * Load the input gate into an audio context. False when the browser has no
 * audio worklets or refuses the module: the call then runs without a gate.
 */
function loadGate(context: BaseAudioContext): Promise<boolean> {
  let loading = gateLoaded.get(context);
  if (!loading) {
    loading = (async () => {
      if (!context.audioWorklet || typeof AudioWorkletNode === "undefined")
        return false;
      try {
        await context.audioWorklet.addModule(voiceGateWorkletUrl());
        return true;
      } catch (error) {
        console.warn("[rtc] input sensitivity unavailable", error);
        return false;
      }
    })();
    gateLoaded.set(context, loading);
  }
  return loading;
}

export { STRONG_VAD_THRESHOLD } from "./noiseFilter";

export class VoiceProcessor implements TrackProcessor<
  Track.Kind.Audio,
  AudioProcessorOptions
> {
  readonly name = "stoat-voice-processor";
  processedTrack?: MediaStreamTrack;

  private audioContext?: AudioContext;
  private settings: Voice;

  private noiseFilter?: NoiseFilter;
  /** the filter last asked for, so a slow load never wires an old one */
  private wiring = 0;
  private sourceNode?: MediaStreamAudioSourceNode;
  private highpassNode?: BiquadFilterNode;
  private compressorNode?: DynamicsCompressorNode;
  private gainNode?: GainNode;
  private gateNode?: AudioWorkletNode;
  private gateReady = false;
  private destinationNode?: MediaStreamAudioDestinationNode;

  private disposeSolidjsContext: () => void = () => {};

  constructor(voiceSettings: Voice) {
    this.settings = voiceSettings;

    // Create a solid root to track changes to the settings
    createRoot((dispose) => {
      // On input volume setting change, set the gain
      createEffect(() => {
        this.setGain(this.getSettings().inputVolume);
      });

      // On noise suppression setting change, toggle noise suppression
      createEffect(
        on(
          () => this.filterKind(),
          (newNoiseSuppresion, oldNoiseSuppression) => {
            // Only rebuild when the filter changes or turns on or off
            if (
              oldNoiseSuppression !== undefined &&
              oldNoiseSuppression !== newNoiseSuppresion
            ) {
              this.rebuild();
            }
          },
        ),
      );

      // Strong noise suppression: the filter also quietens what it judges
      // is not speech (see vendor/rnnoise/SOURCES.md)
      createEffect(() => this.applyStrength());

      // Input sensitivity: the gate follows the settings during a call
      createEffect(() => {
        const config = this.gateConfig();
        this.gateNode?.port.postMessage(config);
      });

      // This is needed to destroy the solid context on unload
      this.disposeSolidjsContext = dispose;
    });
  }

  private getSettings(): Voice {
    return this.settings;
  }

  /**
   * The on-device filter: RNNoise for Enhanced, DeepFilterNet for AI;
   * none for high quality audio (music)
   */
  private filterKind(): NoiseFilterKind | "none" {
    const settings = this.getSettings();
    if (settings.highQualityAudio) return "none";
    if (settings.noiseSupression === "enhanced") return "rnnoise";
    if (settings.noiseSupression === "deepfilter") return "deepfilter";
    return "none";
  }

  /** What the gate should do with the current settings */
  private gateConfig(): GateConfig {
    const settings = this.getSettings();
    return {
      // push to talk: the key decides, the gate stays out of the way
      // music: quiet passages must not be cut
      enabled: settings.inputMode !== "ptt" && !settings.highQualityAudio,
      auto: settings.inputSensitivityAuto,
      thresholdDb: settings.inputThreshold,
      holdMs: GATE_HOLD_MS,
    };
  }

  /** Standard or Strong: how hard the filter works */
  private applyStrength() {
    this.noiseFilter?.setStrong(this.getSettings().noiseStrength === "strong");
  }

  private setGain(newGain: number) {
    if (this.gainNode) {
      this.gainNode.gain.value = newGain;
    }
  }

  private rebuild(): Promise<void> {
    // the call may have ended: nothing is wired any more
    if (!this.audioContext || !this.sourceNode || !this.gainNode)
      return Promise.resolve();
    return this.updateNoiseSuppression(this.audioContext);
  }

  async init(opts: AudioProcessorOptions): Promise<void> {
    const kind = this.filterKind();
    const [gateReady] = await Promise.all([
      opts.audioContext ? loadGate(opts.audioContext) : false,
      opts.audioContext && kind !== "none"
        ? prepareNoiseFilter(opts.audioContext, kind)
        : false,
    ]);
    this.gateReady = gateReady;
    return this.build(opts);
  }

  async restart(opts: AudioProcessorOptions): Promise<void> {
    return this.build(opts);
  }

  async destroy(): Promise<void> {
    // Destroy the solid context on processor destruction
    this.disposeSolidjsContext();
    this.audioContext = undefined;
    return this.teardown();
  }

  /**
   * Wire the microphone to the volume: straight, or through the filter
   * (highpass, filter, compressor). Until a filter that is still loading is
   * ready the microphone goes straight, so the call never waits for it.
   */
  private async updateNoiseSuppression(context: AudioContext) {
    const attempt = ++this.wiring;
    const kind = this.filterKind();
    const strong = this.getSettings().noiseStrength === "strong";
    let filter: NoiseFilter | undefined;
    if (kind !== "none" && context.state !== "closed") {
      // straight through while the filter's files load
      if (!this.noiseFilter) this.wire(undefined);
      if (await prepareNoiseFilter(context, kind))
        filter = await createNoiseFilter(context, kind, strong);
      // the call ended or another setting won while this one loaded
      if (attempt !== this.wiring || !this.sourceNode) {
        filter?.dispose();
        return;
      }
    }
    this.wire(filter, context);
  }

  /** Connect source → (highpass → filter → compressor) → volume */
  private wire(filter: NoiseFilter | undefined, context?: AudioContext) {
    // always unhook the microphone first: coming from "browser" or
    // "disabled" it is wired straight to the volume, and leaving that link
    // sent the raw microphone next to the filtered one
    this.sourceNode?.disconnect();
    this.compressorNode?.disconnect();
    if (this.noiseFilter && this.noiseFilter !== filter)
      this.noiseFilter.dispose();
    this.highpassNode?.disconnect();

    if (filter && context) {
      this.highpassNode = context.createBiquadFilter();
      this.highpassNode.type = "highpass";
      this.highpassNode.frequency.value = 50;
      this.highpassNode.Q.value = Math.SQRT1_2;

      this.noiseFilter = filter;
      this.highpassNode.connect(filter.node);

      this.compressorNode = context.createDynamicsCompressor();
      this.compressorNode.threshold.value = -3;
      this.compressorNode.knee.value = 0;
      this.compressorNode.ratio.value = 20;
      this.compressorNode.attack.value = 0.003;
      this.compressorNode.release.value = 0.05;
      filter.node.connect(this.compressorNode);

      this.compressorNode.connect(this.gainNode!);
      this.sourceNode!.connect(this.highpassNode);
    } else {
      this.compressorNode = undefined;
      this.noiseFilter = undefined;
      this.highpassNode = undefined;
      this.sourceNode?.connect(this.gainNode!);
    }
  }

  private async build(opts: AudioProcessorOptions): Promise<void> {
    await this.teardown();
    // If context was passed, store it for restarts
    // If no context was passed, this was a restart so use the old context
    let context = opts.audioContext;
    if (!context) {
      context = this.audioContext!;
    } else {
      this.audioContext = context;
    }
    // the call ended while the filters were loading: nothing to build
    if (!context || context.state === "closed") {
      return;
    }
    this.sourceNode = context.createMediaStreamSource(
      new MediaStream([opts.track]),
    );

    // Create the target gain node for input volume
    this.gainNode = context.createGain();
    this.gainNode.gain.value = this.settings.inputVolume;

    // the filter was loaded by init: this only makes its node
    await this.updateNoiseSuppression(context);
    // the call ended while it was made
    if (!this.gainNode) return;

    // Create the destination node, connect the gain node (through the input
    // gate where the browser can run it) and send it off to livekit
    this.destinationNode = context.createMediaStreamDestination();
    this.gateNode = this.createGate(context);
    if (this.gateNode) {
      this.gainNode.connect(this.gateNode);
      this.gateNode.connect(this.destinationNode);
    } else {
      this.gainNode.connect(this.destinationNode);
    }
    this.processedTrack = this.destinationNode.stream.getAudioTracks()[0];
  }

  private createGate(context: AudioContext): AudioWorkletNode | undefined {
    if (!this.gateReady) return undefined;
    try {
      const gate = new AudioWorkletNode(context, VOICE_GATE_WORKLET, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
      });
      gate.port.onmessage = (event) => setCallInputLevel(event.data);
      // a worklet that throws outputs silence: take it out of the path
      gate.onprocessorerror = () => this.bypassGate(gate);
      gate.port.postMessage(this.gateConfig());
      return gate;
    } catch (error) {
      console.warn("[rtc] input sensitivity unavailable", error);
      return undefined;
    }
  }

  /** Wire the volume straight to the call, without the gate */
  private bypassGate(gate: AudioWorkletNode) {
    if (this.gateNode !== gate) return;
    console.warn("[rtc] input sensitivity stopped; sending ungated");
    gate.port.onmessage = null;
    gate.disconnect();
    this.gateNode = undefined;
    setCallInputLevel(undefined);
    if (this.gainNode && this.destinationNode) {
      this.gainNode.disconnect();
      this.gainNode.connect(this.destinationNode);
    }
  }

  private async teardown() {
    this.sourceNode?.disconnect();
    this.highpassNode?.disconnect();
    this.wiring++;
    this.noiseFilter?.dispose();
    this.compressorNode?.disconnect();
    this.gainNode?.disconnect();
    this.gateNode?.disconnect();
    if (this.gateNode) this.gateNode.port.onmessage = null;
    this.destinationNode?.disconnect();
    setCallInputLevel(undefined);
    this.gateNode = undefined;
    this.sourceNode = undefined;
    this.highpassNode = undefined;
    this.noiseFilter = undefined;
    this.compressorNode = undefined;
    this.gainNode = undefined;
    this.destinationNode = undefined;
  }
}

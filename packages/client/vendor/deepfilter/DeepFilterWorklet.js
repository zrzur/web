// DeepFilterNet 3 noise suppression on the audio thread (see SOURCES.md).
//
// The page compiles the WebAssembly and fetches the model once, and hands
// both over when it makes the node (a compiled module cannot be posted to
// a worklet later). The model works on 10 ms frames (480 samples at
// 48 kHz); the worklet is called with 128 samples at a time, so input is
// gathered into frames and output played back one frame behind.
//
// Two ways to run:
//
// - live (a call): the model runs in DeepFilterWorker.js. Frames go out
//   over the MessagePort the page sends as { worker: port } and come back
//   about a millisecond later; output starts once PREBUFFER frames are
//   queued, so a late frame never leaves a gap. The audio thread never
//   waits on the model (done here, it dropped out 8 times in 8 s).
// - offline (the microphone test renders faster than real time): the model
//   runs here, given as processorOptions { module, model }.
//
// Messages: { attenLimDb } (how far noise may be turned down, dB; 100 =
// no limit), { postFilterBeta } (0 = off; 0.02 = stronger), { bypass }.
import "./shim.js";
import {
  df_create,
  df_get_frame_length,
  df_process_frame_into,
  df_set_atten_lim,
  df_set_post_filter_beta,
  initSync,
} from "./df.js";

/** frames queued before a live output starts: covers a late worker */
const PREBUFFER = 2;

class DeepFilterProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = options.processorOptions ?? {};
    this.ok = false;
    this.bypass = false;
    this.live = !o.module;
    this.hop = o.frame ?? 480;
    this.frameIn = new Float32Array(this.hop);
    this.filled = 0;
    // filtered audio waiting to be played
    this.queue = new Float32Array(this.hop * 16);
    this.read = 0;
    this.write = 0;
    this.queued = 0;
    this.started = false;
    if (this.live) {
      this.ok = true;
    } else {
      try {
        initSync({ module: o.module });
        this.state = df_create(new Uint8Array(o.model), o.attenLimDb ?? 100);
        df_set_post_filter_beta(this.state, o.postFilterBeta ?? 0);
        this.hop = df_get_frame_length(this.state);
        this.frameIn = new Float32Array(this.hop);
        this.frameOut = new Float32Array(this.hop);
        this.queue = new Float32Array(this.hop * 16);
        // one frame of silence first, so a whole frame is always ready
        this.write = this.hop;
        this.queued = this.hop;
        this.started = true;
        this.ok = true;
        this.port.postMessage({ ready: true, frame: this.hop });
      } catch (error) {
        this.port.postMessage({ error: String(error?.message ?? error) });
      }
    }
    this.port.onmessage = (event) => {
      const m = event.data ?? {};
      if (m.worker) {
        this.worker = m.worker;
        this.worker.onmessage = (frame) => this.enqueue(frame.data);
        return;
      }
      if (typeof m.bypass === "boolean") this.bypass = m.bypass;
      if (this.live || !this.ok) return;
      if (typeof m.attenLimDb === "number") df_set_atten_lim(this.state, m.attenLimDb);
      if (typeof m.postFilterBeta === "number") df_set_post_filter_beta(this.state, m.postFilterBeta);
    };
  }

  enqueue(frame) {
    const size = this.queue.length;
    // a worker far behind: drop what cannot fit rather than overwrite
    if (this.queued + frame.length > size) return;
    for (let k = 0; k < frame.length; k++) {
      this.queue[this.write] = frame[k];
      this.write = (this.write + 1) % size;
    }
    this.queued += frame.length;
    if (!this.started && this.queued >= this.hop * PREBUFFER) this.started = true;
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!output) return true;
    if (!input) {
      output.fill(0);
      return true;
    }
    if (!this.ok || this.bypass || (this.live && !this.worker)) {
      output.set(input);
      return true;
    }
    for (let i = 0; i < input.length; i++) {
      this.frameIn[this.filled++] = input[i];
      if (this.filled === this.hop) {
        this.filled = 0;
        if (this.live) {
          const frame = this.frameIn.slice();
          this.worker.postMessage(frame, [frame.buffer]);
        } else {
          df_process_frame_into(this.state, this.frameIn, this.frameOut);
          this.enqueue(this.frameOut);
        }
      }
    }
    const size = this.queue.length;
    if (!this.started || this.queued < output.length) {
      // nothing filtered yet, or the worker fell behind: silence, and wait
      // for the cushion again (never the unfiltered microphone)
      output.fill(0);
      if (this.started && this.live) this.started = false;
      return true;
    }
    for (let i = 0; i < output.length; i++) {
      output[i] = this.queue[this.read];
      this.read = (this.read + 1) % size;
    }
    this.queued -= output.length;
    return true;
  }
}

registerProcessor("deepfilter-processor", DeepFilterProcessor);

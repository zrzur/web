// DeepFilterNet 3 off the audio thread (see SOURCES.md and noiseFilter.ts).
//
// A frame of 480 samples takes about 1 ms here; done on the audio thread it
// landed in one 2.67 ms render slice with everything else of the call and
// the audio dropped out (8 times in 8 s). The worklet only hands frames
// over a MessagePort and plays what comes back, a little later.
//
// First message: { module, model, attenLimDb, postFilterBeta, port }.
// On `port`: Float32Array frames in, filtered frames out (same buffer).
// Later messages: { attenLimDb } / { postFilterBeta } / { stop: true }.
import {
  df_create,
  df_get_frame_length,
  df_process_frame_into,
  df_set_atten_lim,
  df_set_post_filter_beta,
  initSync,
} from "./df.js";

let state;
let out;

self.onmessage = (event) => {
  const m = event.data ?? {};
  if (m.module) {
    try {
      initSync({ module: m.module });
      state = df_create(new Uint8Array(m.model), m.attenLimDb ?? 100);
      df_set_post_filter_beta(state, m.postFilterBeta ?? 0);
      const hop = df_get_frame_length(state);
      out = new Float32Array(hop);
      m.port.onmessage = (frame) => {
        const input = frame.data;
        df_process_frame_into(state, input, out);
        input.set(out);
        m.port.postMessage(input, [input.buffer]);
      };
      self.postMessage({ ready: true, frame: hop });
    } catch (error) {
      self.postMessage({ error: String(error?.message ?? error) });
    }
    return;
  }
  if (!state) return;
  if (typeof m.attenLimDb === "number") df_set_atten_lim(state, m.attenLimDb);
  if (typeof m.postFilterBeta === "number") df_set_post_filter_beta(state, m.postFilterBeta);
  if (m.stop) self.close();
};

# DeepFilterNet 3 (AI noise suppression in calls)

Served by the app itself at `/assets/deepfilter/` (copied there by
`scripts/copyAssets.mjs`), and fetched only when someone picks
**AI (DeepFilterNet 3)** in Settings › Voice or runs the microphone test.
No file comes from another host.

Built on 2026-11-28 from upstream DeepFilterNet by Hendrik Schröter
(https://github.com/Rikorose/DeepFilterNet), commit
`7b14b895fe7fc42cab72b4a4c1e49c982bd6404b`, with `libdf.patch` applied.

| File | What | SHA-256 |
|---|---|---|
| `df_bg.wasm` | libDF compiled to WebAssembly (SIMD) | `13702e5309b8f94af2e9dd280c790496c7cdbbcbbd35c2e9b13f90fd6c4d238f` |
| `df.js` | its wasm-bindgen glue | `753358fc0eb7b4c90a1de31fc21855064ea4a4e3979e581c3655b85bda4bace4` |
| `DeepFilterNet3_onnx.bin` | upstream `models/DeepFilterNet3_onnx.tar.gz`, same bytes, renamed (a `.gz` name made web servers send it with `Content-Encoding: gzip`, so the browser unpacked it and the model failed to load) | `c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616` |
| `LICENSE-MIT`, `LICENSE-APACHE` | upstream's licences | `24e6bb09c928af8d8e56268082f87413247ce36b39dd5d33add2f9893968065e`, `1eaee808c5fb6b4e895ba30425285a5cdc5dd25bba2cd230f264c2200c331aec` |
| `libdf.patch` | our changes to upstream (below) | `1319c3654d3793619beecdde78825fd1cac67fdf4f5e151c446cac2969f386d7` |

Ours (no upstream file): `DeepFilterWorklet.js` (audio thread),
`DeepFilterWorker.js` (the model, off the audio thread), `shim.js`
(TextDecoder/TextEncoder, which the audio thread lacks).

Licence: MIT or Apache-2.0, at your option, for code and model weights.

## Changes (`libdf.patch`)

- `wasm.rs`: the thresholds of upstream's own `deep-filter` program
  (−15 / 35 / 35 dB); the library defaults (−10 / 30 / 20) turn speech
  down. A `df_process_frame_into` that writes into a given buffer (no
  allocation per frame). Rust panics print their message.
- `Cargo.toml`: the model is not built into the WebAssembly (it is fetched
  as its own file and cached).
- `Cargo.lock`: wasm-bindgen 0.2.130 (its glue takes `initSync({ module })`).

`tract` stays at upstream's 0.21: 0.23 ran twice as fast but made a 15.4 MB
file, over the 10 MB the publication guard accepts; this one is 9.0 MB. The
model runs in a worker during calls, so the slower engine never reaches the
audio thread.

## Build

Rust 1.100.1, wasm-pack 0.15.1 (wasm-bindgen 0.2.130):

```sh
git clone https://github.com/Rikorose/DeepFilterNet && cd DeepFilterNet
git checkout 7b14b895fe7fc42cab72b4a4c1e49c982bd6404b
git apply ../libdf.patch
cd libDF
RUSTFLAGS="-C target-feature=+simd128" wasm-pack build --target web --release \
  --no-typescript -- --no-default-features --features wasm
# pkg/df.js and pkg/df_bg.wasm are the two files above
```

## Measured (Electron 44 and the browser pane, this Mac)

- Noise only: −30 → −67 dB; speech −0.8 dB. Music −29 → −78 dB,
  typing −40 → −115 dB (RNNoise: music unchanged, typing −68 dB).
- Another person talking in the room is speech to it and stays.
- About a quarter of one core (5.4 s of audio in 1.4 s), on the worker.
- Live: 0 audio dropouts and 0 silent gaps in 8 s with the model in the
  worker (8 dropouts, 43 ms, when it ran on the audio thread); 46 ms added
  delay.

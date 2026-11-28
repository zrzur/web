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
| `df_bg.wasm` | libDF compiled to WebAssembly (SIMD) | `eb22a4b7fb16fbc031f7bc48a228a356ce82beac7c206ca9d79ef4da166d692f` |
| `df.js` | its wasm-bindgen glue | `1898ac3825c33703f2eb2352464fbe915fcd23fedc41f77363208adcae60e653` |
| `DeepFilterNet3_onnx.bin` | upstream `models/DeepFilterNet3_onnx.tar.gz`, same bytes, renamed (a `.gz` name made web servers send it with `Content-Encoding: gzip`, so the browser unpacked it and the model failed to load) | `c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616` |
| `LICENSE-MIT`, `LICENSE-APACHE` | upstream's licences | `24e6bb09c928af8d8e56268082f87413247ce36b39dd5d33add2f9893968065e`, `1eaee808c5fb6b4e895ba30425285a5cdc5dd25bba2cd230f264c2200c331aec` |
| `libdf.patch` | our changes to upstream (below) | `5c0192f3b479a9f2e51ffd13bcdc090e19f8149ac3eb99d53992f548c77c9227` |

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
  as its own file and cached); `tract` 0.23.0 instead of 0.21 (2× faster
  here: 5.4 s of audio in 0.52 s instead of 1.07 s), `ndarray` 0.17 to
  match it, `getrandom` 0.4's browser backend.
- `tract.rs`: the renamed `tract` 0.23 calls (`to_plain_array_view`,
  `select_outputs_by_name`, `TypedSimpleState`, `symbols`).
- `Cargo.lock`: the versions above.

## Build

Rust 1.100.1, wasm-pack 0.15.1 (wasm-bindgen 0.2.118):

```sh
git clone https://github.com/Rikorose/DeepFilterNet && cd DeepFilterNet
git checkout 7b14b895fe7fc42cab72b4a4c1e49c982bd6404b
git apply ../libdf.patch
cd libDF
RUSTFLAGS="-C target-feature=+simd128" wasm-pack build --target web --release \
  --no-typescript -- --no-default-features --features wasm
# pkg/df.js and pkg/df_bg.wasm are the two files above
```

## Measured (Electron 44, this Mac)

- Noise only: −30 → −67 dB live; speech −0.8 dB. Music −29 → −78 dB,
  typing −40 → −115 dB (RNNoise: music unchanged, typing −68 dB).
- Another person talking in the room is speech to it and stays.
- Live: 0 audio dropouts in 8 s with the model in the worker (8 dropouts,
  43 ms, when it ran on the audio thread); 46 ms added delay.

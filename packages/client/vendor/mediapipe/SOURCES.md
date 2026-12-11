# MediaPipe selfie segmenter (camera background)

The camera background effect (blur or a picture, `components/rtc/cameraBackground*.ts`)
uses `@livekit/track-processors`, which runs MediaPipe's image segmenter. By default
that library loads its WebAssembly from jsDelivr and the model from Google's storage;
Zrzur serves both itself at `/assets/mediapipe/`, so a call loads nothing from those
hosts and the page policy needs no third-party host.

`scripts/copyAssets.mjs` (`copyMediapipe` in `scripts/rnnoiseAssets.mjs`) puts there:

- from this folder: the model and its licence;
- from `node_modules/@mediapipe/tasks-vision/wasm/` (the version
  `@livekit/track-processors` pins, through the lockfile): `vision_wasm_internal.{js,wasm}`
  and `vision_wasm_nosimd_internal.{js,wasm}`. They are not kept in git (about 19 MB).

| File | Source | SHA-256 |
|---|---|---|
| `selfie_segmenter.tflite` | https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite (the same bytes as `latest` on 2026-12-11) | `191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b` |
| `LICENSE` | Apache License 2.0 text (as shipped in `@livekit/track-processors`) | `09e8a9bcec8067104652c168685ab0931e7868f9c8284b66f5ae6edae5f1130b` |

Licences: the model, MediaPipe (`@mediapipe/tasks-vision` 0.10.14) and
`@livekit/track-processors` 0.9.0 are Apache-2.0 (MediaPipe's image segmenter
documentation lists the selfie segmenter under that licence).

To update the model: download the new file, update the table; `vendor/mediapipe.test.ts`
checks the hashes.

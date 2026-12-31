# Zrzur end-to-end encryption core (WebAssembly)

Runs only inside the encryption Worker (`components/client/e2ee/worker.ts`),
bundled with the app by Vite: no file comes from another host, and the keys
it holds never leave the Worker's memory (proposal 0023).

Built from `packages/e2ee-core` in this repository (our own code, licence
AGPL-3.0-or-later) with `packages/e2ee-core/build-wasm.sh`: Rust 1.92,
`wasm32-unknown-unknown`, wasm-bindgen-cli 0.2.106 (`--target web`), then
binaryen 132 `wasm-opt -Oz`. Rebuild and replace all three files together,
then update the hashes below (`vendor/zrzur-e2ee.test.ts` checks them).

| File | What | SHA-256 |
|---|---|---|
| `zrzur_e2ee_bg.wasm` | the core: MLS (RFC 9420) through OpenMLS 0.9.2, the bundle key, recovery words, the history archive | `8dcf677741d618c3d6732fc7051f6b93b0cee743342ebf65ec0ac8bf1d52d501` |
| `zrzur_e2ee.js` | its wasm-bindgen glue | `5b4662ee0f929db41c83c7c3a1e78105b2bb00485b03d47433f88a958e136bb1` |
| `zrzur_e2ee.d.ts` | its types | `21cad8907c22653fc012fe68b3776e1717ac849fe4f3843e0560556b2f3d8365` |

## What is compiled in

The exact versions are in `packages/e2ee-core/Cargo.lock`. By licence:

- MIT and/or Apache-2.0: OpenMLS and its crates (openmls,
  openmls_rust_crypto, openmls_basic_credential, openmls_traits), RustCrypto
  (aes-gcm, hkdf, sha2, …), libcrux (Cryspen), hax-lib, zeroize, thiserror,
  wasm-bindgen and js-sys.
- BSD-3-Clause: curve25519-dalek, ed25519-dalek, x25519-dalek, subtle.
- MPL-2.0 (unchanged, source on crates.io): hpke-rs, hpke-rs-crypto,
  hpke-rs-libcrux, hpke-rs-rust-crypto.
- CC0-1.0: bip39 (the English word list), bitcoin_hashes, hex-conservative.

All are compatible with the app's AGPL-3.0; their notices are listed in
`docs/THIRD-PARTY-LICENSES.md`.

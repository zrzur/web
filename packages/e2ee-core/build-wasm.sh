#!/usr/bin/env bash
# Build the WebAssembly the web client runs in its encryption Worker:
#   pkg/ (wasm-bindgen --target web), wasm-opt -Oz, then copied to
#   ../client/vendor/zrzur-e2ee/ (record the printed SHA-256 in its SOURCES.md).
# Needs: rustup target wasm32-unknown-unknown, wasm-bindgen-cli =0.2.106,
# wasm-opt (binaryen; WASM_OPT="<command>" or wasm-opt on PATH).
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir pkg "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/zrzur_e2ee.wasm"
OPT="${WASM_OPT:-wasm-opt}"
$OPT -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals \
  --enable-reference-types --enable-multivalue pkg/zrzur_e2ee_bg.wasm -o pkg/zrzur_e2ee_bg.wasm.opt
mv pkg/zrzur_e2ee_bg.wasm.opt pkg/zrzur_e2ee_bg.wasm
OUT=../client/vendor/zrzur-e2ee
cp pkg/zrzur_e2ee.js pkg/zrzur_e2ee.d.ts pkg/zrzur_e2ee_bg.wasm "$OUT/"
sha256sum "$OUT/zrzur_e2ee.js" "$OUT/zrzur_e2ee_bg.wasm"

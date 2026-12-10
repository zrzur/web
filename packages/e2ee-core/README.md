# zrzur-e2ee: the end-to-end encryption core (proposal 0023)

A small Rust crate over [OpenMLS](https://github.com/openmls/openmls) 0.9.2
(MLS, RFC 9420), ciphersuite `MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519`.
No cryptography of our own: MLS does the messages, AES-256-GCM and HKDF-SHA256
(RustCrypto) lock the key bundle.

- `src/lib.rs`: one `Device` = one signed-in session = one MLS member. Groups
  are chats (a direct message or a private group). Commits are prepared
  (`change`, `join_external`) and only applied (`confirm`) once the server
  accepted them, so two devices racing for one epoch never split the group.
- `src/bundle.rs`: the bundle key (BK) and what it locks: the device state,
  the history archive; BK wrapped by a passkey's PRF output or by 12 BIP-39
  recovery words.
- `src/wasm.rs`: what the web client's Worker calls. BK and the MLS state stay
  inside WebAssembly memory; JavaScript only sees locked bytes, ciphertext
  and the text the person reads.

The web client loads the built files from `packages/client/vendor/zrzur-e2ee/`
(see its `SOURCES.md`). Rebuild them with `./build-wasm.sh`.

## Tests

```bash
cargo test --release                 # 15 native tests
./build-wasm.sh && node js-test/exchange.mjs
node browser-test/run.mjs            # headless Chrome, virtual passkey with PRF
```

The JavaScript tests import `../pkg/`, which `build-wasm.sh` writes.

Licence: AGPL-3.0-or-later, like the web client. OpenMLS and RustCrypto are MIT
(or MIT/Apache-2.0).

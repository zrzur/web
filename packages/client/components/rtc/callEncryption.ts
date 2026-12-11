/**
 * End-to-end encrypted calls (proposal 0029): LiveKit encrypts every audio
 * and video frame with a key that every device in the chat's MLS group
 * derives by itself (the MLS exporter, 0023). Nothing about the key goes
 * through the server. Loaded with the call runtime (livekitRuntime.ts).
 */
import { BaseKeyProvider } from "livekit-client";
import LivekitE2eeWorker from "livekit-client/e2ee-worker?worker";

import { CALL_KEY_SLOTS, callKeySlot } from "./callE2ee";

/**
 * One shared key per MLS epoch. A sender moves to the newest slot; a
 * listener keeps the earlier ones, so nobody drops out while a commit
 * reaches everyone.
 */
export class CallKeyProvider extends BaseKeyProvider {
  #epoch = -1;

  constructor() {
    super({
      sharedKey: true,
      // keys come from MLS, never from ratcheting here
      ratchetWindowSize: 0,
      failureTolerance: -1,
      keyringSize: CALL_KEY_SLOTS,
      keySize: 256,
    });
  }

  /**
   * Use the key of this epoch (a non-extractable HKDF CryptoKey from the
   * encryption Worker). An older epoch than the one in use is ignored.
   */
  use(key: CryptoKey, epoch: number) {
    if (epoch <= this.#epoch) return;
    this.#epoch = epoch;
    this.onSetEncryptionKey(key, undefined, callKeySlot(epoch));
  }

  get epoch() {
    return this.#epoch;
  }
}

/** LiveKit's own E2EE Worker, bundled with the app (same origin) */
export function newE2eeWorker(): Worker {
  return new LivekitE2eeWorker();
}

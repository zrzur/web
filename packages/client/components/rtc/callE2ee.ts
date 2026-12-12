/**
 * End-to-end encrypted calls (proposal 0029): what is decided outside
 * LiveKit, kept pure so it is unit tested. The LiveKit side (key slots, its
 * E2EE Worker) is in callEncryption.ts, loaded with the call.
 */

/** LiveKit's key slots: the slot of a key is its MLS epoch modulo this */
export const CALL_KEY_SLOTS = 16;

/** The slot a call key of this epoch goes in */
export function callKeySlot(epoch: number): number {
  return epoch % CALL_KEY_SLOTS;
}

/** off; on: this device and everyone else encrypt; partial: someone sends
 * without it; failing: someone's frames keep failing to decrypt */
export type CallEncryption = "off" | "on" | "partial" | "failing";

type ClientLike = {
  configuration?: { features?: unknown };
};

/**
 * Whether a call in this chat may be end-to-end encrypted: the server offers
 * encrypted calls (`features.e2ee_calls`) and it is a DM or a group. The
 * join answer then says whether this call is (`e2ee`).
 */
export function encryptedCallsOffered(
  client: ClientLike,
  channel: { type: string },
): boolean {
  if (channel.type !== "DirectMessage" && channel.type !== "Group")
    return false;
  const features = client.configuration?.features as
    | { e2ee_calls?: unknown }
    | undefined;
  return features?.e2ee_calls === true;
}

/**
 * Whether this browser can encrypt frames (insertable streams or script
 * transforms), as LiveKit's own check; known before LiveKit is loaded
 */
export function canEncryptFrames(
  scope: Record<string, unknown> = globalThis as never,
): boolean {
  if (typeof scope.RTCRtpScriptTransform !== "undefined") return true;
  const sender = scope.RTCRtpSender as
    | { prototype?: Record<string, unknown> }
    | undefined;
  return typeof sender?.prototype?.createEncodedStreams !== "undefined";
}

/** The join answer's `e2ee` flag; undefined when it does not say */
export function e2eeFlagOf(answer: unknown): boolean | undefined {
  const flag = (answer as { e2ee?: unknown } | null | undefined)?.e2ee;
  return typeof flag === "boolean" ? flag : undefined;
}

/**
 * The call's encryption as the person sees it. Someone with no tracks yet
 * (just joined, muted with nothing published) does not make it partial.
 */
export function callEncryptionOf(
  encrypting: boolean,
  others: { isEncrypted: boolean; trackPublications: { size: number } }[],
  failing: boolean,
): CallEncryption {
  if (!encrypting) return "off";
  if (failing) return "failing";
  const plain = others.some(
    (other) => other.trackPublications.size > 0 && !other.isEncrypted,
  );
  return plain ? "partial" : "on";
}

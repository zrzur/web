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
 * The call's encryption as the person sees it, your own tracks included.
 * Someone with no tracks yet (just joined, muted with nothing published)
 * does not make it partial.
 */
export function callEncryptionOf(
  encrypting: boolean,
  people: { isEncrypted: boolean; trackPublications: { size: number } }[],
  failing: boolean,
): CallEncryption {
  if (!encrypting) return "off";
  if (failing) return "failing";
  const plain = people.some(
    (person) => person.trackPublications.size > 0 && !person.isEncrypted,
  );
  return plain ? "partial" : "on";
}

type OwnPublication = {
  isEncrypted: boolean;
  source?: string;
  track?: unknown;
};

/** The parts of LiveKit's Room used below */
export type OwnSide = {
  on(
    event: "localTrackPublished",
    listener: (publication: OwnPublication) => void,
  ): unknown;
  localParticipant: {
    identity: string;
    on(event: "localSenderCreated", listener: () => void): unknown;
    unpublishTrack(track: never, stop?: boolean): Promise<unknown>;
  };
};

type EnableMessage = {
  kind?: string;
  data?: { enabled?: boolean; participantIdentity?: string };
};

/**
 * Everything this device sends in an encrypted call stays encrypted: what
 * the call server says about a participant can switch LiveKit's encryption
 * off for that name, and it must never do so for our own.
 */
export function keepSendingEncrypted(
  room: OwnSide,
  worker: Pick<Worker, "postMessage">,
) {
  const post = worker.postMessage.bind(worker) as (
    message: unknown,
    transfer?: unknown,
  ) => void;
  worker.postMessage = ((message: EnableMessage, transfer?: unknown) => {
    if (
      message?.kind === "enable" &&
      !message.data?.enabled &&
      message.data?.participantIdentity === room.localParticipant.identity
    )
      return;
    if (transfer === undefined) post(message);
    else post(message, transfer);
  }) as Worker["postMessage"];
  // before a track's first frame, under the name it is sent by
  room.localParticipant.on("localSenderCreated", () =>
    post({
      kind: "enable",
      data: {
        enabled: true,
        participantIdentity: room.localParticipant.identity,
      },
    }),
  );
}

/**
 * A track of ours that the server lists as not encrypted leaves an encrypted
 * call: microphone, camera, screen or its sound.
 * @param taken Told once it is out
 */
export function takeDownPlainTracks(
  room: OwnSide,
  taken: (source: string | undefined) => void,
) {
  room.on("localTrackPublished", (publication) => {
    if (publication.isEncrypted) return;
    void Promise.resolve(
      publication.track &&
        room.localParticipant.unpublishTrack(publication.track as never, true),
    )
      .catch((error) => console.warn("[rtc] plain track not removed", error))
      .finally(() => taken(publication.source));
  });
}

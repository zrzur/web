import { describe, expect, it, vi } from "vitest";

import {
  type OwnSide,
  CALL_KEY_SLOTS,
  callEncryptionOf,
  callKeySlot,
  canEncryptFrames,
  e2eeFlagOf,
  encryptedCallsOffered,
  keepSendingEncrypted,
  takeDownPlainTracks,
} from "./callE2ee";

const client = (features: unknown) => ({ configuration: { features } });
const person = (isEncrypted: boolean, tracks = 1) => ({
  isEncrypted,
  trackPublications: { size: tracks },
});

describe("encrypted calls (0029)", () => {
  it("are offered only in DMs and groups, and only when the server says so", () => {
    const on = client({ e2ee: true, e2ee_calls: true });
    expect(encryptedCallsOffered(on, { type: "DirectMessage" })).toBe(true);
    expect(encryptedCallsOffered(on, { type: "Group" })).toBe(true);
    expect(encryptedCallsOffered(on, { type: "TextChannel" })).toBe(false);
    expect(encryptedCallsOffered(on, { type: "VoiceChannel" })).toBe(false);
    expect(
      encryptedCallsOffered(client({ e2ee: true }), { type: "Group" }),
    ).toBe(false);
    expect(
      encryptedCallsOffered(client({ e2ee_calls: "yes" }), { type: "Group" }),
    ).toBe(false);
    expect(encryptedCallsOffered({}, { type: "Group" })).toBe(false);
  });

  it("read the join answer's flag, and nothing else", () => {
    expect(e2eeFlagOf({ url: "u", token: "t", e2ee: true })).toBe(true);
    expect(e2eeFlagOf({ url: "u", token: "t", e2ee: false })).toBe(false);
    expect(e2eeFlagOf({ url: "u", token: "t" })).toBeUndefined();
    expect(e2eeFlagOf({ e2ee: "true" })).toBeUndefined();
    expect(e2eeFlagOf(undefined)).toBeUndefined();
  });

  it("show the lock only when everyone encrypts", () => {
    expect(callEncryptionOf(false, [person(false)], false)).toBe("off");
    expect(callEncryptionOf(true, [], false)).toBe("on");
    expect(callEncryptionOf(true, [person(true), person(true)], false)).toBe(
      "on",
    );
    expect(callEncryptionOf(true, [person(true), person(false)], false)).toBe(
      "partial",
    );
    // someone who has published nothing yet is not counted as plain
    expect(callEncryptionOf(true, [person(false, 0)], false)).toBe("on");
    expect(callEncryptionOf(true, [person(true)], true)).toBe("failing");
  });

  it("put each epoch's key in its own slot, wrapping after 16", () => {
    expect(CALL_KEY_SLOTS).toBe(16);
    expect(callKeySlot(0)).toBe(0);
    expect(callKeySlot(5)).toBe(5);
    expect(callKeySlot(16)).toBe(0);
    expect(callKeySlot(33)).toBe(1);
  });
});

describe("canEncryptFrames", () => {
  it("is true with script transforms or insertable streams", () => {
    expect(canEncryptFrames({ RTCRtpScriptTransform: class {} })).toBe(true);
    expect(
      canEncryptFrames({
        RTCRtpSender: { prototype: { createEncodedStreams() {} } },
      }),
    ).toBe(true);
  });

  it("is false without either (refused before the server is asked)", () => {
    expect(canEncryptFrames({})).toBe(false);
    expect(canEncryptFrames({ RTCRtpSender: { prototype: {} } })).toBe(false);
  });
});

/** The parts of a LiveKit room the guards use */
function fakeRoom() {
  const listeners = new Map<string, (value: never) => void>();
  const unpublished: unknown[] = [];
  const on = (event: string, listener: (value: never) => void) =>
    listeners.set(event, listener);
  const room = {
    on,
    localParticipant: {
      identity: "layla",
      on,
      unpublishTrack: async (track: unknown) => unpublished.push(track),
    },
  };
  return {
    room,
    side: room as unknown as OwnSide,
    unpublished,
    emit: (event: string, value?: unknown) =>
      listeners.get(event)?.(value as never),
  };
}

describe("what this device sends in an encrypted call", () => {
  it("counts in the mark: your own plain track is not hidden", () => {
    expect(callEncryptionOf(true, [person(false)], false)).toBe("partial");
    expect(callEncryptionOf(true, [person(true), person(true)], false)).toBe(
      "on",
    );
  });

  it("is never switched to plain by what the server says", () => {
    const { room, side, emit } = fakeRoom();
    const postMessage = vi.fn();
    const worker = { postMessage };
    keepSendingEncrypted(side, worker);
    const enable = (enabled: boolean, participantIdentity: string) => ({
      kind: "enable",
      data: { enabled, participantIdentity },
    });
    worker.postMessage(enable(false, "layla"));
    expect(postMessage).not.toHaveBeenCalled();
    // others may be plain (the mark says so), and the rest passes
    worker.postMessage(enable(false, "omar"));
    worker.postMessage(enable(true, "layla"));
    worker.postMessage({ kind: "setKey" });
    expect(postMessage).toHaveBeenCalledTimes(3);
    // the server renames us: the next track is encrypted under that name
    room.localParticipant.identity = "layla-2";
    emit("localSenderCreated");
    expect(postMessage).toHaveBeenLastCalledWith(enable(true, "layla-2"));
  });

  it("is taken out when the server lists it as not encrypted", async () => {
    const { side, emit, unpublished } = fakeRoom();
    const taken = vi.fn();
    takeDownPlainTracks(side, taken);
    emit("localTrackPublished", {
      isEncrypted: true,
      source: "microphone",
      track: "mic",
    });
    for (const source of ["camera", "screen_share", "screen_share_audio"])
      emit("localTrackPublished", {
        isEncrypted: false,
        source,
        track: source,
      });
    await vi.waitFor(() => expect(taken).toHaveBeenCalledTimes(3));
    expect(unpublished).toEqual([
      "camera",
      "screen_share",
      "screen_share_audio",
    ]);
  });
});

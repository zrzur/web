import { describe, expect, it } from "vitest";

import {
  CALL_KEY_SLOTS,
  callEncryptionOf,
  callKeySlot,
  canEncryptFrames,
  e2eeFlagOf,
  encryptedCallsOffered,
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

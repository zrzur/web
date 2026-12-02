import { describe, expect, it } from "vitest";

import { ALONE_CALL_MS, endsWhenAlone } from "./aloneCall";

describe("a private call left alone", () => {
  it("ends after three minutes", () => {
    expect(ALONE_CALL_MS).toBe(180_000);
  });

  it("is only a DM or group call", () => {
    expect(endsWhenAlone("DirectMessage")).toBe(true);
    expect(endsWhenAlone("Group")).toBe(true);
    expect(endsWhenAlone("TextChannel")).toBe(false);
    expect(endsWhenAlone("VoiceChannel")).toBe(false);
    expect(endsWhenAlone(undefined)).toBe(false);
  });
});

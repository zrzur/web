import { describe, expect, it, vi } from "vitest";

vi.mock("solid-livekit-components", () => ({
  useIsSpeaking: () => () => false,
}));

import {
  HOLD_MS,
  freshLevel,
  nextSpeaking,
  packetLevel,
  packetMemory,
} from "./speaking";

const receiver = (sources: Partial<RTCRtpSynchronizationSource>[]) => ({
  getSynchronizationSources: () => sources as RTCRtpSynchronizationSource[],
});

describe("speaking, measured here", () => {
  it("reads the level of the newest packet", () => {
    const now = 10_000;
    expect(
      packetLevel(receiver([{ audioLevel: 0.2, timestamp: now - 20 }]), now),
    ).toBe(0.2);
  });

  it("takes an old packet as silence (a silent sender sends nothing)", () => {
    const now = 10_000;
    expect(
      packetLevel(receiver([{ audioLevel: 0.5, timestamp: now - 2000 }]), now),
    ).toBeUndefined();
  });

  it("understands timestamps counted from 1970", () => {
    const now = 10_000;
    const epoch = performance.timeOrigin + now - 10;
    expect(
      packetLevel(receiver([{ audioLevel: 0.3, timestamp: epoch }]), now),
    ).toBe(0.3);
  });

  it("lights at once and keeps the ring through a short gap", () => {
    let state = { speaking: false, lastLoudMs: 0 };
    state = nextSpeaking(state, true, 1000);
    expect(state.speaking).toBe(true);
    state = nextSpeaking(state, false, 1000 + HOLD_MS - 50);
    expect(state.speaking).toBe(true);
    state = nextSpeaking(state, false, 1000 + HOLD_MS + 10);
    expect(state.speaking).toBe(false);
  });

  it("a new packet is one whose RTP timestamp moved, whatever the clock says", () => {
    const memory = packetMemory();
    const from = (rtpTimestamp: number, audioLevel = 0.2) =>
      receiver([{ source: 1, audioLevel, rtpTimestamp, timestamp: 123 }]);
    expect(freshLevel(from(960), memory)).toBe(0.2);
    // the same packet again: nothing new (DTX, the sender is silent)
    expect(freshLevel(from(960), memory)).toBeUndefined();
    expect(freshLevel(from(1920, 0.4), memory)).toBe(0.4);
    expect(memory.levels).toBe(true);
  });

  it("knows when a receiver gives no levels at all (then the server decides)", () => {
    const memory = packetMemory();
    expect(
      freshLevel(
        receiver([{ source: 1, rtpTimestamp: 960, timestamp: 1 }]),
        memory,
      ),
    ).toBeUndefined();
    expect(memory.levels).toBe(false);
  });
});

import type { Room } from "livekit-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { trackLabels, watchConnectionStats } from "./connectionStatsWatch";
import { DEFAULT_WEAK_NETWORK } from "./weakNetwork";

function fakeRoom(getStats: () => Promise<Map<string, unknown>>) {
  const pc = { getStats };
  return {
    // one peer connection for both directions: asked once, not twice
    engine: { pcManager: { publisher: pc, subscriber: pc } },
    localParticipant: {
      trackPublications: new Map([
        ["a", { source: "camera", track: { mediaStreamTrack: { id: "cam" } } }],
      ]),
    },
    remoteParticipants: new Map([
      [
        "p",
        {
          name: "",
          identity: "Rana",
          trackPublications: new Map([
            [
              "b",
              {
                source: "screen_share",
                track: { mediaStreamTrack: { id: "scr" } },
              },
            ],
          ]),
        },
      ],
    ]),
  } as unknown as Room;
}

describe("watchConnectionStats", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reads right away, then once a second, and stops when closed", async () => {
    const getStats = vi.fn(async () => new Map<string, unknown>());
    const onDetails = vi.fn();
    const stop = watchConnectionStats(
      fakeRoom(getStats),
      DEFAULT_WEAK_NETWORK,
      onDetails,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(getStats).toHaveBeenCalledTimes(1);
    expect(onDetails).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(3000);
    expect(getStats).toHaveBeenCalledTimes(4);

    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(getStats).toHaveBeenCalledTimes(4);
    expect(onDetails).toHaveBeenCalledTimes(4);
  });

  it("names every track of the room", () => {
    const labels = trackLabels(fakeRoom(async () => new Map()));
    expect(labels.get("cam")).toEqual({ source: "camera", who: undefined });
    expect(labels.get("scr")).toEqual({ source: "screen", who: "Rana" });
  });
});

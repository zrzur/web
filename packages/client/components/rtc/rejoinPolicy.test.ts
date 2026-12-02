import { describe, expect, it } from "vitest";

import {
  REJOIN_GIVE_UP_MS,
  keepsTrying,
  lostConnection,
  rejoinDelay,
} from "./rejoinPolicy";

describe("rejoining a call after the network dropped", () => {
  it("tries quickly at first, then every 15 seconds", () => {
    expect([0, 1, 2, 3, 4].map(rejoinDelay)).toEqual([
      1000, 2000, 4000, 8000, 15000,
    ]);
    expect(rejoinDelay(5)).toBe(15000);
    expect(rejoinDelay(40)).toBe(15000);
  });

  it("keeps trying for ten minutes, not one", () => {
    const since = 1_000_000;
    expect(keepsTrying(since, since + 60_000)).toBe(true);
    expect(keepsTrying(since, since + 9 * 60_000)).toBe(true);
    expect(keepsTrying(since, since + REJOIN_GIVE_UP_MS)).toBe(false);
  });

  it("rejoins when the connection was lost", () => {
    for (const reason of [
      "SIGNAL_CLOSE",
      "CONNECTION_TIMEOUT",
      "MEDIA_FAILURE",
      "SERVER_SHUTDOWN",
      "UNKNOWN_REASON",
      undefined,
    ])
      expect(lostConnection(reason)).toBe(true);
  });

  it("never undoes leaving, a removal or a join from another device", () => {
    for (const reason of [
      "CLIENT_INITIATED",
      "PARTICIPANT_REMOVED",
      "DUPLICATE_IDENTITY",
      "ROOM_DELETED",
      "ROOM_CLOSED",
    ])
      expect(lostConnection(reason)).toBe(false);
  });
});

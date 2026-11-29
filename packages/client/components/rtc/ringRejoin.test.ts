import { afterEach, expect, it } from "vitest";

import {
  clearOutgoingRing,
  restoreOutgoingRing,
  ringState,
  startOutgoingRing,
} from "./ringing";

afterEach(() => clearOutgoingRing());

it("a caller's ring survives the rejoin after a network drop", () => {
  startOutgoingRing("dm-1", ["sara"]);
  const ringing = ringState().outgoing;
  // the rejoin closes the old room, which clears the ring
  clearOutgoingRing();
  expect(ringState().outgoing).toBeUndefined();
  restoreOutgoingRing(ringing);
  expect(ringState().outgoing).toEqual(ringing);
  expect(ringState().outgoing?.ringing).toEqual(["sara"]);
});

it("nothing comes back when nothing was ringing", () => {
  restoreOutgoingRing(undefined);
  expect(ringState().outgoing).toBeUndefined();
});

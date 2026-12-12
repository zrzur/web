import { describe, expect, it } from "vitest";

import {
  type ScheduledMessage,
  forChannel,
  scheduleProblem,
} from "./scheduledModel";

const now = new Date("2026-12-10T20:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

describe("schedule times", () => {
  it("must be at least a minute ahead", () => {
    expect(scheduleProblem(now, now)).toBe("past");
    expect(scheduleProblem(minutes(-5), now)).toBe("past");
    expect(scheduleProblem(minutes(0.5), now)).toBe("past");
    expect(scheduleProblem(minutes(1), now)).toBeUndefined();
    expect(scheduleProblem(undefined, now)).toBe("past");
    expect(scheduleProblem(new Date("nope"), now)).toBe("past");
  });

  it("and within the allowed days", () => {
    expect(scheduleProblem(minutes(30 * 24 * 60), now)).toBeUndefined();
    expect(scheduleProblem(minutes(30 * 24 * 60 + 1), now)).toBe("far");
    expect(scheduleProblem(minutes(3 * 24 * 60), now, 2)).toBe("far");
  });
});

describe("a channel's scheduled messages", () => {
  it("are its own, soonest first", () => {
    const make = (id: string, channel: string, send_at: number) =>
      ({
        _id: id,
        channel,
        send_at,
        created_at: 0,
        content: id,
        silent: false,
        state: "Pending",
      }) as ScheduledMessage;
    const all = [make("b", "C1", 20), make("x", "C2", 5), make("a", "C1", 10)];
    expect(forChannel(all, "C1").map((m) => m._id)).toEqual(["a", "b"]);
    expect(forChannel(all, "C3")).toEqual([]);
  });
});

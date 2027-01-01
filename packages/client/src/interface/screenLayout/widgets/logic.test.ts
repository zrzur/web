import { describe, expect, it } from "vitest";

import {
  ahead,
  clockSizes,
  columnsIn,
  longDay,
  seenRows,
  toNextMinute,
} from "./logic";

describe("widgets", () => {
  it("the clock wakes once a minute, just after it turned", () => {
    expect(toNextMinute(0)).toBe(60_020);
    expect(toNextMinute(59_990)).toBe(30);
    expect(toNextMinute(Date.UTC(2027, 0, 1, 12, 30, 15))).toBe(45_020);
  });

  it("the clock fits its box", () => {
    for (const [w, h] of [
      [160, 64],
      [300, 90],
      [700, 120],
      [1064, 300],
    ]) {
      const { digits, small, beside } = clockSizes(w, h);
      expect(digits).toBeGreaterThanOrEqual(26);
      expect(digits).toBeLessThanOrEqual(132);
      if (!beside) expect(digits * 1.1 + small * 1.3).toBeLessThanOrEqual(h);
    }
    expect(clockSizes(700, 90).beside).toBe(true);
    expect(clockSizes(700, 200).beside).toBe(false);
  });

  it("writes the day as each language does", () => {
    const day = new Date(2027, 0, 1, 12);
    expect(longDay(day, "en")).toBe("Friday 1 January");
    expect(longDay(day, "de")).toBe("Freitag, 1. Januar");
    expect(longDay(day, "ar")).toMatch(/1/);
    expect(longDay(day, "ar")).not.toContain("،");
  });

  it("past events are not coming", () => {
    const now = Date.UTC(2027, 0, 1, 12);
    const at = (hours: number) =>
      new Date(now + hours * 3_600_000).toISOString();
    const event = (status: string, from: number, to?: number) =>
      ({
        status,
        starts_at: at(from),
        ends_at: to === undefined ? undefined : at(to),
      }) as never;
    const list: { status: string; starts_at: string }[] = ahead(
      [
        event("Scheduled", 5),
        event("Scheduled", -3, -2),
        event("Scheduled", -0.5),
        event("Cancelled", 1),
        event("Active", -9, -8),
        event("Scheduled", 2),
      ],
      now,
    );
    expect(list.map((x) => x.starts_at)).toEqual([
      at(-9),
      at(-0.5),
      at(2),
      at(5),
    ]);
    expect(
      ahead(
        Array.from({ length: 50 }, () => event("Scheduled", 1)),
        now,
      ),
    ).toHaveLength(20);
  });

  it("draws only what is seen of a long list", () => {
    expect(columnsIn(700, 230)).toBe(3);
    expect(columnsIn(100, 230)).toBe(1);
    const seen = seenRows(3000, 3, 46, 4600, 460);
    expect(seen.first).toBe(99 * 3);
    expect(seen.last - seen.first).toBeLessThanOrEqual(13 * 3);
    expect(seen.before).toBe(99 * 46);
    expect(seen.whole).toBe(1000 * 46);
    expect(seenRows(0, 3, 46, 0, 460)).toMatchObject({ first: 0, last: 0 });
  });
});

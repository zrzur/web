import { describe, expect, it } from "vitest";

import { itemsIn } from "./calendarItems";

const item = (id: string, starts_at: string, extra = {}) => ({
  id,
  kind: "event" as const,
  title: id,
  starts_at,
  href: `/x/${id}`,
  ...extra,
});

const from = new Date("2026-12-08T00:00:00Z");
const to = new Date("2026-12-14T00:00:00Z");

describe("the things in a span of your calendar", () => {
  it("keeps what starts in the span, soonest first", () => {
    const list = itemsIn(
      [
        item("later", "2026-12-12T18:00:00Z"),
        item("soon", "2026-12-08T09:00:00Z"),
        item("next-week", "2026-12-15T09:00:00Z"),
        item("last-week", "2026-12-01T09:00:00Z"),
      ],
      from,
      to,
    );
    expect(list.map((i) => i.id)).toEqual(["soon", "later"]);
  });

  it("keeps one that began earlier and is still on", () => {
    const list = itemsIn(
      [
        item("running", "2026-12-07T20:00:00Z", {
          ends_at: "2026-12-08T02:00:00Z",
        }),
        item("live-tournament", "2026-12-05T10:00:00Z", { live: true }),
        item("over", "2026-12-07T20:00:00Z", {
          ends_at: "2026-12-07T23:00:00Z",
        }),
      ],
      from,
      to,
    );
    expect(list.map((i) => i.id)).toEqual(["live-tournament", "running"]);
  });

  it("drops what has no readable date", () => {
    expect(itemsIn([item("bad", "not a date")], from, to)).toEqual([]);
  });
});

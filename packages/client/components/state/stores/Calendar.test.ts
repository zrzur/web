import { describe, expect, it } from "vitest";

import { Calendar, newEntryId } from "./Calendar";

const clean = (input: unknown) =>
  Calendar.prototype.clean.call({}, input as never);

describe("entries of your own in the calendar", () => {
  it("keeps a valid entry, trimmed and with times as ISO", () => {
    const id = newEntryId();
    const out = clean({
      tournaments: {},
      entries: {
        [id]: {
          title: "  Dentist  ",
          starts_at: "2026-12-10T09:00:00+01:00",
          ends_at: "2026-12-10T10:00:00+01:00",
          note: " bring the card ",
        },
      },
    });
    expect(out.entries?.[id]).toEqual({
      title: "Dentist",
      starts_at: "2026-12-10T08:00:00.000Z",
      ends_at: "2026-12-10T09:00:00.000Z",
      note: "bring the card",
    });
  });

  it("drops what is not valid, and an end before the start", () => {
    const id = newEntryId();
    const out = clean({
      tournaments: {},
      entries: {
        [id]: {
          title: "Match",
          starts_at: "2026-12-10T09:00:00Z",
          ends_at: "2026-12-10T08:00:00Z",
        },
        bad: { title: "x", starts_at: "2026-12-10T09:00:00Z" },
        [newEntryId()]: { title: "   ", starts_at: "2026-12-10T09:00:00Z" },
        [newEntryId()]: { title: "No date", starts_at: "soon" },
      },
    });
    expect(Object.keys(out.entries ?? {})).toEqual([id]);
    expect(out.entries?.[id].ends_at).toBeUndefined();
  });

  it("cuts long texts and keeps the tournaments", () => {
    const id = newEntryId();
    const out = clean({
      tournaments: {},
      entries: {
        [id]: {
          title: "a".repeat(300),
          starts_at: "2026-12-10T09:00:00Z",
          note: "b".repeat(900),
        },
      },
    });
    expect(out.entries?.[id].title).toHaveLength(100);
    expect(out.entries?.[id].note).toHaveLength(500);
    expect(out.tournaments).toEqual({});
  });

  it("makes ids its own check accepts", () => {
    for (let i = 0; i < 50; i++)
      expect(newEntryId()).toMatch(/^p[0-9a-z]{6,24}$/);
  });
});

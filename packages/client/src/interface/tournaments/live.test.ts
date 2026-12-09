import { describe, expect, it } from "vitest";

import { mergeEntry } from "./live";
import type { Participant } from "./tournamentApi";

const entry = (over: Partial<Participant>) =>
  ({
    _id: "e1",
    tournament: "t1",
    members: ["cap"],
    invited: [],
    status: "Registered",
    ...over,
  }) as Participant;

describe("mergeEntry", () => {
  it("keeps the pending invitations a live update leaves out", () => {
    const before = entry({ invited: ["a", "b"], invited_substitutes: ["s"] });
    const merged = mergeEntry(before, entry({ status: "CheckedIn" }));
    expect(merged.status).toBe("CheckedIn");
    expect(merged.invited).toEqual(["a", "b"]);
    expect(merged.invited_substitutes).toEqual(["s"]);
  });

  it("drops an invitation once that person has joined", () => {
    const before = entry({ invited: ["a", "b"] });
    const merged = mergeEntry(before, entry({ members: ["cap", "a"] }));
    expect(merged.invited).toEqual(["b"]);
  });

  it("takes the invitations an update does carry", () => {
    const before = entry({ invited: ["a"] });
    expect(mergeEntry(before, entry({ invited: ["c"] })).invited).toEqual([
      "c",
    ]);
  });
});

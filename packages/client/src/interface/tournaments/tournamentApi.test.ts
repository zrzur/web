import { describe, expect, it } from "vitest";

import { tournamentApi, tournamentOf } from "./tournamentApi";

/** The routes that answer with a tournament may wrap it as a view */

const bare = { _id: "T9", name: "Winter Cup" };

describe("tournamentOf", () => {
  it("unwraps a view and keeps a bare tournament", () => {
    expect(tournamentOf({ tournament: bare, registered: false })._id).toBe(
      "T9",
    );
    expect(tournamentOf(bare)._id).toBe("T9");
  });
});

describe("tournamentApi", () => {
  // the browser test went to `/tournaments/undefined` after create
  it("gives the created tournament, not its view", async () => {
    const api = tournamentApi({
      api: {
        raw: async () => ({ tournament: bare, registered: false, entry: null }),
      },
    } as never);
    expect((await api.create("S1", {} as never))._id).toBe("T9");
    expect((await api.state("S1", "T9", "Registration" as never))._id).toBe(
      "T9",
    );
  });
});

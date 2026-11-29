import { describe, expect, it } from "vitest";

import { mayActOn, stageRoles } from "./stageRoles";

describe("stage roles", () => {
  it("splits the call into speakers, raised hands and the audience", () => {
    const roles = stageRoles(
      { speakers: ["host"], hands: ["asker"], topic: "Q&A" },
      ["host", "asker", "quiet", "me"],
      "me",
    );
    expect(roles.speakers).toEqual(["host"]);
    expect(roles.hands).toEqual(["asker"]);
    expect(roles.audience).toEqual(["quiet", "me"]);
    expect(roles.mine).toBe("audience");
  });

  it("says what you are", () => {
    const state = { speakers: ["me"], hands: [] };
    expect(stageRoles(state, ["me"], "me").mine).toBe("speaker");
    expect(stageRoles({ speakers: [], hands: ["me"] }, ["me"], "me").mine).toBe(
      "hand",
    );
  });

  it("leaves out people who already left the call", () => {
    const roles = stageRoles(
      { speakers: ["gone", "host"], hands: ["left"] },
      ["host"],
      "me",
    );
    expect(roles.speakers).toEqual(["host"]);
    expect(roles.hands).toEqual([]);
    // you count as in the call before the roster catches up
    expect(roles.audience).toEqual(["me"]);
  });

  it("never lists a speaker as a raised hand too", () => {
    const roles = stageRoles(
      { speakers: ["a"], hands: ["a", "b"] },
      ["a", "b"],
      "a",
    );
    expect(roles.hands).toEqual(["b"]);
  });
});

describe("who you may act on (the server's rule)", () => {
  const ranks: Record<string, number> = { mod: 2, helper: 5, admin: 1 };
  const rank = (id: string) => ranks[id];

  it("only a lower rank", () => {
    expect(mayActOn("owner", "mod", "helper", rank)).toBe(true);
    expect(mayActOn("owner", "mod", "admin", rank)).toBe(false);
    // the same rank is not lower
    expect(
      mayActOn("owner", "mod", "mod2", (id) => (id === "mod2" ? 2 : rank(id))),
    ).toBe(false);
  });

  it("yourself always, the owner on anyone, nobody on the owner", () => {
    expect(mayActOn("owner", "helper", "helper", rank)).toBe(true);
    expect(mayActOn("owner", "owner", "admin", rank)).toBe(true);
    expect(mayActOn("owner", "admin", "owner", rank)).toBe(false);
  });

  it("leaves a rank it does not know to the server", () => {
    expect(mayActOn("owner", "mod", "stranger", rank)).toBe(true);
    expect(mayActOn(undefined, "a", "b", () => undefined)).toBe(true);
  });
});

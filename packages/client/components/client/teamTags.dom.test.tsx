import { afterEach, describe, expect, it, vi } from "vitest";

import {
  cachedTeam,
  groupIconURL,
  noteTeam,
  onTeamEvent,
  resetTeamTags,
  teamGone,
  teamOfChat,
} from "./teamTags";
import { teamOf } from "./teams";

const raw = vi.fn(async (_method: string, path: string) => {
  if (path === "/users/ME/teams")
    return {
      teams: [
        {
          _id: "T1",
          name: "Falcons",
          tag: "FAL",
          captain: "ME",
          chat: "C1",
          logo: "L1",
        },
      ],
      memberships: [],
    };
  throw { type: "NotFound" };
});
const client = {
  api: { raw },
  user: { id: "ME" },
  configuration: {
    features: { teams: true, autumn: { url: "https://media.test" } },
  },
  users: { getOrCreate: vi.fn() },
} as never;
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
};

afterEach(() => {
  resetTeamTags();
  raw.mockClear();
});

describe("team chats", () => {
  it("shows a team chat with its team's logo, asking for your teams once", async () => {
    const group = { id: "C1", type: "Group", iconURL: undefined };
    expect(groupIconURL(client, group)).toBeUndefined();
    await settle();
    expect(groupIconURL(client, group)).toBe("https://media.test/icons/L1");
    // another group is not a team chat: its own icon, no new request
    expect(
      groupIconURL(client, { id: "G2", type: "Group", iconURL: "own.png" }),
    ).toBe("own.png");
    await settle();
    expect(raw).toHaveBeenCalledTimes(1);
  });

  it("keeps a group's own icon while its team has no logo", () => {
    noteTeam(
      teamOf({
        _id: "T2",
        name: "Owls",
        tag: "OWL",
        captain: "ME",
        chat: "C2",
      }),
    );
    expect(
      groupIconURL(undefined, { id: "C2", type: "Group", iconURL: "g.png" }),
    ).toBe("g.png");
    expect(
      groupIconURL(undefined, { id: "C2", type: "Group" }),
    ).toBeUndefined();
  });
});

describe("teamGone", () => {
  it("forgets a disbanded team everywhere and tells every page", () => {
    noteTeam(
      teamOf({
        _id: "T3",
        name: "Hawks",
        tag: "HWK",
        captain: "ME",
        chat: "C3",
      }),
    );
    const heard: unknown[] = [];
    const stop = onTeamEvent((event) => heard.push(event));
    expect(teamOfChat(undefined, "C3")?._id).toBe("T3");

    teamGone("T3");

    expect(heard).toEqual([{ kind: "delete", team: "T3" }]);
    expect(cachedTeam(undefined, "T3")).toBeNull();
    expect(teamOfChat(undefined, "C3")).toBeUndefined();
    stop();
  });
});

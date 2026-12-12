import { describe, expect, it, vi } from "vitest";

import {
  type LeagueBadge,
  leadBadge,
  leagueApi,
  leagueGameArt,
  leaguesAvailable,
} from "./leagues";

function badge(over: Partial<LeagueBadge>): LeagueBadge {
  return {
    season: "s",
    name: "Season",
    game: { id: "steam:570", name: "Dota 2" },
    region: "Mena",
    state: "Active",
    rank: 1,
    points: 100,
    ...over,
  };
}

/** A client whose raw calls are recorded and answered from `answers` */
function fakeClient(answers: Record<string, unknown>, features: object = {}) {
  const raw = vi.fn(async (_method: string, path: string) => answers[path]);
  const client = {
    api: { raw },
    configuration: { features },
  } as never;
  return { client, raw };
}

describe("leagues", () => {
  it("are on only with leagues and teams on", () => {
    expect(leaguesAvailable(undefined)).toBe(false);
    expect(leaguesAvailable(fakeClient({}, { leagues: true }).client)).toBe(
      false,
    );
    expect(
      leaguesAvailable(fakeClient({}, { leagues: true, teams: true }).client),
    ).toBe(true);
    expect(
      leaguesAvailable(fakeClient({}, { leagues: false, teams: true }).client),
    ).toBe(false);
  });

  it("show an active season first, then the best rank", () => {
    expect(leadBadge([])).toBeUndefined();
    const closedFirst = badge({ season: "old", state: "Closed", rank: 1 });
    const activeThird = badge({ season: "now", state: "Active", rank: 3 });
    const activeSecond = badge({ season: "now2", state: "Active", rank: 2 });
    expect(leadBadge([closedFirst, activeThird])?.season).toBe("now");
    expect(leadBadge([activeThird, closedFirst, activeSecond])?.season).toBe(
      "now2",
    );
  });

  it("give the game art the catalogue source from the id", () => {
    expect(leagueGameArt({ id: "steam:570", name: "Dota 2" })).toEqual({
      game: { name: "Dota 2" },
      game_ref: {
        id: "steam:570",
        name: "Dota 2",
        cover: undefined,
        source: "Steam",
      },
    });
    expect(
      leagueGameArt({ id: "igdb:1", name: "Chess", cover: "https://c" })
        .game_ref,
    ).toMatchObject({ source: "Igdb", cover: "https://c" });
  });

  it("call the routes with the filters set", async () => {
    const { client, raw } = fakeClient({
      "/leagues?game=steam%3A570&state=Active": [
        { _id: "s", name: "S", state: "Active" },
      ],
      "/leagues": "not a list",
      "/leagues/s%2F1?limit=10&offset=20": {
        season: { _id: "s/1", prizes: null },
        rows: [{ rank: 1 }],
        total: 21,
      },
      "/teams/t1/leagues": [badge({})],
    });
    const api = leagueApi(client);
    const list = await api.list({ game: "steam:570", state: "Active" });
    expect(list).toHaveLength(1);
    expect(list[0].prizes).toEqual([]);
    expect(await api.list()).toEqual([]);
    const table = await api.table("s/1", 10, 20);
    expect(table.total).toBe(21);
    expect(table.rows).toHaveLength(1);
    expect(table.season.prizes).toEqual([]);
    expect(await api.badges("t1")).toHaveLength(1);
    expect(raw.mock.calls.map((call) => call[1])).toContain(
      "/leagues/s%2F1?limit=10&offset=20",
    );
  });
});

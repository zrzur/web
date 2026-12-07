import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchServerBots } from "./fetchMemberPage";

/** A server of `total` members, every `botEvery`th one a bot */
function fakeServer(total: number, botEvery: number) {
  const ids = Array.from(
    { length: total },
    (_, i) => `U${String(i).padStart(6, "0")}`,
  );
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      requests.push(url);
      const query = new URL(url).searchParams;
      const limit = Number(query.get("limit"));
      const after = query.get("after");
      const start = after ? ids.indexOf(after) + 1 : 0;
      const page = ids.slice(start, start + limit);
      return new Response(
        JSON.stringify({
          members: page.map((user) => ({ _id: { server: "S", user } })),
          users: page.map((user, i) => ({
            _id: user,
            ...((start + i) % botEvery === 0 ? { bot: { owner: "O" } } : {}),
          })),
          next: page.length === limit ? page[page.length - 1] : undefined,
        }),
      );
    }),
  );

  const members = new Map<string, unknown>();
  const users = new Map<string, unknown>();
  const client = {
    api: { config: { baseURL: "https://api.test", headers: {} } },
    serverMembers: {
      getOrCreate: vi.fn((id: { user: string }) => {
        const member = { id };
        members.set(id.user, member);
        return member;
      }),
    },
    users: {
      getOrCreate: vi.fn((id: string) => {
        users.set(id, { id });
        return users.get(id);
      }),
    },
  };
  return { client, server: { id: "S" }, requests, members, users };
}

describe("fetchServerBots", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("finds the bots of a big server without putting its members in the store", async () => {
    const { client, server, requests, members, users } = fakeServer(5008, 1000);
    const { bots, complete } = await fetchServerBots(
      client as never,
      server as never,
    );

    expect(complete).toBe(true);
    expect(bots.map((bot) => bot.id.user)).toEqual([
      "U000000",
      "U001000",
      "U002000",
      "U003000",
      "U004000",
      "U005000",
    ]);
    // six pages of a thousand, and only the six bots kept
    expect(requests).toHaveLength(6);
    expect(members.size).toBe(6);
    expect(users.size).toBe(6);
  });

  it("stops after the page limit and says the list may be incomplete", async () => {
    const { client, server, requests } = fakeServer(5008, 1000);
    const { bots, complete } = await fetchServerBots(
      client as never,
      server as never,
      2,
    );

    expect(requests).toHaveLength(2);
    expect(complete).toBe(false);
    expect(bots.map((bot) => bot.id.user)).toEqual(["U000000", "U001000"]);
  });
});

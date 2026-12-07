import { batch } from "solid-js";

import type { Client, Server, ServerMember, User } from "@zrzur/sdk/solid";

import { memberPageQuery } from "./memberPages";

type Page = { members: ServerMember[]; users: User[]; next?: string };

type RawMember = { _id: { server: string; user: string } };
type RawUser = { _id: string; bot?: unknown };
type RawPage = { members: RawMember[]; users: RawUser[]; next?: string };

/** One page as the server sends it, nothing put in the client's store yet */
async function fetchRawMemberPage(
  client: Client,
  server: Server,
  options: { limit?: number; after?: string },
): Promise<RawPage> {
  const { baseURL, headers } = client.api.config;
  const query = memberPageQuery(options);
  const response = await fetch(
    `${baseURL}/servers/${server.id}/members${query ? `?${query}` : ""}`,
    { headers: headers as Record<string, string> },
  );
  if (!response.ok) throw await response.json().catch(() => undefined);
  return (await response.json()) as RawPage;
}

/**
 * One page of a server's members, ordered by user id. Same result as
 * `server.fetchMembersPage`, but `limit` and `after` reach the server.
 */
export async function fetchMemberPage(
  client: Client,
  server: Server,
  options: { limit?: number; after?: string },
): Promise<Page> {
  const data = await fetchRawMemberPage(client, server, options);
  // one store update for the whole page, not one per member
  return batch(() => ({
    members: data.members.map((member) =>
      client.serverMembers.getOrCreate(member._id, member as never),
    ),
    users: data.users.map((user) =>
      client.users.getOrCreate(user._id, user as never),
    ),
    next: data.next,
  }));
}

/** Members per request while looking for bots (the server's maximum) */
const BOT_SCAN_PAGE = 1000;
/** Pages read at most while looking for bots: the first 20,000 members */
export const BOT_SCAN_PAGES = 20;

/**
 * The server's bots. There is no list of a server's bots, so the members
 * are read a page at a time, but only the bots (and their users) go into
 * the client's store: putting a big server's every member there froze the
 * tab (5,008 members, one core pinned for minutes). Stops after
 * `maxPages`; `complete` says whether every member was read.
 */
export async function fetchServerBots(
  client: Client,
  server: Server,
  maxPages = BOT_SCAN_PAGES,
): Promise<{ bots: ServerMember[]; complete: boolean }> {
  const bots: ServerMember[] = [];
  let after: string | undefined;
  let pages = 0;
  do {
    const page = await fetchRawMemberPage(client, server, {
      limit: BOT_SCAN_PAGE,
      after,
    });
    const botUsers = page.users.filter((user) => user.bot);
    if (botUsers.length) {
      const ids = new Set(botUsers.map((user) => user._id));
      batch(() => {
        for (const user of botUsers)
          client.users.getOrCreate(user._id, user as never);
        for (const member of page.members)
          if (ids.has(member._id.user))
            bots.push(
              client.serverMembers.getOrCreate(member._id, member as never),
            );
      });
    }
    after = page.next;
    pages++;
  } while (after && pages < maxPages);
  return { bots, complete: !after };
}

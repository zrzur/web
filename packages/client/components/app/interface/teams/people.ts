import type { Client, User } from "@zrzur/sdk/solid";

import { anyTextMatches } from "@revolt/common/lib/arabicFold";

const asked = new Set<string>();

/**
 * A person the client may not know yet: from the cache, else asked for once
 * (the cache is reactive, so the name shows as soon as it arrives)
 */
export function personOf(client: Client, id: string): User | undefined {
  const user = client.users.get(id);
  if (!user && id && !asked.has(id)) {
    asked.add(id);
    client.users.fetch(id).catch(() => undefined);
  }
  return user;
}

/** The name to show for a person */
export const nameOf = (user: User | undefined, fallback = "…") =>
  user?.displayName ?? user?.username ?? fallback;

/** How many of your servers one invite search asks */
export const INVITE_SEARCH_SERVERS = 10;

/**
 * Members of your servers whose username or server nickname has the text:
 * the server's member search, in up to INVITE_SEARCH_SERVERS servers at
 * once; a server that does not answer is left out
 */
export async function searchServerMembers(
  client: Client,
  name: string,
): Promise<User[]> {
  const servers = (client.servers?.toList() ?? []).slice(
    0,
    INVITE_SEARCH_SERVERS,
  );
  const answers = await Promise.all(
    servers.map((server) =>
      server
        .queryMembersExperimental(name)
        .then((result) => result.users)
        .catch(() => [] as User[]),
    ),
  );
  return answers.flat();
}

/**
 * Who can be invited for what was typed: people, not bots, not in the team
 * or invited already, not blocked either way; friends first, at most 8
 */
export function inviteCandidates(
  known: User[],
  text: string,
  taken: Set<string | undefined>,
  /** Found by a server's search, which also reads server nicknames */
  found: User[] = [],
): User[] {
  const seen = new Set<string>();
  return [
    ...known.filter((user) =>
      anyTextMatches([user?.username, user?.displayName], text),
    ),
    ...found,
  ]
    .filter((user) => {
      if (!user || seen.has(user.id)) return false;
      seen.add(user.id);
      return (
        !user.bot &&
        !taken.has(user.id) &&
        user.relationship !== "Blocked" &&
        user.relationship !== "BlockedOther"
      );
    })
    .sort(
      (a, b) =>
        Number(b.relationship === "Friend") -
        Number(a.relationship === "Friend"),
    )
    .slice(0, 8);
}

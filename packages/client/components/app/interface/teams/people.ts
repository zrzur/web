import type { Client, User } from "@zrzur/sdk/solid";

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

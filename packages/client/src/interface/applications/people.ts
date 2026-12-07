import type { Client } from "@zrzur/sdk/solid";

const asked = new Set<string>();

/**
 * A person's name in a server: their nickname there, else their own name;
 * an unknown person is loaded once and shows as soon as they arrive
 */
export function personName(client: Client, serverId: string, user: string) {
  const member = client.serverMembers.getByKey({ server: serverId, user });
  const name = member?.displayName ?? client.users.get(user)?.displayName;
  if (name) return name;
  if (!asked.has(user)) {
    asked.add(user);
    void client.users.fetch(user).catch(() => asked.delete(user));
  }
  return "";
}

/** A person's picture in a server, when known */
export function personAvatar(client: Client, serverId: string, user: string) {
  const member = client.serverMembers.getByKey({ server: serverId, user });
  return member?.avatarURL ?? client.users.get(user)?.avatarURL;
}

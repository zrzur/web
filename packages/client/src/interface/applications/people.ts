import type { Client } from "@zrzur/sdk/solid";

const asked = new Set<string>();

/** Load an unknown person once; they show as soon as they arrive */
function load(client: Client, user: string) {
  if (client.users.get(user) || asked.has(user)) return;
  asked.add(user);
  void client.users.fetch(user).catch(() => asked.delete(user));
}

/**
 * A person's name in a server: their nickname there, else their own name;
 * an unknown person is loaded once and shows as soon as they arrive
 */
export function personName(client: Client, serverId: string, user: string) {
  const member = client.serverMembers.getByKey({ server: serverId, user });
  const name = member?.displayName ?? client.users.get(user)?.displayName;
  if (name) return name;
  load(client, user);
  return "";
}

/**
 * A person's picture in a server: their server picture, else their own, else
 * the default picture every account has. An unknown person is loaded once
 * (as for the name), so the list never settles on a bare letter.
 */
export function personAvatar(client: Client, serverId: string, user: string) {
  const member = client.serverMembers.getByKey({ server: serverId, user });
  const known = client.users.get(user);
  if (!known) load(client, user);
  return member?.avatarURL ?? known?.avatarURL;
}

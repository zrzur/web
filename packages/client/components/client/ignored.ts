/**
 * Ignore (owner, 2026-12-04, like Discord's): someone you ignore can still
 * write to you and is not told, but nothing of theirs notifies you. The
 * server sends no push, ping, ringing or friend request alert from them;
 * here their conversation counts as muted (no unread mark, no count on the
 * app's icon, no notification), goes to the bottom of the list, and their
 * messages fold into "Ignored message".
 *
 * The routes are not in the SDK's typed table, so they are called by path;
 * the other sessions of the account learn a change from `IgnoredUpdate`.
 */
import { createSignal } from "solid-js";

import type { Channel, Client } from "@zrzur/sdk/solid";

type RawApi = {
  get(path: string): Promise<unknown>;
  put(path: string): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

type IgnoredAnswer = { users: string[] };

const raw = (client: Client) => client.api as unknown as RawApi;

const [ignored, setIgnored] = createSignal<ReadonlySet<string>>(new Set());

/** The people ignored, oldest first */
export const ignoredUsers = () => [...ignored()];

/** Whether this person is ignored */
export const isIgnored = (userId: string | undefined) =>
  !!userId && ignored().has(userId);

/** A direct message with someone ignored: quiet like a muted one */
export const isIgnoredConversation = (channel: Channel) => {
  if (channel.type !== "DirectMessage" || !ignored().size) return false;
  // nobody can ignore themselves: any ignored id is the other person
  for (const id of channel.recipientIds) if (isIgnored(id)) return true;
  return false;
};

const take = (answer: unknown) => {
  const users = (answer as IgnoredAnswer | undefined)?.users;
  if (Array.isArray(users)) setIgnored(new Set(users));
};

export async function ignoreUser(client: Client, userId: string) {
  take(await raw(client).put(`/users/${userId}/ignore`));
}

export async function unignoreUser(client: Client, userId: string) {
  take(await raw(client).delete(`/users/${userId}/ignore`));
}

/** Ignore or stop ignoring */
export const toggleIgnore = (client: Client, userId: string) =>
  isIgnored(userId) ? unignoreUser(client, userId) : ignoreUser(client, userId);

const attached = new WeakSet<Client>();

/**
 * Keep the list of this client: read on every (re)connection, and changes
 * from the account's other sessions as they come. A list that can't be read
 * keeps what was known.
 */
export function attachIgnored(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const load = () =>
    raw(client)
      .get("/users/@me/ignored")
      .then(take)
      .catch(() => undefined);
  client.on("ready", load);
  client.events.on("event", (event) => {
    const update = event as unknown as { type: string; users?: string[] };
    if (update.type === "IgnoredUpdate") take(update);
  });
}

/** Signed out: nothing of the last account stays */
export const forgetIgnored = () => setIgnored(new Set<string>());

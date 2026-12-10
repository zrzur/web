/**
 * Spam folders (proposal 0026): a message or friend request from someone
 * who looks like a mass sender (a very new account, many requests in a day,
 * a link from a new account) waits in a Spam folder. It is an ordinary
 * request otherwise: it can be accepted, declined or reported, and
 * accepting it takes it out of the folder. Nothing in the folder notifies:
 * no unread mark, no count on the app's icon or the Friends tab.
 *
 * The server marks them: a message request carries `requestSpam`; for
 * friend requests the folder is read from `/users/@me/friend_requests/spam`
 * on every (re)connection and whenever a new request comes in.
 */
import { createSignal } from "solid-js";

import type { Channel, Client } from "@zrzur/sdk/solid";

import { isPendingRequest } from "./shield";

type RawApi = { get(path: string): Promise<unknown> };

const raw = (client: Client) => client.api as unknown as RawApi;

const [spamFriends, setSpamFriends] = createSignal<ReadonlySet<string>>(
  new Set(),
);

/** Whether this person's friend request waits in the Spam folder */
export const isSpamFriendRequest = (userId: string | undefined) =>
  !!userId && spamFriends().has(userId);

/** Whether this conversation is a message request in the Spam folder */
export const isSpamConversation = (channel: Channel) =>
  isPendingRequest(channel) && channel.requestSpam;

const take = (answer: unknown) => {
  if (Array.isArray(answer))
    setSpamFriends(
      new Set(answer.filter((id): id is string => typeof id === "string")),
    );
};

/** Read the friend requests in the Spam folder again */
export const loadSpamFriendRequests = (client: Client) =>
  raw(client)
    .get("/users/@me/friend_requests/spam")
    .then(take)
    .catch(() => undefined);

const attached = new WeakSet<Client>();

/**
 * Keep the folder of this client: read on every (re)connection and when a
 * friend request comes in. A folder that can't be read keeps what was known.
 */
export function attachSpamRequests(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  client.on("ready", () => void loadSpamFriendRequests(client));
  client.events.on("event", (event) => {
    const update = event as unknown as {
      type: string;
      user?: { relationship?: string };
    };
    if (update.type === "UserRelationship") {
      if (update.user?.relationship === "Incoming")
        void loadSpamFriendRequests(client);
    }
  });
}

/** Signed out: nothing of the last account stays */
export const forgetSpamRequests = () => setSpamFriends(new Set<string>());

/** For tests */
export const setSpamFriendRequests = (ids: string[]) => take(ids);

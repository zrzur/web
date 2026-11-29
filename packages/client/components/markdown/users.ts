import { t } from "@lingui/core/macro";
import { type Accessor, createMemo } from "solid-js";

import { ServerMember, User } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useSmartParams } from "@revolt/routing";

// TODO: move to @revolt/common?

/**
 * How long to wait before asking again for a user whose fetch failed: a
 * name stayed "Unknown user" for good after one failed request (owner,
 * 2026-11-29: in a call on a phone, and members of his server). All reads
 * of /users share one small rate limit, and a phone loses its connection
 * for a moment; both pass, the name now comes back by itself.
 */
export const USER_RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

/** After the last try, or a user who does not exist: ask again only after this */
const GIVE_UP_MS = 5 * 60_000;

type Fetching = { attempt: number; busy: boolean };

/** Per client: the users being fetched, so a user is asked for once in the whole app */
const fetching = new WeakMap<object, Map<string, Fetching>>();

/** A user the server says is not there (deleted): no point asking again soon */
function isGone(error: unknown) {
  const status = (error as { status?: number } | undefined)?.status;
  return status === 404;
}

/**
 * Fetch a user once for the whole app, and try again a few times when it
 * fails. The collection is reactive: whatever shows the user updates when
 * it arrives.
 * @param client Client
 * @param id User id ("" while a call is still connecting: nothing to fetch)
 */
export function requestUser(
  client: {
    users: { has(id: string): boolean; fetch(id: string): Promise<unknown> };
  },
  id: string,
) {
  if (!id || client.users.has(id)) return;
  let users = fetching.get(client);
  if (!users) fetching.set(client, (users = new Map()));
  const entry = users.get(id) ?? { attempt: 0, busy: false };
  if (entry.busy) return;
  entry.busy = true;
  users.set(id, entry);

  const map = users;
  client.users.fetch(id).then(
    () => map.delete(id),
    (error) => {
      const wait =
        isGone(error) || entry.attempt >= USER_RETRY_MS.length
          ? undefined
          : USER_RETRY_MS[entry.attempt++];
      if (wait === undefined) {
        // stays busy, so nothing asks again for a while
        setTimeout(() => map.delete(id), GIVE_UP_MS);
        return;
      }
      setTimeout(() => {
        entry.busy = false;
        requestUser(client, id);
      }, wait);
    },
  );
}

/**
 * Resolved user information
 */
interface UserInformation {
  /**
   * Username or nickname
   */
  username: string;

  /**
   * Avatar or server profile avatar
   */
  avatar?: string;

  /**
   * Role colour
   */
  colour?: string | null;

  /**
   * Underlying user
   */
  user?: User;

  /**
   * Underlying member
   */
  member?: ServerMember;
}

/**
 * Create user information from given objects
 * @param user User
 * @param member Member
 * @returns Information
 */
export function userInformation(user?: User, member?: ServerMember) {
  return {
    username: member?.nickname ?? user?.displayName ?? t`Unknown user`,
    avatar: member?.animatedAvatarURL ?? user?.animatedAvatarURL,
    colour: member?.roleColour,
    user,
    member,
  };
}

/**
 * Resolve multiple users by their ID within the current context
 * @param ids User IDs
 * @param filterNull Filter out null values
 * @returns User information
 */
export function useUsers(
  ids: string[] | Accessor<string[]>,
  filterNull?: boolean,
  onlyCached?: boolean,
): Accessor<(UserInformation | undefined)[]> {
  // TODO: use a context here for when we do multi view :)
  const params = useSmartParams();
  const clientAccessor = useClient();

  const users = createMemo(() => {
    const list = (typeof ids === "function" ? ids() : ids).map((id) => {
      const user = clientAccessor().users.get(id);
      if (!user) {
        // Fetch the user in the background and return an unknown user for now
        if (!onlyCached) requestUser(clientAccessor(), id);
        return userInformation();
      }

      return userInformation(
        user,
        params().serverId
          ? clientAccessor().serverMembers.getByKey({
              server: params().serverId!,
              user: user.id,
            })
          : undefined,
      );
    });

    return filterNull ? list.filter((x) => x) : list;
  });

  return users;
}

/**
 * Use a specific user by their ID
 * @param id ID
 * @returns User information
 */
export function useUser(
  id: string | Accessor<string>,
): Accessor<UserInformation> {
  const users = useUsers(typeof id === "function" ? () => [id()] : [id]);
  return () => users()[0] ?? { username: t`Unknown user` };
}

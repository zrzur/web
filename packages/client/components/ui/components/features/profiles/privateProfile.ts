import type { User, UserProfile } from "@zrzur/sdk/solid";

import type { FullProfile } from "./linkedGames";

/**
 * Whether this profile is kept from the person looking: a private account,
 * or a profile shown to fewer people, seen by someone outside them.
 *
 * Then the card shows only the plain picture, the name, the username and
 * that the account is private: no banner, decoration, frame, effect,
 * profile colours, name style, badges, pronouns, online status or status
 * text (owner, 2026-12-06: "like Discord's private profile, nothing else
 * shows"). The server already leaves out the profile itself; these parts
 * come with the user and are hidden here.
 * @param user Whose profile
 * @param profile The profile as the server sent it (undefined while loading)
 * @returns true when the card is to stay plain
 */
export function profileLocked(
  user: Pick<User, "self">,
  profile: UserProfile | undefined,
): boolean {
  return !user.self && !!(profile as FullProfile | undefined)?.private;
}

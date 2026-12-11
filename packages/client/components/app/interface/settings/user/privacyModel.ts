import type { UserPrivacy } from "@zrzur/sdk/solid";

import type { MediaFilter } from "@revolt/client/sensitiveMedia";

/** Who may see a part of you, widest first */
export type PrivacyAudience = "Mutual" | "Friends" | "Nobody";

/** Who may send you a friend request, widest first */
export type FriendRequestPrivacy = "Everyone" | "Mutual" | "Nobody";

/** Who may ask to join the game you are playing; off (`Nobody`) until chosen */
export type JoinRequestPrivacy = "Mutual" | "Friends" | "Nobody";

/**
 * Every privacy setting the server knows. Servers from before 2026-11-30
 * don't send `friend_requests`, `profile` or `mutuals`: those rows wait.
 */
export type Privacy = UserPrivacy & {
  share_activity?: boolean;
  message_requests_off?: boolean;
  friend_requests?: FriendRequestPrivacy;
  profile?: PrivacyAudience;
  mutuals?: PrivacyAudience;
  /**
   * Private account: friends see everything, everyone else only the name,
   * the picture and that the account is private. While on, the server
   * answers and enforces every setting at its narrow choice and keeps the
   * saved ones for when it is off again.
   */
  private_account?: boolean;
  /**
   * Who may ask to join the game you are playing (P7-08). Servers from
   * before game invites don't send it: the row waits.
   */
  join_requests?: JoinRequestPrivacy;
  /**
   * Sensitive-media filter (proposal 0026): what the app does with pictures
   * this device flags, for each kind of conversation. Sent by servers with
   * media safety (2026-12); Show is not kept under 18.
   */
  media_filter?: MediaFilter;
};

/**
 * The settings as the server applies them while the private account is on
 * (`narrow_to_private` on the server), so the page shows them the moment the
 * switch moves, before the server answers
 * @param privacy Settings with the private account on
 * @returns The narrowed settings
 */
export function narrowToPrivate(privacy: Privacy): Privacy {
  const narrowed: Privacy = {
    ...privacy,
    direct_messages: "Friends",
    message_requests_off: false,
  };
  if (privacy.group_invites === "Everyone") narrowed.group_invites = "Friends";
  if (privacy.friend_requests === "Everyone") {
    narrowed.friend_requests = "Mutual";
  }
  if (privacy.profile === "Mutual") narrowed.profile = "Friends";
  if (privacy.mutuals === "Mutual") narrowed.mutuals = "Friends";
  if (privacy.join_requests === "Mutual") narrowed.join_requests = "Friends";
  return narrowed;
}

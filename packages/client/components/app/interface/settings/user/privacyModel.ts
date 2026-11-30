import type { UserPrivacy } from "@zrzur/sdk/solid";

/** Who may see a part of you, widest first */
export type PrivacyAudience = "Mutual" | "Friends" | "Nobody";

/** Who may send you a friend request, widest first */
export type FriendRequestPrivacy = "Everyone" | "Mutual" | "Nobody";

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
};

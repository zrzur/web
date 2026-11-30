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
};

/**
 * The private account: the narrowest choice that still lets friends and
 * people you share a server or group with find you. Every setting stays
 * yours to change one by one.
 */
export const PRIVATE: Required<
  Pick<
    Privacy,
    | "direct_messages"
    | "group_invites"
    | "friend_requests"
    | "profile"
    | "mutuals"
    | "share_activity"
    | "message_requests_off"
  >
> = {
  direct_messages: "Friends",
  group_invites: "Friends",
  friend_requests: "Mutual",
  profile: "Friends",
  mutuals: "Friends",
  share_activity: false,
  message_requests_off: false,
};

/**
 * Whether every setting is at least as narrow as the private account. A
 * setting the server doesn't know yet (undefined) can't be wider.
 */
export function isPrivate(privacy: Privacy) {
  const narrow = <T extends string>(order: T[], value: T | undefined, max: T) =>
    value === undefined || order.indexOf(value) >= order.indexOf(max);
  return (
    narrow(
      ["Everyone", "Mutual", "Friends"],
      privacy.direct_messages,
      PRIVATE.direct_messages,
    ) &&
    narrow(
      ["Everyone", "Friends", "Nobody"],
      privacy.group_invites,
      PRIVATE.group_invites,
    ) &&
    narrow(
      ["Everyone", "Mutual", "Nobody"],
      privacy.friend_requests,
      PRIVATE.friend_requests,
    ) &&
    narrow(["Mutual", "Friends", "Nobody"], privacy.profile, PRIVATE.profile) &&
    narrow(["Mutual", "Friends", "Nobody"], privacy.mutuals, PRIVATE.mutuals) &&
    privacy.share_activity !== true &&
    privacy.message_requests_off !== true
  );
}

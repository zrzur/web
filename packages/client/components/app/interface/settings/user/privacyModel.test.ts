import { describe, expect, it } from "vitest";

import { type Privacy, narrowToPrivate } from "./privacyModel";

describe("narrowToPrivate", () => {
  it("narrows every row the way the server does", () => {
    const wide: Privacy = {
      direct_messages: "Everyone",
      group_invites: "Everyone",
      message_requests_off: true,
      friend_requests: "Everyone",
      profile: "Mutual",
      mutuals: "Mutual",
      join_requests: "Mutual",
      private_account: true,
    };
    expect(narrowToPrivate(wide)).toMatchObject({
      join_requests: "Friends",
      direct_messages: "Friends",
      group_invites: "Friends",
      message_requests_off: false,
      friend_requests: "Mutual",
      profile: "Friends",
      mutuals: "Friends",
    });
  });

  it("keeps a choice that is already narrower", () => {
    const narrow: Privacy = {
      direct_messages: "Friends",
      group_invites: "Nobody",
      friend_requests: "Nobody",
      profile: "Nobody",
      mutuals: "Friends",
      join_requests: "Nobody",
      private_account: true,
    };
    expect(narrowToPrivate(narrow)).toMatchObject({
      join_requests: "Nobody",
      group_invites: "Nobody",
      friend_requests: "Nobody",
      profile: "Nobody",
      mutuals: "Friends",
    });
  });
});

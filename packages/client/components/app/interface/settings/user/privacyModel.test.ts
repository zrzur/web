import { describe, expect, it } from "vitest";

import { PRIVATE, isPrivate } from "./privacyModel";

describe("the private account", () => {
  it("is private with the private settings", () => {
    expect(isPrivate(PRIVATE)).toBe(true);
  });

  it("stays private with anything narrower", () => {
    expect(
      isPrivate({
        ...PRIVATE,
        group_invites: "Nobody",
        friend_requests: "Nobody",
        profile: "Nobody",
        mutuals: "Nobody",
      }),
    ).toBe(true);
  });

  it("is not private with any wider setting", () => {
    expect(isPrivate({ ...PRIVATE, direct_messages: "Mutual" })).toBe(false);
    expect(isPrivate({ ...PRIVATE, group_invites: "Everyone" })).toBe(false);
    expect(isPrivate({ ...PRIVATE, friend_requests: "Everyone" })).toBe(false);
    expect(isPrivate({ ...PRIVATE, profile: "Mutual" })).toBe(false);
    expect(isPrivate({ ...PRIVATE, mutuals: "Mutual" })).toBe(false);
    expect(isPrivate({ ...PRIVATE, share_activity: true })).toBe(false);
    expect(isPrivate({ ...PRIVATE, message_requests_off: true })).toBe(false);
  });

  it("counts settings an older server doesn't know as narrow", () => {
    expect(
      isPrivate({
        direct_messages: "Friends",
        group_invites: "Friends",
      }),
    ).toBe(true);
  });
});

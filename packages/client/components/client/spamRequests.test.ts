import { afterEach, describe, expect, it } from "vitest";

import type { Channel, Client } from "@zrzur/sdk/solid";

import {
  attachSpamRequests,
  forgetSpamRequests,
  isSpamConversation,
  isSpamFriendRequest,
  loadSpamFriendRequests,
} from "./spamRequests";

/** A client whose API answers the Spam folder of friend requests */
function fakeClient(folder: () => unknown) {
  const handlers: Record<string, ((event: unknown) => void)[]> = {};
  let asked = 0;
  const client = {
    api: {
      get: async (path: string) => {
        expect(path).toBe("/users/@me/friend_requests/spam");
        asked += 1;
        return folder();
      },
    },
    on: () => undefined,
    events: {
      on: (name: string, handler: (event: unknown) => void) => {
        (handlers[name] ??= []).push(handler);
      },
    },
  };
  const emit = (event: unknown) =>
    handlers.event?.forEach((handler) => handler(event));
  return { client: client as unknown as Client, emit, asked: () => asked };
}

/** A direct message as the signed-in person sees it */
const dm = (request: boolean, spam: boolean, relationship = "None") =>
  ({
    type: "DirectMessage",
    isMessageRequest: request,
    requestSpam: spam,
    recipient: { relationship },
  }) as unknown as Channel;

describe("spam folders", () => {
  afterEach(() => forgetSpamRequests());

  it("keeps a marked message request apart until it is accepted", () => {
    expect(isSpamConversation(dm(true, true))).toBe(true);
    // an ordinary request, or a marked one already accepted, is not spam
    expect(isSpamConversation(dm(true, false))).toBe(false);
    expect(isSpamConversation(dm(false, true))).toBe(false);
    // once they are friends it is an ordinary conversation
    expect(isSpamConversation(dm(true, true, "Friend"))).toBe(false);
  });

  it("reads the friend requests in the folder", async () => {
    const { client } = fakeClient(() => ["A", 7, "B"]);
    await loadSpamFriendRequests(client);
    expect(isSpamFriendRequest("A")).toBe(true);
    expect(isSpamFriendRequest("B")).toBe(true);
    expect(isSpamFriendRequest("C")).toBe(false);
    expect(isSpamFriendRequest(undefined)).toBe(false);
  });

  it("keeps what it knew when the folder can't be read", async () => {
    let fail = false;
    const { client } = fakeClient(() => {
      if (fail) throw new Error("offline");
      return ["A"];
    });
    await loadSpamFriendRequests(client);
    fail = true;
    await loadSpamFriendRequests(client);
    expect(isSpamFriendRequest("A")).toBe(true);
  });

  it("reads the folder again when a friend request comes in", async () => {
    const { client, emit, asked } = fakeClient(() => ["A"]);
    attachSpamRequests(client);
    emit({ type: "UserRelationship", user: { relationship: "Friend" } });
    expect(asked()).toBe(0);
    emit({ type: "UserRelationship", user: { relationship: "Incoming" } });
    await Promise.resolve();
    expect(asked()).toBe(1);
  });
});

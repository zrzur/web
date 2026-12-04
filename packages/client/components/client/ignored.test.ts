import { afterEach, describe, expect, it } from "vitest";

import type { Channel, Client } from "@zrzur/sdk/solid";

import {
  attachIgnored,
  forgetIgnored,
  ignoreUser,
  ignoredUsers,
  isIgnored,
  isIgnoredConversation,
  toggleIgnore,
} from "./ignored";

/** A client whose API keeps the list the way the server does */
function fakeClient() {
  let list: string[] = [];
  const handlers: Record<string, ((event: unknown) => void)[]> = {};
  const answer = () => ({ users: [...list] });
  const client = {
    api: {
      get: async () => answer(),
      put: async (path: string) => {
        const id = path.split("/")[2];
        if (!list.includes(id)) list.push(id);
        return answer();
      },
      delete: async (path: string) => {
        const id = path.split("/")[2];
        list = list.filter((other) => other !== id);
        return answer();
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
  return { client: client as unknown as Client, emit };
}

const dm = (...recipients: string[]) =>
  ({
    type: "DirectMessage",
    recipientIds: new Set(recipients),
  }) as unknown as Channel;

describe("ignore", () => {
  afterEach(() => forgetIgnored());

  it("ignores, and undoes it from the same place", async () => {
    const { client } = fakeClient();
    await ignoreUser(client, "B");
    expect(isIgnored("B")).toBe(true);
    expect(ignoredUsers()).toEqual(["B"]);

    await toggleIgnore(client, "B");
    expect(isIgnored("B")).toBe(false);
  });

  it("quiets only the conversation with the person ignored", async () => {
    const { client } = fakeClient();
    await ignoreUser(client, "B");
    expect(isIgnoredConversation(dm("me", "B"))).toBe(true);
    expect(isIgnoredConversation(dm("me", "C"))).toBe(false);
    // a group is not muted for one of its people
    const group = {
      type: "Group",
      recipientIds: new Set(["me", "B"]),
    } as unknown as Channel;
    expect(isIgnoredConversation(group)).toBe(false);
  });

  it("follows a change made in another session", () => {
    const { client, emit } = fakeClient();
    attachIgnored(client);
    emit({ type: "IgnoredUpdate", users: ["X", "Y"] });
    expect(ignoredUsers()).toEqual(["X", "Y"]);
    emit({ type: "SomethingElse", users: [] });
    expect(ignoredUsers()).toEqual(["X", "Y"]);
  });
});

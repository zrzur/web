import { describe, expect, it, vi } from "vitest";

import { takeCreatedToken } from "./createdToken";

function setup(token?: string) {
  const store: Record<string, { token?: string }> = { b1: { token } };
  const update = vi.fn((id: string, key: "token", value: string) => {
    store[id][key] = value;
  });
  const client = { bots: { updateUnderlyingObject: update } } as never;
  const bot = {
    id: "b1",
    get token() {
      return store.b1.token as string;
    },
  };
  return { client, bot, update };
}

describe("the token shown once after a bot is made", () => {
  it("is handed over once and cleared from the bot", () => {
    const { client, bot, update } = setup("secret-token");
    expect(takeCreatedToken(client, bot)).toBe("secret-token");
    expect(update).toHaveBeenCalledWith("b1", "token", "");
    // a second look (another visit to the tab) finds nothing
    expect(takeCreatedToken(client, bot)).toBeUndefined();
  });

  it("does nothing for a bot that has no token on hand", () => {
    const { client, bot, update } = setup(undefined);
    expect(takeCreatedToken(client, bot)).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});

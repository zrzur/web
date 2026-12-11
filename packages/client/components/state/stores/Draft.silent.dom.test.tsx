import { createStore } from "solid-js/store";
import { describe, expect, it, vi } from "vitest";

import type { Channel, Client } from "@zrzur/sdk/solid";

import type { State } from "..";

vi.mock("@revolt/instance", () => ({
  useInstance: () => ({
    limits: () => ({ message_attachments: 5 }),
    mediaUrl: "",
  }),
}));

const { Draft } = await import("./Draft");

/** The draft store over a state that only keeps this key */
function drafts() {
  const [store, setStore] = createStore<Record<string, unknown>>({});
  const state = {
    get: (key: string) => store[key],
    set: (...args: unknown[]) =>
      (setStore as unknown as (...args: unknown[]) => void)(...args),
  } as unknown as State;
  const draft = new Draft(state);
  setStore("draft", draft.default());
  return draft;
}

function channel() {
  const sendMessage = vi.fn().mockResolvedValue({});
  return {
    channel: { id: "C1", sendMessage } as unknown as Channel,
    sendMessage,
  };
}

const client = {} as Client;

describe("silent messages", () => {
  it("@silent is taken off and the message goes with the flag", async () => {
    const store = drafts();
    const { channel: c, sendMessage } = channel();
    store.setDraft("C1", { content: "@silent good night" });
    await store.sendDraft(client, c);
    const [data] = sendMessage.mock.calls[0];
    expect(data.content).toBe("good night");
    expect(data.flags).toBe(2);
  });

  it("the composer's choice works for one message", async () => {
    const store = drafts();
    const { channel: c, sendMessage } = channel();
    store.setDraft("C1", { content: "quiet", silent: true });
    await store.sendDraft(client, c);
    expect(sendMessage.mock.calls[0][0].flags).toBe(2);
    expect(store.getDraft("C1").silent).toBe(false);

    store.setDraft("C1", { content: "loud" });
    await store.sendDraft(client, c);
    expect(sendMessage.mock.calls[1][0].flags).toBeUndefined();
    expect(sendMessage.mock.calls[1][0].content).toBe("loud");
  });

  it("a bare @silent sends nothing", async () => {
    const store = drafts();
    const { channel: c, sendMessage } = channel();
    store.setDraft("C1", { content: "@silent " });
    await store.sendDraft(client, c);
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

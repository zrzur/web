import { describe, expect, it } from "vitest";

import { readPush } from "./pushPayload";

describe("a push, read for the notification", () => {
  it("the server's small message push", () => {
    const push = readPush(
      JSON.stringify({
        title: "Sara",
        body: "hi",
        tag: "C1",
        url: "/channel/C1/M1",
        timestamp: 1,
      }),
    );
    expect(push).toMatchObject({ title: "Sara", body: "hi", tag: "C1" });
  });

  it("an empty or broken push still shows Zrzur", () => {
    expect(readPush(undefined)).toEqual({ title: "Zrzur", body: "" });
    expect(readPush("not json")).toEqual({ title: "Zrzur", body: "" });
    expect(readPush("null").title).toBe("Zrzur");
    expect(readPush('{"body": 5}').body).toBe("");
  });

  it("an older server's push gets its title from the author and channel", () => {
    expect(
      readPush(
        JSON.stringify({
          body: "x",
          author: "Sara",
          channel: { channel_type: "DirectMessage" },
        }),
      ).title,
    ).toBe("Sara");
    expect(
      readPush(
        JSON.stringify({
          body: "x",
          author: "Sara",
          channel: { channel_type: "TextChannel", name: "general" },
        }),
      ).title,
    ).toBe("Sara in general");
  });

  it("a test from Settings is marked to show over the open page", () => {
    expect(readPush('{"title":"Zrzur","body":"t","always":true}').always).toBe(
      true,
    );
  });
});

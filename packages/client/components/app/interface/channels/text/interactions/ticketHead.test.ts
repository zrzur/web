import { describe, expect, it } from "vitest";

import { ticketHeadOf } from "./ticketHead";

const ID = "01M96H6HXQNTQW5GW3WD7AE503";

describe("the server's ticket lines", () => {
  it("reads each kind of line", () => {
    expect(ticketHeadOf(`🎫 <@${ID}>`)).toEqual({ kind: "opened", user: ID });
    expect(ticketHeadOf(`🔒 **Ticket closed** · <@${ID}>`)).toEqual({
      kind: "closed",
      user: ID,
    });
    expect(ticketHeadOf(`🔓️ <@${ID}>`)).toEqual({ kind: "reopened", user: ID });
    expect(ticketHeadOf(`  🙋 <@${ID}>\n`)).toEqual({
      kind: "taken",
      user: ID,
    });
  });

  it("leaves any other text as it is", () => {
    expect(ticketHeadOf(`🎫 <@${ID}> please help`)).toBeUndefined();
    expect(ticketHeadOf(`Hello <@${ID}>`)).toBeUndefined();
    expect(ticketHeadOf("🎫 <@everyone>")).toBeUndefined();
    expect(
      ticketHeadOf(`🎫 [link](https://x.example) <@${ID}>`),
    ).toBeUndefined();
  });
});

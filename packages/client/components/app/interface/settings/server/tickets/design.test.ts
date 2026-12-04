import { describe, expect, it } from "vitest";

import {
  type ComponentBlock,
  actionOf,
  actionsOf,
  fill,
  isBotControl,
  opensNothing,
  problems,
  withAction,
} from "./design";

const words = {
  empty: "empty",
  tooMany: "tooMany",
  tooLong: "tooLong",
  noLabel: "noLabel",
  badLink: "badLink",
  emptyText: "emptyText",
  noOptions: "noOptions",
  noImage: "noImage",
  oneMenu: "oneMenu",
  noOpen: "noOpen",
  needsBot: "needsBot",
};

const row = (...components: unknown[]) =>
  ({ type: "ActionRow", components }) as ComponentBlock;
const button = (custom_id: string, label = "Go") => ({
  type: "Button",
  style: "Primary",
  label,
  custom_id,
});

describe("ticket designs", () => {
  it("reads and writes what a button does", () => {
    expect(actionOf(button("zt:open:support") as never)).toEqual({
      type: "open",
      kind: "support",
    });
    expect(actionOf(button("zt:open") as never)).toEqual({ type: "open" });
    expect(actionOf(button("zt:remind") as never)).toEqual({ type: "remind" });
    expect(actionOf(button("my-bot-id") as never)).toEqual({
      type: "bot",
      id: "my-bot-id",
    });
    const b = button("zt:close") as never;
    expect(withAction(b, { type: "bot", id: "x" }).custom_id).toBe("x");
    expect(withAction(b, { type: "open", kind: "k" }).custom_id).toBe(
      "zt:open:k",
    );
    const link = withAction(b, { type: "link", url: "https://a.b" });
    expect(link.style).toBe("Link");
    expect(link.custom_id).toBeUndefined();
  });

  it("gives each place its own actions", () => {
    expect(actionsOf("ticket")).toContain("remind");
    expect(actionsOf("reminder")).toContain("close");
    expect(actionsOf("closed")).toEqual(["reopen", "transcript", "delete"]);
    expect(actionsOf("panel")).toEqual([]);
    expect(actionsOf("answers")).toEqual([]);
  });

  it("knows a bot's control from the app's own", () => {
    expect(isBotControl(button("zt:close") as never)).toBe(false);
    expect(isBotControl(button("vote") as never)).toBe(true);
    expect(
      isBotControl({
        type: "Button",
        style: "Link",
        url: "https://a",
      } as never),
    ).toBe(false);
  });

  it("needs a ticket bot for controls of its own", () => {
    const design = { content: "", components: [row(button("vote"))] };
    expect(problems(design, "ticket", [], words)).toContain("needsBot");
    expect(problems(design, "ticket", [], words, true)).toEqual([]);
  });

  it("allows one menu of ticket actions, and the bot's menus besides", () => {
    const menu = (custom_id: string) => ({
      type: "StringSelect",
      custom_id,
      options: [{ label: "a", value: "a" }],
    });
    const two = {
      content: "",
      components: [row(menu("zt:actions")), row(menu("zt:actions"))],
    };
    expect(problems(two, "ticket", [], words)).toContain("oneMenu");
    const withBot = {
      content: "",
      components: [row(menu("zt:actions")), row(menu("bot-menu"))],
    };
    expect(problems(withBot, "ticket", [], words, true)).toEqual([]);
  });

  it("lets a panel be a message only", () => {
    const text = [{ type: "Text", content: "Hi" }] as ComponentBlock[];
    expect(
      problems({ content: "", components: text }, "panel", [], words),
    ).toEqual([]);
    expect(opensNothing(text)).toBe(true);
    expect(opensNothing([row(button("zt:open"))])).toBe(false);
  });

  it("refuses bad links and empty words", () => {
    const design = {
      content: "",
      components: [
        { type: "Text", content: "  " },
        row({ type: "Button", style: "Link", label: "x", url: "http://a" }),
      ] as ComponentBlock[],
    };
    expect(problems(design, "panel", [], words).sort()).toEqual([
      "badLink",
      "emptyText",
    ]);
  });

  it("fills only the values it knows", () => {
    expect(
      fill("{user} #{ticket.number} {nope}", {
        user: "@Sara",
        "ticket.number": "0042",
      }),
    ).toBe("@Sara #0042 {nope}");
  });
});

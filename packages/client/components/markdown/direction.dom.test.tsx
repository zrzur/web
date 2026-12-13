import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { i18n } from "@lingui/core";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Owner, 2026-12-13 (desktop app in German, Quran bot's welcome message): a
 * short Arabic paragraph after a blank line started on the left while the
 * other paragraphs of the same message sat on the right. Every block a
 * person or bot wrote takes its own direction, and the text lines up as one
 * box (styles.css).
 */

vi.mock("@revolt/app", () => ({
  MessageContextMenu: () => null,
  UserContextMenu: () => null,
  useMessage: () => undefined,
}));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    users: { get: () => undefined },
    channels: { get: () => undefined },
    emojis: { get: () => undefined },
    servers: { get: () => undefined },
    serverMembers: { getByKey: () => undefined },
  }),
}));
vi.mock("@revolt/instance", () => ({
  DefaultHost: "localhost",
  useInstance: () => ({ host: "localhost" }),
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({}) }));
vi.mock("@revolt/routing", () => ({
  paramsFromPathname: () => ({}),
  useNavigate: () => () => undefined,
  useParams: () => ({}),
  useSmartParams: () => () => ({}),
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({ settings: { getValue: () => undefined } }),
}));
vi.mock("@revolt/ui", () => ({
  Avatar: () => null,
  ColouredText: () => null,
  iconSize: () => ({}),
}));
vi.mock("@revolt/ui/components/utils/Symbol", () => ({ Symbol: () => null }));
vi.mock("@revolt/ui/icons/legacy", () => ({
  alternate_email: () => null,
  chat: () => null,
  chevron_right: () => null,
  people: () => null,
}));
vi.mock("../../src/interface/events/EventLinkCard", () => ({
  EventLinkCard: () => null,
}));
vi.mock("@revolt/ui/components/features/messaging/elements/BotInvite", () => ({
  BotInvite: () => null,
}));
vi.mock("@revolt/ui/components/features/messaging/elements/GiftLink", () => ({
  GiftLink: () => null,
}));
vi.mock("@revolt/ui/components/features/messaging/elements/Invite", () => ({
  Invite: () => null,
}));

import { Markdown } from ".";

let dispose: (() => void) | undefined;

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

afterEach(() => {
  dispose?.();
  document.body.innerHTML = "";
});

function show(content: string) {
  const host = document.createElement("div");
  host.setAttribute("data-message-text", "");
  document.body.appendChild(host);
  dispose = render(() => <Markdown content={content} />, host);
  return host;
}

describe("message text direction", () => {
  it("gives each paragraph its own direction, the last one too", () => {
    const host = show(
      "السلام عليكم ورحمة الله\n\nWelcome to the Quran server!\n\nآية اليوم",
    );
    const paragraphs = [...host.querySelectorAll("p")].filter((p) =>
      /\p{L}/u.test(p.textContent ?? ""),
    );
    expect(paragraphs.map((p) => p.textContent)).toEqual([
      "السلام عليكم ورحمة الله",
      "Welcome to the Quran server!",
      "آية اليوم",
    ]);
    for (const p of paragraphs) expect(p.getAttribute("dir")).toBe("auto");
  });

  it("gives headings, list items, quotes and table cells their own", () => {
    const host = show(
      "# عنوان\n\n- أول\n- second\n\n> اقتباس\n\n| اسم | name |\n| --- | --- |\n| أ | b |",
    );
    for (const selector of ["h1", "li", "th", "td"]) {
      const found = [...host.querySelectorAll(selector)];
      expect(found.length, selector).toBeGreaterThan(0);
      for (const element of found)
        expect(element.getAttribute("dir"), selector).toBe("auto");
    }
  });

  it("gives lists, quotes and tables the direction of their first letter", () => {
    // dir="auto" on them found no letter (each child has its own dir) and
    // fell back to left to right: Arabic bullets and quote bars on the left
    const host = show(
      [
        "- أول\n- second",
        "1. first\n2. ثاني",
        "> اقتباس",
        "| اسم | name |\n| --- | --- |\n| أ | b |",
      ].join("\n\n"),
    );
    expect(host.querySelector("ul")!.getAttribute("dir")).toBe("rtl");
    expect(host.querySelector("ol")!.getAttribute("dir")).toBe("ltr");
    expect(host.querySelector("blockquote")!.getAttribute("dir")).toBe("rtl");
    expect(host.querySelector("table")!.getAttribute("dir")).toBe("rtl");
  });

  it("keeps code left to right", () => {
    const host = show("```\nconst a = 1;\n```");
    expect(host.querySelector("pre")!.closest("[dir='ltr']")).not.toBeNull();
  });
});

describe("message text box (styles.css)", () => {
  const css = readFileSync(
    resolve(__dirname, "../ui/styles.css"),
    "utf-8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");

  it("sizes the whole text as one box, not each paragraph", () => {
    expect(css).toMatch(
      /:where\(\[data-message-text\]\)\s*\{\s*width:\s*fit-content;\s*max-width:\s*100%;/,
    );
    expect(css).not.toMatch(
      /\[data-message-text\][^{]*:is\(p[^{]*\{\s*width:\s*fit-content/,
    );
  });

  it("lets each line of a paragraph take its own direction", () => {
    expect(css).toMatch(
      /\[data-message-text\]\s*:is\(p, li, h1, h2, h3, h4, h5, h6, td, th\)\[dir="auto"\]\s*\)\s*\{\s*unicode-bidi:\s*plaintext;/,
    );
  });
});

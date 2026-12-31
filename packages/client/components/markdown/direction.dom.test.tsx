import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { i18n } from "@lingui/core";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Owner, 2026-12-13 (desktop app in German, Quran bot's welcome message): a
 * short Arabic paragraph after a blank line started on the left while the
 * other paragraphs of the same message sat on the right. Every block reads
 * in its own order; since 2026-12-18 all of them start on the interface's
 * side, as in the desktop app (styles.css).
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

  it("keeps lists, quotes and tables on the interface's side", () => {
    // owner, 2026-12-18: one side for everything; only the order of the
    // words inside a line follows the line
    const host = show(
      "# عنوان\n\n- أول\n- second\n\n1. ثاني\n\n> اقتباس\n\n| اسم | name |\n| --- | --- |\n| أ | b |",
    );
    expect(host.querySelector("h1")!.getAttribute("dir")).toBe("auto");
    for (const selector of ["ul", "ol", "blockquote", "table"])
      expect(host.querySelector(selector)!.hasAttribute("dir")).toBe(false);
    for (const selector of ["li", "th", "td"]) {
      const found = [...host.querySelectorAll(selector)];
      expect(found.length, selector).toBeGreaterThan(0);
      for (const element of found) {
        expect(element.hasAttribute("dir"), selector).toBe(false);
        expect(element.hasAttribute("data-own-order"), selector).toBe(true);
      }
    }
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

  it("reads each line in its own order, all from one side", () => {
    expect(css).toMatch(
      /\[data-own-order\]\)\s*\{\s*unicode-bidi:\s*plaintext;/,
    );
    expect(css).not.toMatch(
      /\[data-message-text\] \[dir="auto"\][^{]*\{\s*text-align/,
    );
  });
});

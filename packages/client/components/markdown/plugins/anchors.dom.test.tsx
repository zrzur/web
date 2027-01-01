import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Our own bot and event links show their card, an invite link stays a link
// (its card stands under the message), in every form the app hands out
// (zrzur.cc/{code} and zrzur.cc/b/{id} too), and none falls through to the
// external-link warning.

const openModal = vi.fn();
/** The chat message around the link; undefined outside chat (bios, descriptions) */
let message: { content?: string } | undefined;

vi.mock("@revolt/app", () => ({
  MessageContextMenu: () => null,
  useMessage: () => ({ message }),
}));
const room = { name: "Lounge", serverId: "01MAND55KSHB6E9YQFXBDSAB6C" };
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    channels: new Map([["01MAND55N06J1KG6KB0PH630F4", room]]),
    servers: new Map(),
  }),
}));
vi.mock("@revolt/instance", () => ({
  DefaultHost: "app.zrzur.com",
  useInstance: () => ({ origin: "https://app.zrzur.com", host: undefined }),
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal }) }));
vi.mock("@revolt/state", () => ({
  useState: () => ({ linkSafety: { isTrusted: () => false } }),
}));
vi.mock("@revolt/ui", () => ({ Avatar: () => null, iconSize: () => ({}) }));
vi.mock("@revolt/ui/components/utils/Symbol", () => ({ Symbol: () => null }));
vi.mock("@revolt/ui/icons/legacy", () => ({
  chat: () => null,
  chevron_right: () => null,
  people: () => null,
}));
vi.mock("@revolt/ui/components/features/messaging/elements/BotInvite", () => ({
  BotInvite: (props: { id: string; permissions?: number }) => (
    <div
      data-card="bot"
      data-id={props.id}
      data-permissions={String(props.permissions ?? "")}
    />
  ),
}));
// GiftLink pulls in Button, and @solid-aria ships extensionless ESM imports
// that Node cannot load here
vi.mock("@revolt/ui/components/features/messaging/elements/GiftLink", () => ({
  GiftLink: (props: { code?: string }) => (
    <div data-card="gift" data-code={props.code ?? ""} />
  ),
}));
vi.mock("../../../src/interface/events/EventLinkCard", () => ({
  EventLinkCard: (props: { server?: string; id?: string; share?: string }) => (
    <div
      data-card="event"
      data-server={props.server ?? ""}
      data-id={props.id ?? ""}
      data-share={props.share ?? ""}
    />
  ),
}));

// watch links in Zrzur (proposal 0041): off unless a test turns it on
const watch = vi.hoisted(() => ({ on: false, open: vi.fn() }));
vi.mock("@revolt/app/interface/features", () => ({
  useInAppBrowser: () => () => watch.on,
}));
vi.mock("@revolt/app/interface/openBeside", () => ({
  useOpenBeside: () => watch.open,
}));

import { inviteCodes } from "@revolt/ui/components/features/messaging/elements/inviteCodes";

import { RenderAnchor } from "./anchors";

// the `use:floating` directive of the app
(globalThis as Record<string, unknown>).floating = () => {};

const BOT = "01M70R4TN68KPSV0TYV7GV6K6E";
let dispose: (() => void) | undefined;

/**
 * Render a link the way the markdown renderer does: text as children. By
 * default it is a chat message that holds only this link.
 */
function setup(
  href: string,
  text: string = href,
  disabled?: boolean,
  content: string | null = `  ${text}\n`,
) {
  message = content === null ? undefined : { content };
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <RenderAnchor href={href} disabled={disabled}>
          {[text] as never}
        </RenderAnchor>
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
  return document.getElementById("root")!;
}

beforeEach(() => {
  openModal.mockClear();
  i18n.loadAndActivate({ locale: "en", messages: {} });
});
afterEach(() => dispose?.());

describe("RenderAnchor with our own links", () => {
  it.each([
    ["https://zrzur.cc/Dm8w7T5p", "Dm8w7T5p"],
    ["https://zrzur.cc/arab-gamers", "arab-gamers"],
    ["https://app.zrzur.com/invite/Dm8w7T5p", "Dm8w7T5p"],
    ["https://beta.zrzur.com/invite/Dm8w7T5p", "Dm8w7T5p"],
    ["https://app.zrzur.com/i/app.zrzur.com/invite/Dm8w7T5p", "Dm8w7T5p"],
  ])(
    "%s stays a link, its server card stands under the message",
    (href, code) => {
      const root = setup(href);
      expect(root.querySelector("[data-card]")).toBeNull();
      expect(new URL(root.querySelector("a")!.href).pathname).toBe(
        `/invite/${code}`,
      );
      expect(
        inviteCodes(href, { appOrigins: ["https://app.zrzur.com"] }),
      ).toEqual([code]);
    },
  );

  it.each([
    [`https://zrzur.cc/b/${BOT}`, ""],
    [`https://zrzur.cc/b/${BOT}?permissions=8`, "8"],
    [`https://app.zrzur.com/bot/${BOT}?permissions=3`, "3"],
  ])("%s shows the bot card", (href, permissions) => {
    const root = setup(href);
    const card = root.querySelector('[data-card="bot"]');
    expect(card?.getAttribute("data-id")).toBe(BOT);
    expect(card?.getAttribute("data-permissions")).toBe(permissions);
  });

  it.each(["https://zrzur.cc", "https://app.zrzur.com"])(
    "%s: a channel this person has shows its name and opens in the app",
    (origin) => {
      const path = `/server/${room.serverId}/channel/01MAND55N06J1KG6KB0PH630F4`;
      const a = setup(origin + path).querySelector("a")!;
      expect(a.textContent).toBe("Lounge");
      expect(a.target).toBe("");
      expect(new URL(a.href).origin).toBe(window.location.origin);
      expect(new URL(a.href).pathname.endsWith(path)).toBe(true);
    },
  );

  it("an event link alone shows the event card", () => {
    const S = "01M8MVRMH9RT1VYRA90QW8C773";
    const E = "01M8MVRMH9RT1VYRA90QW8C774";
    const card = setup(
      `https://app.zrzur.com/server/${S}/events/${E}`,
    ).querySelector('[data-card="event"]');
    expect(card?.getAttribute("data-server")).toBe(S);
    expect(card?.getAttribute("data-id")).toBe(E);
  });

  it("inside text, the link opens the invite in the app, without a warning", () => {
    const root = setup("https://zrzur.cc/Dm8w7T5p", "join us");
    expect(root.querySelector("[data-card]")).toBeNull();
    const a = root.querySelector("a")!;
    expect(new URL(a.href).pathname).toBe("/invite/Dm8w7T5p");
    expect(new URL(a.href).origin).toBe(location.origin);
    // jsdom does not navigate
    root.addEventListener("click", (event) => event.preventDefault());
    a.click();
    expect(openModal).not.toHaveBeenCalled();
  });

  it("inside text, a bot link opens the bot in the app with its permissions", () => {
    const root = setup(`https://zrzur.cc/b/${BOT}?permissions=8`, "add it");
    const a = root.querySelector("a")!;
    const url = new URL(a.href);
    expect(url.pathname).toBe(`/bot/${BOT}`);
    expect(url.search).toBe("?permissions=8");
  });

  it("outside a chat message (a description, a bio) the link stays a link", () => {
    for (const href of [
      "https://zrzur.cc/zrzur",
      `https://zrzur.cc/b/${BOT}`,
    ]) {
      const root = setup(href, href, undefined, null);
      expect(root.querySelector("[data-card]")).toBeNull();
      const a = root.querySelector("a")!;
      expect(a.textContent).toBe(href);
      expect(new URL(a.href).origin).toBe(location.origin);
      root.addEventListener("click", (event) => event.preventDefault());
      a.click();
      expect(openModal).not.toHaveBeenCalled();
      dispose?.();
    }
  });

  it("in a message with more than the link (a sentence, a list) it stays a link", () => {
    for (const content of [
      "join us: https://zrzur.cc/zrzur",
      "- This server: https://zrzur.cc/zrzur",
    ]) {
      const href = "https://zrzur.cc/zrzur";
      const root = setup(href, href, undefined, content);
      expect(root.querySelector("[data-card]")).toBeNull();
      expect(new URL(root.querySelector("a")!.href).pathname).toBe(
        "/invite/zrzur",
      );
      dispose?.();
    }
  });

  it("a message that is only the link keeps the link too", () => {
    const href = "https://zrzur.cc/zrzur";
    const root = setup(href, href, undefined, `\n ${href} \n`);
    expect(root.querySelector("[data-card]")).toBeNull();
    expect(inviteCodes(`\n ${href} \n`)).toEqual(["zrzur"]);
  });

  it("a disabled link (an edit preview) shows no card", () => {
    const root = setup("https://zrzur.cc/Dm8w7T5p", undefined, true);
    expect(root.querySelector("[data-card]")).toBeNull();
    expect(root.textContent).toBe("https://zrzur.cc/Dm8w7T5p");
  });

  it.each([
    "https://zrzur.cc.evil.com/Dm8w7T5p",
    "https://zrzur.cc/Dm8w7T5p/extra",
    "https://zrzur.cc/b/not-a-bot",
  ])("%s stays an external link behind the warning", (href) => {
    const root = setup(href);
    expect(root.querySelector("[data-card]")).toBeNull();
    const a = root.querySelector("a")!;
    a.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
    expect(openModal).toHaveBeenCalledWith(
      expect.objectContaining({ type: "link_warning" }),
    );
  });
});

describe("RenderAnchor with watch links (proposal 0041)", () => {
  afterEach(() => {
    watch.on = false;
    watch.open.mockClear();
  });

  it("opens a YouTube link beside the chat once it is turned on", async () => {
    const { browseFromPath } = await import("@revolt/state/stores/browsePlace");
    watch.on = true;
    const root = setup("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    root
      .querySelector("a")!
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
      );
    expect(watch.open).toHaveBeenCalledTimes(1);
    expect(browseFromPath(watch.open.mock.calls[0][0] as string)).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
    expect(openModal).not.toHaveBeenCalled();
  });

  it("opens another site beside too, after the link warning", async () => {
    const { browseFromPath } = await import("@revolt/state/stores/browsePlace");
    watch.on = true;
    const other = setup("https://example.com/shop");
    other
      .querySelector("a")!
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
      );
    // not opened yet: the warning first, and its Continue opens it beside
    expect(watch.open).not.toHaveBeenCalled();
    const warning = openModal.mock.calls.at(-1)![0] as {
      type: string;
      beside?: () => void;
    };
    expect(warning.type).toBe("link_warning");
    warning.beside!();
    expect(browseFromPath(watch.open.mock.calls[0][0] as string)).toBe(
      "https://example.com/shop",
    );
  });

  it("leaves links as they were while it is off", () => {
    watch.on = false;
    watch.on = false;
    const off = setup("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    off
      .querySelector("a")!
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
      );
    expect(watch.open).not.toHaveBeenCalled();
  });

  it("warns when the text names another site than the link goes to", () => {
    watch.on = true;
    const root = setup(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "bank.example/login",
      false,
      "  see bank.example/login\n",
    );
    root
      .querySelector("a")!
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
      );
    expect(watch.open).not.toHaveBeenCalled();
    expect(openModal).toHaveBeenCalledWith(
      expect.objectContaining({ type: "link_warning" }),
    );
  });
});

describe("namesOtherSite", () => {
  it("tells a masked link from plain text and the same site", async () => {
    const { namesOtherSite } = await import("./anchors");
    const yt = new URL("https://www.youtube.com/watch?v=x");
    expect(namesOtherSite("bank.example", yt)).toBe(true);
    expect(namesOtherSite("https://evil.example/watch", yt)).toBe(true);
    expect(namesOtherSite("youtube.com/watch?v=x", yt)).toBe(false);
    expect(namesOtherSite("https://WWW.YouTube.com/", yt)).toBe(false);
    expect(namesOtherSite("watch this", yt)).toBe(false);
    expect(namesOtherSite("Rick", yt)).toBe(false);
  });
});

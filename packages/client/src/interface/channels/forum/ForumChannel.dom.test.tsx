import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX, createSignal, splitProps } from "solid-js";
import { render } from "solid-js/web";
import { ulid } from "ulid";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The page of a forum: pages of posts from the server, what lies on each
// post, and a server that does not know the pages yet.

const go = vi.fn();
const [list, setList] = createSignal<unknown[]>([]);
const client = {
  channels: { toList: () => list(), get: () => undefined },
  channelUnreads: { loaded: false, get: () => undefined },
  user: { id: "ME" },
};

vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/common", () => ({
  useDevice: () => ({ layout: () => "desktop" }),
}));
vi.mock("@revolt/i18n", () => ({
  useTime: () => () => ({ fromNow: () => "a while ago" }),
}));
vi.mock("@revolt/markdown", () => ({
  renderSimpleMarkdown: (text: string) => <>{text}</>,
}));
vi.mock("@revolt/markdown/emoji", () => ({
  Emoji: (props: { emoji: string }) => <b>{props.emoji}</b>,
}));
vi.mock("@revolt/markdown/users", () => ({
  useUser: () => () => ({ username: "Starter" }),
}));
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal: vi.fn(), showError: vi.fn() }),
}));
vi.mock("@revolt/modal/modals/ForumTag", () => ({
  Tag: (props: object) => <button {...props} />,
}));
vi.mock("@revolt/routing", () => ({ useNavigate: () => go }));
vi.mock("@revolt/state", () => ({
  useState: () => ({ notifications: { isMuted: () => false } }),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <i data-icon={props.name} />,
}));
const press = vi.hoisted(() => ({
  button: undefined as unknown as (p: Record<string, unknown>) => JSX.Element,
}));
press.button = (props) => {
  const [local, rest] = splitProps(props, [
    "children",
    "onPress",
    "isDisabled",
    "variant",
    "size",
  ]);
  return (
    <button
      {...(rest as object)}
      disabled={!!local.isDisabled}
      onClick={() => (local.onPress as () => void)?.()}
    >
      {local.children as JSX.Element}
    </button>
  );
};
vi.mock("@revolt/ui", () => ({
  Button: (p: Record<string, unknown>) => press.button(p),
  Header: (p: { children?: JSX.Element }) => <header>{p.children}</header>,
}));
vi.mock("@revolt/ui/components/design", () => ({
  Avatar: () => <span />,
  IconButton: (p: Record<string, unknown>) => press.button(p),
}));
vi.mock("@revolt/ui/components/features/legacy", () => ({
  Username: (p: { username?: string }) => <span>{p.username}</span>,
}));
vi.mock("@revolt/app/menus/ChannelContextMenu", () => ({
  ChannelContextMenu: () => <div />,
}));
vi.mock("@revolt/app/menus/ContextMenu", () => ({
  ContextMenu: () => <div />,
  ContextMenuButton: () => <div />,
}));
vi.mock("@revolt/app/interface/channels/threadAccess", () => ({
  startAccess: () => "allowed",
}));
vi.mock("../ChannelHeader", () => ({ ChannelHeader: () => <div /> }));
vi.mock("../text/SearchBox", () => ({
  SearchField: (props: object) => <label {...props} />,
}));
vi.mock("./unread", () => ({
  forumSeen: () => undefined,
  isPostUnread: () => false,
  postsOf: () => [],
}));

import { ForumChannel } from "./ForumChannel";
import { pagesKnown } from "./posts";

(globalThis as Record<string, unknown>).floating = () => {};

const at = (ms: number) => ulid(ms);
const post = (id: string, name: string, thread: object = {}) => ({
  id,
  name,
  parentId: "F",
  serverId: "S",
  thread: {
    archived: false,
    locked: false,
    pinned: false,
    tags: [],
    messageCount: 1,
    ownerId: "U",
    ...thread,
  },
});
const old = post(at(1_000), "An old question");
const crash = post(at(9_000), "Crash on start", { tags: ["bug"] });
const rules = post(at(500), "Read me first", { pinned: true });

const message = (channel: string, change: object = {}) => ({
  id: at(9_500),
  channelId: channel,
  content: "It closes at once\nevery time",
  username: "Adam",
  reactions: new Map([
    ["🦜", new Set(["a"])],
    ["👍", new Set(["a", "b"])],
  ]),
  attachments: [
    {
      metadata: { type: "Image" },
      isSpoiler: false,
      previewUrl: "https://f/1",
    },
  ],
  ...change,
});

let dispose: (() => void) | undefined;
let root: HTMLDivElement;
let fetchPosts: ReturnType<typeof vi.fn>;
let fetchThreads: ReturnType<typeof vi.fn>;

function show() {
  const channel = {
    id: "F",
    serverId: "S",
    isForum: true,
    forum: {
      tags: [
        { id: "bug", name: "Bug" },
        { id: "idea", name: "Idea" },
      ],
      requireTag: false,
    },
    havePermission: () => true,
    fetchPosts,
    fetchThreads,
  };
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ForumChannel channel={channel as never} />
      </I18nProvider>
    ),
    root,
  );
}
const settle = () => vi.advanceTimersByTimeAsync(300);
const button = (text: string) =>
  [...root.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(text),
  )!;
const names = () =>
  [old, crash, rules]
    .map((p) => [root.textContent!.indexOf(p.name), p.name] as const)
    .filter(([place]) => place >= 0)
    .sort((a, b) => a[0] - b[0])
    .map(([, name]) => name);

beforeEach(() => {
  vi.useFakeTimers();
  root = document.createElement("div");
  document.body.append(root);
  i18n.loadAndActivate({ locale: "en", messages: {} });
  setList([old, crash, rules]);
  fetchThreads = vi.fn(async () => []);
  fetchPosts = vi.fn(async ({ before }: { before?: string }) =>
    before
      ? { posts: [old], firstMessages: [], next: undefined }
      : {
          posts: [rules, crash],
          firstMessages: [message(crash.id)],
          next: crash.id,
        },
  );
});
afterEach(() => {
  dispose?.();
  root.remove();
  vi.useRealTimers();
});

describe("a forum", () => {
  it("shows pinned posts first, and older ones once they are loaded", async () => {
    show();
    await settle();
    expect(names()).toEqual([rules.name, crash.name]);
    button("Load more").click();
    await settle();
    expect(fetchPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ before: crash.id }),
    );
    expect(names()).toEqual([rules.name, crash.name, old.name]);
    expect(button("Load more")).toBeUndefined();
  });

  it("shows who wrote, the first line, the picture and the top reaction", async () => {
    show();
    await settle();
    const card = button(crash.name);
    expect(card.textContent).toContain("Adam");
    expect(card.textContent).toContain("It closes at once every time");
    expect(card.querySelector("img")?.getAttribute("src")).toBe("https://f/1");
    expect(card.querySelector("b")?.textContent).toBe("👍");
    card.click();
    expect(go).toHaveBeenCalledWith(`/server/S/channel/${crash.id}`);
  });

  it("covers what is hidden: a spoiler has no picture, a blocked person no words", async () => {
    fetchPosts = vi.fn(async () => ({
      posts: [rules, crash],
      firstMessages: [
        message(crash.id, { author: { relationship: "Blocked" } }),
        message(rules.id, {
          attachments: [
            { metadata: { type: "Image" }, isSpoiler: true, previewUrl: "x" },
          ],
        }),
      ],
    }));
    show();
    await settle();
    expect(root.querySelector("img")).toBeNull();
    expect(button(crash.name).textContent).not.toContain("It closes");
  });

  it("asks the server for several tags and for words, once typing rests", async () => {
    show();
    await settle();
    button("Bug").click();
    button("Idea").click();
    await settle();
    expect(fetchPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ tags: ["bug", "idea"] }),
    );
    const before = fetchPosts.mock.calls.length;
    const input = root.querySelector("input")!;
    for (const words of ["c", "cr", "crash"]) {
      input.value = words;
      input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
    await settle();
    expect(fetchPosts.mock.calls.length).toBe(before + 1);
    expect(fetchPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "crash" }),
    );
    expect(names()).toEqual([crash.name]);
  });

  it("falls back to the list of threads on a server before 27.1", async () => {
    fetchPosts = vi.fn(async () => {
      throw Object.assign(new Error("no"), { status: 404 });
    });
    show();
    await settle();
    expect(fetchThreads).toHaveBeenCalledWith({ archived: false, limit: 100 });
    expect(pagesKnown()).toBe(false);
    expect(names()).toEqual([rules.name, crash.name, old.name]);
    expect(button(crash.name).textContent).toContain("Starter");
  });

  it("offers another try when loading failed", async () => {
    fetchPosts = vi.fn(async () => {
      throw Object.assign(new Error("away"), { status: 502 });
    });
    show();
    await settle();
    expect(root.textContent).toContain("Posts couldn't be loaded.");
    expect(button("Try again")).toBeTruthy();
  });
});

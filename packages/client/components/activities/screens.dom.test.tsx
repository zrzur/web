import { type JSX, createSignal, For } from "solid-js";
import { render } from "solid-js/web";

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  client: undefined as unknown,
  loads: [] as string[],
}));
vi.mock("@revolt/client", () => ({ useClient: () => () => h.client }));
vi.mock("@revolt/routing", () => ({
  Navigate: (p: { href: string }) => <i data-to={p.href} />,
}));
vi.mock("./Root", () => {
  h.loads.push("root");
  return { default: () => <b data-root /> };
});
vi.mock("./MessageCard", () => {
  h.loads.push("card");
  return { default: () => <b data-card /> };
});
vi.mock("./Places", () => {
  h.loads.push("places");
  const Part = () => <b data-place />;
  return {
    CallActivity: Part,
    ActivityCallButton: Part,
    ActivityPanelButton: Part,
    ChatActivity: Part,
    ChatActivityButton: Part,
    ChannelActivityLine: Part,
  };
});
// @solid-aria does not load outside a bundler
vi.mock("@solid-aria/button", () => ({}));
vi.mock("solid-forms", () => ({}));
vi.mock("../modal/modals/forwardTargets", () => ({}));
vi.mock("@revolt/ui/components/design/Button", () => ({ Button: () => null }));
vi.mock("@revolt/ui/components/design/TextField", () => ({
  TextField: () => null,
}));
vi.mock("@revolt/ui/components/design/Toggle", () => ({ Toggle: () => null }));
vi.mock("./Shelf", () => ({ Shelf: () => null }));
vi.mock("./parts", () => ({}));
vi.mock("@revolt/app/interface/channels/conversationName", () => ({}));
vi.mock("@revolt/app/interface/channels/threadAccess", () => ({}));
vi.mock("@revolt/ui/components/design/Avatar", () => ({ Avatar: () => null }));
// the box alone: words, and its buttons
vi.mock("@revolt/ui/components/design/Dialog", () => ({
  Dialog: (p: {
    title?: JSX.Element;
    children?: JSX.Element;
    actions?: {
      text: JSX.Element;
      isDisabled?: boolean;
      onClick?: () => void | boolean;
    }[];
  }) => (
    <section>
      <h2>{p.title}</h2>
      {p.children}
      <For each={p.actions}>
        {(a) => (
          <button
            data-action
            disabled={a.isDisabled}
            onClick={() => a.onClick?.()}
          >
            {a.text}
          </button>
        )}
      </For>
    </section>
  ),
}));

import * as Gate from ".";

const VOICE = {
  id: "R",
  serverId: "S",
  type: "TextChannel",
  isVoiceRoom: true,
};
const CHAT = {
  id: "C",
  serverId: "S",
  type: "TextChannel",
  isVoiceRoom: false,
};
const client = (features: object | undefined) => ({
  user: { id: "me", displayName: "Ann" },
  configuration: features && { features },
  channels: new Map(),
  api: { baseURL: "https://api.example" },
});
let stop: () => void = () => undefined;
function show(ui: () => JSX.Element) {
  document.body.innerHTML = "<div id=root></div>";
  stop = render(
    () => <I18nProvider i18n={i18n}>{ui()}</I18nProvider>,
    document.getElementById("root")!,
  );
  return document.getElementById("root")!;
}
const settle = () => new Promise((done) => setTimeout(done, 60));
beforeEach(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
afterEach(() => stop());

const link = `${location.origin}/activities/01JZZZZZZZZZZZZZZZZZZZZZZZ`;
const Everything = () => (
  <>
    <Gate.Activities />
    <Gate.ActivityInCall channel={VOICE as never} />
    <Gate.ActivityButton channel={VOICE as never} size="sm" iconSize={20} />
    <Gate.ActivityInPanel channel={VOICE as never} class="" />
    <Gate.ActivityInChat channel={CHAT as never} />
    <Gate.ActivityChatButton channel={CHAT as never} />
    <Gate.ActivityInList channel={VOICE as never} />
    <Gate.ActivityCard message={{ content: link, channelId: "C" } as never} />
  </>
);

describe("while the server has activities off", () => {
  it.each([
    ["does not know them", {}],
    ["says off", { room_activities: false, room_apps: false }],
    ["says something else than true", { room_activities: 1, room_apps: "yes" }],
    ["has not answered", undefined],
    ["has only the one for chats", { room_activity_chats: true }],
  ])("draws and loads nothing: it %s", async (_, features) => {
    h.client = client(features);
    const root = show(Everything);
    await settle();
    expect(root.innerHTML.replace(/<!---->/g, "")).toBe("");
    expect(h.loads).toEqual([]);
  });

  it("sends a link to an activity home", () => {
    h.client = client({});
    expect(
      show(Gate.ActivityLinkPage).querySelector("[data-to='/app']"),
    ).not.toBeNull();
  });

  it("shows rooms only where chats are off", async () => {
    h.client = client({ room_activities: true });
    const root = show(Everything);
    // call, its button, voice card, channel list
    await vi.waitFor(
      () => expect(root.querySelectorAll("[data-place]")).toHaveLength(4),
      5000,
    );
    await settle();
    expect(root.querySelectorAll("[data-place]")).toHaveLength(4);
    expect(root.querySelector("[data-root]")).not.toBeNull();
  }, 10_000);
});

describe("the box before an address is opened", () => {
  it("names the whole address, waits a moment, and answers once", async () => {
    const { ActivityModal } = await import("./ActivityModal");
    h.client = client({
      room_activities: true,
      autumn: { url: "https://files.example" },
      january: { url: "https://proxy.example" },
    });
    const reply = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const [shown] = createSignal(true);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const root = show(() => (
      <ActivityModal
        {...{ type: "activity" }}
        view={{ view: "link", url: "https://game.example/path?q=1" }}
        reply={reply}
        show={shown()}
        onClose={() => undefined}
      />
    ));
    expect(root.textContent).toContain("game.example");
    const main = () =>
      [...root.querySelectorAll<HTMLElement>("[data-action]")].at(-1)!;
    // a press meant for the page does not land on the box
    main().click();
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    main().click();
    main().click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][2]).toContain("noopener");
    expect(reply).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  }, 150_000);
});

describe("the server's settings", () => {
  it("bring the activities when they arrive after the screen", async () => {
    const [configured, setConfigured] = createSignal(false);
    const late = { ...client(undefined), configured };
    h.client = late;
    const root = show(() => <Gate.ActivityInCall channel={VOICE as never} />);
    await settle();
    expect(root.querySelector("[data-place]")).toBeNull();
    (late as { configuration?: unknown }).configuration = {
      features: { room_activities: true },
    };
    setConfigured(true);
    await vi.waitFor(() =>
      expect(root.querySelector("[data-place]")).not.toBeNull(),
    );
  });

  it("and the person after them", async () => {
    const [ready, setReady] = createSignal(false);
    const late = {
      ...client({ room_activities: true }),
      user: undefined as unknown,
      ready,
    };
    h.client = late;
    const root = show(() => <Gate.Activities />);
    await settle();
    expect(root.querySelector("[data-root]")).toBeNull();
    late.user = { id: "ME" };
    setReady(true);
    await vi.waitFor(() =>
      expect(root.querySelector("[data-root]")).not.toBeNull(),
    );
  });

  it("a link stays open until they are there", async () => {
    const [configured, setConfigured] = createSignal(false);
    h.client = { ...client(undefined), configured };
    const root = show(() => <Gate.ActivityLinkPage />);
    await settle();
    expect(root.querySelector("[data-to]")).toBeNull();
    setConfigured(true);
    await settle();
    expect(root.querySelector("[data-to]")).not.toBeNull();
  });
});

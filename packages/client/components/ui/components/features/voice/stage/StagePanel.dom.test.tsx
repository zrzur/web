import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { ReactiveMap } from "@solid-primitives/map";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/components/features/profiles/AvatarDecoration", () => ({
  AvatarDecoration: (props: { children?: unknown }) => props.children,
}));
vi.mock("@revolt/ui/components/features/voice/VoiceName", () => ({
  VoiceName: (props: { name?: string }) => props.name,
}));
vi.mock("@revolt/ui/components/design", () => ({
  Button: (props: {
    children?: unknown;
    onPress?: () => void;
    isDisabled?: boolean;
    type?: "submit";
    [data: `data-${string}`]: unknown;
  }) => (
    <button
      type={props.type ?? "button"}
      data-stage-action={props["data-stage-action"] as string}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children as string}
    </button>
  ),
  Avatar: () => <span />,
  TextField: (props: {
    value?: string;
    onInput?: (event: { currentTarget: { value: string } }) => void;
  }) => (
    <input
      data-topic-field
      value={props.value ?? ""}
      onInput={(event) =>
        props.onInput?.({ currentTarget: event.currentTarget })
      }
    />
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/markdown/users", () => ({
  useUsers: (ids: () => string[]) => () =>
    ids().map((id) => ({ username: `name-${id}` })),
}));
// members' ranks on the fake server (lower is higher up)
const ranks = new Map<string, number>();
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    user: { id: "me" },
    serverMembers: {
      getByKey: ({ user }: { user: string }) =>
        ranks.has(user) ? { ranking: ranks.get(user) } : undefined,
    },
  }),
}));
vi.mock("@revolt/i18n", () => ({
  useError: () => (err: unknown) => `plain: ${String(err)}`,
}));

// the stage the panel shows is the fake channel's, and its requests go to
// the fake channel, which plays the server
const stages = new Map<
  string,
  { state: () => unknown; set: (state: unknown) => unknown }
>();
vi.mock("@revolt/rtc/voiceExtrasStore", () => {
  type Fake = Record<string, (...args: unknown[]) => Promise<unknown>>;
  const call =
    (name: string) =>
    (_client: unknown, channel: Fake, ...args: unknown[]) =>
      channel[name](...args);
  return {
    stageOf: (id: string) => stages.get(id),
    ...Object.fromEntries(
      [
        "editStage",
        "endStage",
        "inviteToSpeak",
        "lowerHand",
        "moveToAudience",
        "raiseHand",
      ].map((name) => [name, call(name)]),
    ),
  };
});

import StagePanel from "./StagePanel";

type State = { topic?: string; speakers: string[]; hands: string[] };

function fakeChannel(
  moderator: boolean,
  permissions = ["MuteMembers", "MoveMembers"],
) {
  const [stage, setStage] = createSignal<State>({ speakers: [], hands: [] });
  const participants = new ReactiveMap<string, unknown>([
    ["me", {}],
    ["host", {}],
    ["asker", {}],
  ]);
  stages.set("stage-1", {
    state: stage,
    set: (next) => setStage(next as State),
  });
  const channel = {
    id: "stage-1",
    stage,
    voiceParticipants: participants,
    server: { id: "server-1", ownerId: "owner" },
    havePermission: (name: string) => moderator && permissions.includes(name),
    raiseHand: vi.fn(async () =>
      setStage((s) => ({ ...s, hands: [...s.hands, "me"] })),
    ),
    lowerHand: vi.fn(async (id = "me") =>
      setStage((s) => ({ ...s, hands: s.hands.filter((h) => h !== id) })),
    ),
    inviteToSpeak: vi.fn(async (id: string) =>
      setStage((s) => ({
        ...s,
        speakers: [...s.speakers, id === "@me" ? "me" : id],
        hands: s.hands.filter((h) => h !== id),
      })),
    ),
    moveToAudience: vi.fn(async (id = "me") =>
      setStage((s) => ({ ...s, speakers: s.speakers.filter((x) => x !== id) })),
    ),
    editStage: vi.fn(async (topic?: string) =>
      setStage((s) => ({ ...s, topic })),
    ),
    endStage: vi.fn(async () => setStage({ speakers: [], hands: [] })),
  };
  return { channel, setStage };
}

let dispose: (() => void) | undefined;
function mount(channel: unknown) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <StagePanel channel={channel as never} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const action = (name: string) =>
  document.querySelector<HTMLButtonElement>(`[data-stage-action="${name}"]`);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  ranks.clear();
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
});
afterEach(() => dispose?.());

describe("stage panel, audience", () => {
  it("raises and lowers a hand, and has no moderator buttons", async () => {
    const { channel } = fakeChannel(false);
    mount(channel);
    expect(action("speak")).toBeNull();
    expect(action("end")).toBeNull();
    expect(document.body.textContent).toContain("No topic yet");
    expect(document.body.textContent).toContain("Listening: 3");

    action("raise-hand")!.click();
    await flush();
    expect(channel.raiseHand).toHaveBeenCalledOnce();
    expect(action("raise-hand")).toBeNull();

    action("lower-hand")!.click();
    await flush();
    expect(channel.lowerHand).toHaveBeenCalledOnce();
    expect(action("raise-hand")).not.toBeNull();
  });

  it("shows a failed action in plain words in the panel", async () => {
    const { channel } = fakeChannel(false);
    channel.raiseHand.mockRejectedValueOnce("NotConnected");
    mount(channel);
    action("raise-hand")!.click();
    await flush();
    expect(document.querySelector('[role="alert"]')!.textContent).toBe(
      "plain: NotConnected",
    );
  });
});

describe("stage panel, moderator", () => {
  it("takes the floor with Speak, not by raising a hand", async () => {
    const { channel } = fakeChannel(true);
    mount(channel);
    expect(action("raise-hand")).toBeNull();
    action("speak")!.click();
    await flush();
    expect(channel.inviteToSpeak).toHaveBeenCalledWith("@me");
    expect(action("stop-speaking")).not.toBeNull();
  });

  it("invites a raised hand to speak", async () => {
    const { channel, setStage } = fakeChannel(true);
    setStage({ speakers: ["host"], hands: ["asker"] });
    mount(channel);
    const hand = document.querySelector('[data-stage-hand="asker"]')!;
    expect(hand.textContent).toContain("name-asker");
    (
      [...hand.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Give the floor"),
      ) as HTMLButtonElement
    ).click();
    await flush();
    expect(channel.inviteToSpeak).toHaveBeenCalledWith("asker");
    expect(document.querySelector('[data-stage-hand="asker"]')).toBeNull();
    expect(
      document.querySelector('[data-stage-speaker="asker"]'),
    ).not.toBeNull();
  });

  it("offers no button the server would refuse for a higher rank", () => {
    const { channel, setStage } = fakeChannel(true);
    ranks.set("me", 5);
    ranks.set("host", 1); // above me
    ranks.set("asker", 2); // above me too
    setStage({ speakers: ["host"], hands: ["asker"] });
    mount(channel);
    // still shown, so the moderator sees who asks and who speaks
    const hand = document.querySelector('[data-stage-hand="asker"]')!;
    expect(hand.textContent).toContain("name-asker");
    expect(hand.querySelectorAll("button")).toHaveLength(0);
    const speaker = document.querySelector('[data-stage-speaker="host"]')!;
    expect(speaker.querySelectorAll("button")).toHaveLength(0);
  });

  it("acts on a lower rank", () => {
    const { channel, setStage } = fakeChannel(true);
    ranks.set("me", 1);
    ranks.set("asker", 4);
    setStage({ speakers: [], hands: ["asker"] });
    mount(channel);
    const hand = document.querySelector('[data-stage-hand="asker"]')!;
    expect(hand.querySelectorAll("button")).toHaveLength(2);
  });

  it("has no Close the stage without Move Members", () => {
    // closing takes everyone out of the call: the server wants both
    const { channel } = fakeChannel(true, ["MuteMembers"]);
    mount(channel);
    expect(action("end")).toBeNull();
    expect(action("speak")).not.toBeNull();
  });

  it("sets the topic in place: a click on it, Enter saves", async () => {
    const { channel } = fakeChannel(true);
    mount(channel);
    // no pencil: the topic itself opens
    expect(document.body.textContent).not.toContain("Edit topic");
    document
      .querySelector<HTMLButtonElement>("[data-stage-topic-edit]")!
      .click();
    const field = document.querySelector<HTMLInputElement>(
      "[data-stage-topic-input]",
    )!;
    field.value = "Launch Q&A";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flush();
    expect(channel.editStage).toHaveBeenCalledWith("Launch Q&A");
    expect(document.querySelector("[data-stage-topic]")!.textContent).toBe(
      "Launch Q&A",
    );
  });

  it("Escape leaves the topic as it was", async () => {
    const { channel } = fakeChannel(true);
    mount(channel);
    document
      .querySelector<HTMLButtonElement>("[data-stage-topic-edit]")!
      .click();
    const field = document.querySelector<HTMLInputElement>(
      "[data-stage-topic-input]",
    )!;
    field.value = "Something else";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await flush();
    expect(channel.editStage).not.toHaveBeenCalled();
    expect(document.querySelector("[data-stage-topic-input]")).toBe(null);
  });

  it("gives listeners the topic as plain text", () => {
    const { channel } = fakeChannel(false);
    mount(channel);
    expect(document.querySelector("[data-stage-topic-edit]")).toBe(null);
  });

  it("asks once more before ending the stage", async () => {
    const { channel } = fakeChannel(true);
    mount(channel);
    action("end")!.click();
    expect(channel.endStage).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Everyone leaves the stage.");
    action("end-confirm")!.click();
    await flush();
    expect(channel.endStage).toHaveBeenCalledOnce();
  });

  it("speaks and steps down again", async () => {
    const { channel } = fakeChannel(true);
    mount(channel);
    action("speak")!.click();
    await flush();
    expect(channel.inviteToSpeak).toHaveBeenCalledWith("@me");
    expect(action("speak")).toBeNull();
    action("stop-speaking")!.click();
    await flush();
    expect(channel.moveToAudience).toHaveBeenCalledOnce();
  });
});

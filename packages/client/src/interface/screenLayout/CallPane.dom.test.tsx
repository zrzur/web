// Owner, 2026-12-13: streamers keep Zrzur on a tall screen beside the game.
// The call part shows the call you are in and its controls, like the
// overlay's voice widget; outside a call it says how to fill it.
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

type FakeChannel = {
  id: string;
  name: string;
  serverId?: string;
  server?: { name: string };
};

const [channel, setChannel] = createSignal<FakeChannel | undefined>();
const [state, setState] = createSignal("CONNECTING");
const [unmuted, setUnmuted] = createSignal(true);
const [deafen, setDeafen] = createSignal(false);
const voice = vi.hoisted(() => ({
  toggleMute: vi.fn(),
  toggleDeafen: vi.fn(),
  disconnect: vi.fn(),
}));
const navigate = vi.hoisted(() => vi.fn());

vi.mock("@revolt/rtc", () => ({
  useVoice: () => ({
    channel,
    state,
    unmuted,
    deafen,
    speakingPermission: true,
    ...voice,
  }),
}));
vi.mock("@solidjs/router", () => ({ useNavigate: () => navigate }));
const [streamer, setStreamer] = createSignal(false);
vi.mock("@revolt/state", () => ({
  useState: () => ({
    settings: {
      get streamerMode() {
        return streamer();
      },
      set streamerMode(value: boolean) {
        setStreamer(value);
      },
    },
  }),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <i data-icon={props.name} />,
}));
// the people come from LiveKit, only once connected
vi.mock("./CallPeople", () => ({
  default: () => <ul data-call-people />,
}));

import { CallPane } from "./CallPane";

let dispose: (() => void) | undefined;
const $ = (selector: string) =>
  document.querySelector(selector) as HTMLElement | null;
const button = (label: string) =>
  document.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;

function mount() {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <CallPane />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  setChannel(undefined);
  setState("CONNECTING");
  setUnmuted(true);
  setDeafen(false);
  vi.clearAllMocks();
});
afterEach(() => dispose?.());

it("outside a call, says how the part fills", () => {
  mount();
  expect($("[data-call-part='none']")?.textContent).toContain(
    "You are not in a call",
  );
  expect(button("Mute")).toBeNull();
});

it("in a call: its name, the server, and the controls work", () => {
  setChannel({
    id: "c1",
    name: "Voice",
    serverId: "s1",
    server: { name: "Maher test server" },
  });
  setState("CONNECTED");
  mount();
  expect($("[data-call-part]")?.textContent).toContain("Voice");
  expect($("[data-call-part]")?.textContent).toContain("Maher test server");
  button("Mute").click();
  button("Deafen").click();
  button("Leave the call").click();
  expect(voice.toggleMute).toHaveBeenCalledOnce();
  expect(voice.toggleDeafen).toHaveBeenCalledOnce();
  expect(voice.disconnect).toHaveBeenCalledOnce();
  // the room's name goes to the call
  ($("[data-call-part] button[title='Go to the call']") as HTMLElement).click();
  expect(navigate).toHaveBeenCalledWith("/server/s1/channel/c1");
});

it("the people show only once connected", async () => {
  setChannel({ id: "c1", name: "Voice" });
  mount();
  expect($("[data-call-part]")?.textContent).toContain("Connecting");
  expect($("[data-call-people]")).toBeNull();
  setState("CONNECTED");
  await vi.waitFor(() => expect($("[data-call-people]")).not.toBeNull());
});

it("muted and deafened show as such, with the other word on the button", () => {
  setChannel({ id: "c1", name: "Voice" });
  setState("CONNECTED");
  setUnmuted(false);
  setDeafen(true);
  mount();
  const unmute = button("Unmute");
  const undeafen = button("Undeafen");
  expect(unmute.getAttribute("aria-pressed")).toBe("true");
  expect(undeafen.getAttribute("aria-pressed")).toBe("true");
  expect(unmute.querySelector("[data-icon='microphone-slash']")).not.toBeNull();
  expect(
    undeafen.querySelector("[data-icon='headphones-slash']"),
  ).not.toBeNull();
});

it("a direct call goes to its conversation", () => {
  setChannel({ id: "d1", name: "friend_test" });
  setState("CONNECTED");
  mount();
  ($("[data-call-part] button[title='Go to the call']") as HTMLElement).click();
  expect(navigate).toHaveBeenCalledWith("/channel/d1");
});

it("streamer mode switches from the call part", () => {
  setStreamer(false);
  setChannel({ id: "c", name: "Voice", serverId: "s", server: { name: "S" } });
  setState("CONNECTED");
  mount();
  const toggle = button("Streamer mode");
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  toggle.click();
  expect(streamer()).toBe(true);
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(toggle.querySelector("[data-icon]")?.getAttribute("data-icon")).toBe(
    "eye-slash",
  );
  toggle.click();
  expect(streamer()).toBe(false);
});

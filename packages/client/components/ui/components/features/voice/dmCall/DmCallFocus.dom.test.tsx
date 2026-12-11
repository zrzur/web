// Owner, 2026-11-29: in a direct message or group call the other person's
// shared screen stayed a small tile; a click did nothing. It now works as in
// a server voice room: the screen shows large, the people move to a strip
// under it (hidden or shown by one button).
// Later the same day: a shared screen came out as one of three equal tiles
// side by side (small, so blurry), and the Full screen button was there
// with nothing to show. The other person's screen now shows large as soon
// as it is shared, and Full screen is offered only while a screen is.
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { ReactiveMap } from "@solid-primitives/map";
import { type JSX, createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeTrack = {
  source: string;
  participant: { identity: string; sid: string; isLocal: boolean };
};

const call = vi.hoisted(() => ({}) as Record<string, unknown>);

vi.mock("solid-livekit-components", async () => {
  const { createContext, useContext, For } = await import("solid-js");
  const TrackContext = createContext<FakeTrack>();
  return {
    RoomContext: {
      Provider: (props: { children: JSX.Element }) => <>{props.children}</>,
    },
    TrackLoop: (props: {
      tracks: () => FakeTrack[];
      children: () => JSX.Element;
    }) => (
      <For each={props.tracks()}>
        {(track) => (
          <TrackContext.Provider value={track}>
            {props.children()}
          </TrackContext.Provider>
        )}
      </For>
    ),
    useTrackRefContext: () => useContext(TrackContext)!,
    useEnsureParticipant: () => useContext(TrackContext)!.participant,
    // every camera is off: people show as their face
    useIsMuted: () => () => true,
    useMediaDeviceSelect: () => ({
      devices: () => [],
      activeDeviceId: () => "",
    }),
  };
});
vi.mock("livekit-client", () => ({
  Track: {
    Source: {
      Camera: "camera",
      Microphone: "microphone",
      ScreenShare: "screen_share",
      ScreenShareAudio: "screen_share_audio",
    },
  },
}));
vi.mock("@solid-primitives/resize-observer", () => ({
  createResizeObserver: () => undefined,
}));
vi.mock("@revolt/rtc", () => ({
  useVoice: () => call,
  stoatSinkName: () => "",
}));
vi.mock("@revolt/rtc/speaking", () => ({ useSpeaking: () => () => false }));
vi.mock("@revolt/rtc/ringing", () => ({ ringState: () => ({}) }));
vi.mock("@revolt/rtc/screenShare", () => ({ canShareScreen: true }));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({ user: { id: "me" } }),
}));
vi.mock("@revolt/instance", () => ({
  useInstance: () => ({ limits: () => ({ video: true }) }),
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal() {} }) }));
vi.mock("@revolt/state", () => ({ useState: () => ({}) }));
vi.mock("@revolt/markdown/users", () => ({
  useUser: (id: string | (() => string)) => () => ({
    username: typeof id === "function" ? id() : id,
  }),
}));
vi.mock("@revolt/app/interface/channels/conversationName", () => ({
  conversationName: () => "test",
}));
vi.mock("@revolt/app/menus/ContextMenu", () => ({
  ContextMenu: () => null,
  ContextMenuButton: () => null,
  ContextMenuDivider: () => null,
}));
vi.mock("@revolt/ui/components/design/Avatar", () => ({ Avatar: () => <i /> }));
vi.mock("@revolt/ui/components/design", () => ({
  IconButton: (props: {
    "aria-label"?: string;
    onPress?: () => void;
    children?: JSX.Element;
  }) => (
    <button
      type="button"
      aria-label={props["aria-label"]}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
}));
vi.mock("@revolt/ui/components/utils/Symbol", () => ({ Symbol: () => <i /> }));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("../VoiceParticipantMenu", () => ({
  VoiceParticipantContextMenu: () => null,
}));
vi.mock("../callCard/IosShareNote", () => ({ IosShareNote: () => null }));
vi.mock("../callCard/VoiceCallCardActions", () => ({
  ControlButton: () => <button type="button" />,
}));
vi.mock("./DmCallStage", () => ({
  callStart: () => undefined,
  useNow: () => () => 0,
}));
// a camera or a shared screen: the call card's tile, which a click focuses
vi.mock("../callCard/ParticipantTile", async () => {
  const livekit = await import("solid-livekit-components");
  return {
    ParticipantTile: (props: { focus?: boolean }) => {
      const track = (livekit.useTrackRefContext as () => FakeTrack)();
      return (
        <div
          class={`vc_tile${track.source === "screen_share" ? " group" : ""}`}
          data-tile={`${track.source}:${track.participant.identity}`}
          data-focus={props.focus ? "" : undefined}
          onClick={() =>
            (call.toggleFocus as (track: FakeTrack) => void)(track)
          }
        />
      );
    },
  };
});

// `use:floating` (tooltips, menus) is set up by the app, not here
(globalThis as Record<string, unknown>).floating = () => {};

import DmCallRoom from "./DmCallRoom";
import { setPhoneCallView, setStageFolded } from "./dmCallView";

const person = (identity: string) => ({
  identity,
  sid: `sid-${identity}`,
  isLocal: identity === "me",
});
const tracksOf = (...list: [string, string][]) =>
  list.map(([source, who]) => ({ source, participant: person(who) }));

const room = {};
const [tracks, setTracks] = createSignal<FakeTrack[]>([]);
const [focusId, setFocusId] = createSignal<string>();
const [showBar, setShowBar] = createSignal(true);
const id = (track: FakeTrack) => `${track.source}_${track.participant.sid}`;

// the call's focus as rtc/state.tsx keeps it
Object.assign(call, {
  callEncryption: () => "off",
  room: () => room,
  state: () => "CONNECTED",
  vidTracks: tracks,
  focusId: () =>
    tracks().some((track) => id(track) === focusId()) ? focusId() : undefined,
  focusTrack: () => tracks().find((track) => id(track) === focusId()),
  isFocus: (track: FakeTrack) => id(track) === focusId(),
  trackId: id,
  toggleFocus: (track: FakeTrack) =>
    setFocusId((now) =>
      now === id(track) || tracks().length < 2 ? undefined : id(track),
    ),
  showBar,
  toggleShowBar: () => setShowBar((shown) => !shown),
  deafen: () => false,
  unmuted: () => true,
  video: () => false,
  screenshare: () => false,
  speakingPermission: true,
});

function channel() {
  return {
    id: "dm-1",
    type: "DirectMessage",
    recipientIds: new Set(["me", "sara"]),
    voiceParticipants: new ReactiveMap<string, unknown>([
      ["me", {}],
      ["sara", {}],
    ]),
  } as never;
}

let dispose: (() => void) | undefined;
function mount(phone = false) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <DmCallRoom channel={channel()} phone={phone} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);
const screen = () => $("[data-tile='screen_share:sara']")!;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  setStageFolded(false);
  setPhoneCallView(room, "full");
  setFocusId(undefined);
  setShowBar(true);
  setTracks(
    tracksOf(["camera", "me"], ["camera", "sara"], ["screen_share", "sara"]),
  );
});
afterEach(() => dispose?.());

describe("a shared screen in a direct message call", () => {
  it("shows large as soon as the other person shares, the people under it", () => {
    mount();
    expect($("[data-dm-call-focus]")).not.toBeNull();
    expect($("[data-call-focus] [data-tile='screen_share:sara']")).toBe(
      screen(),
    );
    const strip = $("[data-dm-call-strip]")!;
    expect(
      [...strip.querySelectorAll("[data-voice-participant]")].map(
        (tile) => (tile as HTMLElement).dataset.voiceParticipant,
      ),
    ).toEqual(["me", "sara"]);
    expect(strip.querySelector("[data-tile]")).toBeNull();
  });

  it("shows large when the share starts during the call", () => {
    setTracks(tracksOf(["camera", "me"], ["camera", "sara"]));
    mount();
    expect($("[data-dm-call-focus]")).toBeNull();
    setTracks(
      tracksOf(["camera", "me"], ["camera", "sara"], ["screen_share", "sara"]),
    );
    expect($("[data-dm-call-focus]")).not.toBeNull();
  });

  it("leaves your own share a tile: you have the screen in front of you", () => {
    setTracks(
      tracksOf(["camera", "me"], ["camera", "sara"], ["screen_share", "me"]),
    );
    mount();
    expect($("[data-dm-call-focus]")).toBeNull();
  });

  it("hides and shows the strip with one button", () => {
    mount();
    const toggle = $("button[aria-label='Hide others']")!;
    // in the stage's corner, not over the picture (owner, 2026-12-06)
    expect(toggle.closest("[data-dm-call-corner]")).not.toBeNull();
    expect(toggle.closest("[data-dm-call-focus]")).toBeNull();
    toggle.click();
    expect($("[data-dm-call-strip]")!.hasAttribute("data-hidden")).toBe(true);
    $("button[aria-label='Show others']")!.click();
    expect($("[data-dm-call-strip]")!.hasAttribute("data-hidden")).toBe(false);
  });

  it("goes back to everyone when the share ends", () => {
    mount();
    expect($("[data-dm-call-focus]")).not.toBeNull();
    setTracks(tracksOf(["camera", "me"], ["camera", "sara"]));
    expect($("[data-dm-call-focus]")).toBeNull();
  });

  it("a person in the strip takes the large place on a click", () => {
    mount();
    $("[data-dm-call-strip] [data-voice-participant='sara']")!.click();
    expect($("[data-call-focus] [data-tile='camera:sara']")).not.toBeNull();
    expect($("[data-dm-call-strip] [data-tile='screen_share:sara']")).not.toBe(
      null,
    );
  });

  it("offers Full screen only while a screen is shared", () => {
    setTracks(tracksOf(["camera", "me"], ["camera", "sara"]));
    mount();
    expect($("[data-dm-call-fullscreen]")).toBeNull();
    expect($("[data-dm-call-fold]")).not.toBeNull();
    setTracks(
      tracksOf(["camera", "me"], ["camera", "sara"], ["screen_share", "sara"]),
    );
    expect($("[data-dm-call-fullscreen]")).not.toBeNull();
  });

  it("on a phone: large on the call screen, not under the chat", () => {
    mount(true);
    expect($("[data-dm-call-focus]")).not.toBeNull();
    setPhoneCallView(room, "chat");
    expect($("[data-dm-call-focus]")).toBeNull();
    expect(screen()).not.toBeNull();
  });

  it("on a phone: no button to hide the faces, they stay in view", () => {
    // owner, 2026-11-29: it made the call large and small again for
    // nothing, over the shared screen
    mount(true);
    expect($("button[aria-label='Hide others']")).toBeNull();
    setShowBar(false);
    expect($("[data-dm-call-strip]")!.hasAttribute("data-hidden")).toBe(false);
  });
});

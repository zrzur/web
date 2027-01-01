import { useLingui } from "@lingui/solid/macro";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onMount,
  Show,
} from "solid-js";
import { TrackLoop } from "solid-livekit-components";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { ActivityInCall } from "@revolt/activities";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { useModals } from "@revolt/modal";
import { InRoom, useVoice } from "@revolt/rtc";
import { scrollableStyles } from "@revolt/ui/directives";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  setSoundboardOpen,
  soundboardOpen,
} from "../soundboard/soundboardOpen";

import { lazyRetry } from "../../../utils/lazyRetry";
import SoundsUnavailable from "../soundboard/SoundsUnavailable";

import { controlsRoom } from "../rooms/roomControlsOpen";

import { WeakNetworkSign } from "../WeakNetworkSign";

import { FocusedParticipant, OthersToggle, watchCallSize } from "./CallFocus";
import { hideWithoutVideo } from "./callView";
import { IosShareNote } from "./IosShareNote";
import { ParticipantTile, tile } from "./ParticipantTile";
import { createRowFade } from "./rowFade";
import { bestGrid, othersRows, RING_ROOM } from "./tileGrid";
import { VoiceCallCardActions } from "./VoiceCallCardActions";
import { VoiceCallCardStatus } from "./VoiceCallCardStatus";

// only a stage call loads the stage controls, and the first open the sounds
// (lazyRetry keeps the wait inside the part: see there)
const StagePanel = lazyRetry(
  () => import("../stage/StagePanel"),
  () => null,
);
// clips and recording: only a server call loads them (the panel shows
// nothing where the server has both features off)
const CapturePanel = lazyRetry(
  () => import("../capture/CapturePanel"),
  () => null,
);
const CallMoreMenu = lazyRetry(
  () => import("./CallMoreMenu"),
  () => null,
);
const SoundboardPicker = lazyRetry(
  () => import("../soundboard/SoundboardPicker"),
  SoundsUnavailable,
);

/** Whether the server has clips or recorded rooms on */
function captureOn(client: ReturnType<ReturnType<typeof useClient>>) {
  const features = client.configuration?.features as
    | { voice_clips?: boolean; voice_recordings?: boolean }
    | undefined;
  return !!features?.voice_clips || !!features?.voice_recordings;
}

/**
 * Call card (active)
 */
export function VoiceCallCardActiveRoom() {
  const voice = useVoice();
  const { layout } = useDevice();
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const collapsed = createMemo(() => voice.layout() === "collapsed");
  // the voice card at the bottom of the channel list (AccountBar) is not on
  // screen: on a phone, and under a call in full screen
  const noVoiceCard = () =>
    layout() === "phone" || voice.layout() === "fullscreen";
  // a shared screen in focus on a computer: only the essential buttons,
  // fading in while the pointer moves
  const screenFocus = () =>
    layout() !== "phone" &&
    !collapsed() &&
    voice.focusTrack()?.source === "screen_share";
  const [moreOpen, setMoreOpen] = createSignal(false);
  const fade = createRowFade(screenFocus);
  const faded = () => !fade.shown() && !moreOpen();
  createEffect(() => !screenFocus() && setMoreOpen(false));

  // a new call starts with the soundboard closed
  createEffect(
    on(
      () => voice.channel()?.id,
      () => setSoundboardOpen(false),
    ),
  );

  return (
    <View
      collapsed={collapsed()}
      onPointerMove={fade.touch}
      onPointerDown={fade.touch}
    >
      <Show when={!collapsed() && voice.channel()?.isStage && voice.channel()}>
        {(channel) => <StagePanel channel={channel()} />}
      </Show>
      <Show when={!collapsed()}>
        <WeakNetworkSign />
      </Show>
      <Show
        when={
          !collapsed() &&
          voice.channel()?.server &&
          captureOn(client()) &&
          voice.channel()
        }
      >
        {(channel) => <CapturePanel channel={channel()} />}
      </Show>
      <Show when={!collapsed()}>
        <ActivityInCall channel={voice.channel()} />
      </Show>
      <Participants />
      <Show
        when={
          !collapsed() &&
          noVoiceCard() &&
          soundboardOpen() &&
          voice.channel()?.server &&
          voice.channel()
        }
      >
        {(channel) => <SoundboardPicker channel={channel()} />}
      </Show>
      {/* a phone's call bar has no room for a seventh button: your own
          temporary room gets its controls from here */}
      <Show
        when={
          !collapsed() &&
          layout() === "phone" &&
          controlsRoom(voice.channel(), client().user?.id)
        }
      >
        <RoomPill
          type="button"
          data-voice-control="room"
          onClick={() =>
            openModal({ type: "room_controls", channel: voice.channel()! })
          }
        >
          <Icon
            name={
              voice.channel()?.voice?.locked ? "call-lock" : "call-lock-open"
            }
            size={18}
          />
          {t`Room controls`}
        </RoomPill>
      </Show>
      <Show when={!collapsed()}>
        <IosShareNote />
      </Show>
      {/* the voice card already says "Connected" on desktop: here only the
          notices (a blocked microphone, reconnected, a device unplugged,
          rejoin), in a line of their own. Beside the buttons they had no
          room and ran under the microphone. */}
      <Show when={!noVoiceCard() && !collapsed()}>
        <NoticeLine>
          <VoiceCallCardStatus noticesOnly />
        </NoticeLine>
      </Show>
      <VoiceCallControls phone={layout() === "phone"}>
        <VoiceCallControlHolder
          left
          collapsed={collapsed()}
          class={voice.layout() === "fullscreen" ? statusChip : undefined}
        >
          <Fading faded={faded()}>
            <InviteButton />
          </Fading>
          <Show when={noVoiceCard()}>
            <VoiceCallCardStatus />
          </Show>
        </VoiceCallControlHolder>
        <Fading faded={faded()} data-call-row>
          <VoiceCallCardActions
            size="sm"
            soundboard={noVoiceCard()}
            essentials={screenFocus()}
            onMore={setMoreOpen}
          />
        </Fading>
        <VoiceCallControlHolder right collapsed={collapsed()}>
          <Fading faded={faded()}>
            <MoreButton />
            <LayoutButtons />
          </Fading>
        </VoiceCallControlHolder>
      </VoiceCallControls>
    </View>
  );
}

/**
 * Full screen: the signal bars (and "Connected" while it shows) sit in a
 * chip like the buttons, not loose in the corner
 */
const statusChip = css({
  "& > [data-voice-state]": {
    display: "inline-flex",
    alignItems: "center",
    minWidth: "40px",
    height: "40px",
    paddingInline: "11px",
    borderRadius: "10px",
    background:
      "color-mix(in srgb, var(--z-fg-primary) 10%, var(--z-bg-raised))",
    color: "var(--z-fg-secondary)",
  },
});

/**
 * What fades away over a shared screen. It keeps its room, so the picture
 * does not jump, and comes back when the keyboard reaches a button in it.
 */
const Fading = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    alignSelf: "center",
    gap: "var(--gap-md)",
    minWidth: 0,
    transition: "opacity 150ms ease-out",
    _motionReduce: { transition: "none" },
    "[data-reduce-motion] &": { transition: "none" },
    "&:empty": { display: "none" },
  },
  variants: {
    faded: {
      true: {
        "&:not(:has(:focus-visible))": { opacity: 0, pointerEvents: "none" },
      },
    },
  },
});

const RoomPill = styled("button", {
  base: {
    alignSelf: "center",
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    minHeight: "44px",
    paddingInline: "16px",
    marginBlockEnd: "8px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "14px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

/** A button at either end of the row under the call */
const rowButton = css({
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  width: "36px",
  height: "36px",
  padding: 0,
  border: "none",
  borderRadius: "10px",
  background: "transparent",
  "--z-icon-color": "var(--z-icon-neutral)",
  cursor: "pointer",
  _hover: { background: "var(--z-nav-hover)" },
  _focusVisible: { outline: "2px solid var(--z-focus)" },
});

/** Invite to this voice channel (servers, for those who may) */
function InviteButton() {
  const voice = useVoice();
  const { layout } = useDevice();
  const { t } = useLingui();
  const { openModal } = useModals();

  return (
    <Show
      when={
        layout() !== "phone" &&
        voice.channel()?.server &&
        voice.channel()?.havePermission("InviteOthers")
      }
    >
      <button
        type="button"
        class={rowButton}
        aria-label={t`Invite to voice`}
        data-call-invite
        onClick={() =>
          openModal({ type: "create_invite", channel: voice.channel()! })
        }
        use:floating={{
          tooltip: { placement: "top", content: t`Invite to voice` },
        }}
      >
        <Icon name="user-plus" size={20} />
      </button>
    </Show>
  );
}

/** The call's "More" menu */
function MoreButton() {
  const { t } = useLingui();

  return (
    <button
      type="button"
      class={rowButton}
      aria-label={t`More`}
      aria-haspopup="menu"
      data-call-more
      use:floating={{
        tooltip: { placement: "top", content: t`More` },
        contextMenu: () => <CallMoreMenu />,
        contextMenuHandler: "click",
      }}
    >
      <Icon name="dots-three" size={20} />
    </button>
  );
}

/**
 * Only fullscreen remains: the voice room already fills the channel view
 */
function LayoutButtons() {
  const voice = useVoice();
  const { t } = useLingui();

  const label = () =>
    voice.layout() === "fullscreen" ? t`Exit full screen` : t`Full screen`;

  return (
    <button
      type="button"
      class={rowButton}
      aria-label={label()}
      onClick={() => voice.toggleLayout("fullscreen")}
      use:floating={{
        tooltip: {
          placement: "top",
          content: label(),
        },
      }}
    >
      <Show
        when={voice.layout() === "fullscreen"}
        fallback={<Icon name="arrows-out" size={20} />}
      >
        <Icon name="arrows-in" size={20} />
      </Show>
    </button>
  );
}

const TILE_MIN_WIDTH = "250px",
  TILE_MIN_FOCUS_HEIGHT = "100px";

/**
 * Show a grid of participants
 */
function Participants() {
  const voice = useVoice();
  const { layout } = useDevice();
  const [size, setSize] = createSignal({ width: 0, height: 0 });

  // Modify this value to get test tracks
  const testTrackCount = 0;

  let callRef: HTMLDivElement | undefined;

  // "More": people without video left out; if that leaves nobody, everyone
  // stays
  const tracks = createMemo(() => {
    const all = voice.vidTracks();
    if (!hideWithoutVideo()) return all;
    const video = all.filter(
      (track) => track.publication && !track.publication.isMuted,
    );
    return video.length ? video : all;
  });
  const others = createMemo(() => tracks().filter((t) => !voice.isFocus(t)));
  /** The place for tiles, less the room for the speaking ring */
  const place = () =>
    [
      Math.max(size().width - 2 * RING_ROOM, 1),
      Math.max(size().height - 2 * RING_ROOM, 1),
    ] as const;
  const rows = createMemo(() => othersRows(others().length, ...place()));

  const tileWidth = () => {
    // a computer: the columns that give the largest tiles, as in the
    // desktop app; a phone keeps one under another
    if (layout() !== "phone" && size().width) {
      const [width, height] = place();
      if (voice.focusId()) return `${rows().tile}px`;
      const best = bestGrid(tracks().length + testTrackCount, width, height);
      return `${Math.floor(Math.min(Math.max(best.width, 160), width))}px`;
    }
    const vidWidth = Math.round(100 / (tracks().length + testTrackCount));
    return `max(${TILE_MIN_WIDTH}, ${vidWidth}% - var(--gap-md))`;
  };

  // a focus whose track left ends by itself (rtc/state.tsx: focusId)

  onMount(() => watchCallSize(callRef, setSize));

  return (
    <Call
      ref={callRef}
      class={voice.focusId() ? "" : scrollableStyles()}
      data-call-tiles={voice.focusId() ? "focus" : "grid"}
    >
      <InRoom>
        <FocusedParticipant />
        <OthersToggle count={others().length} />
        <Grid
          focus={!!voice.focusId()}
          show={voice.showBar()}
          class={
            voice.focusId()
              ? scrollableStyles({
                  direction: layout() === "phone" ? "x" : "y",
                })
              : ""
          }
          style={{
            "--vc-tile-width": tileWidth(),
            "--vc-others-height": `${rows().height + 2 * RING_ROOM}px`,
            "--vc-others-row": `${rows().row}px`,
          }}
        >
          <TrackLoop tracks={others}>{() => <ParticipantTile />}</TrackLoop>
          <For each={Array(testTrackCount)}>
            {() => (
              <div
                class={
                  tile({ fullscreen: voice.layout() === "fullscreen" }) +
                  " vc_tile"
                }
              />
            )}
          </For>
        </Grid>
      </InRoom>
    </Call>
  );
}

const View = styled("div", {
  base: {
    minHeight: 0,
    height: "100%",
    width: "100%",

    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "var(--gap-md)",
    padding: "var(--gap-md)",
    transition: "padding var(--transitions-medium)",
  },
  variants: {
    collapsed: {
      true: { padding: 0 },
    },
  },
});

const VoiceCallControls = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    overflow: "hidden",
  },
  variants: {
    // a phone is too narrow for notices, buttons and full screen in one
    // row: the buttons get the whole width, notices sit above them, and
    // full screen goes (the call already fills the screen)
    phone: {
      true: {
        flexDirection: "column",
        alignItems: "center",
        gap: "4px",
        "& > div:first-child": {
          flex: "0 0 auto",
          padding: 0,
          justifyContent: "center",
          "&:empty": { display: "none" },
        },
        "& > div:last-child": { display: "none" },
      },
      // a narrow window, or the chat beside the call: smaller buttons, so
      // that they stay one row and hanging up never falls under the others
      false: {
        containerType: "inline-size",
        "@container (max-width: 540px)": {
          "& > div": { gap: "4px", paddingInline: "4px" },
          "& [data-voice-controls]": { gap: "6px" },
          "& [data-voice-controls] > button": {
            width: "40px",
            height: "40px",
            borderRadius: "12px",
          },
          "& [data-voice-controls] > button:last-child": { width: "52px" },
        },
        "@container (max-width: 430px)": {
          "& > div": { gap: 0, paddingInline: 0 },
          "& [data-call-row]": { flexShrink: 0 },
          "& [data-voice-controls]": { gap: "4px" },
          "& [data-voice-controls] > button": {
            width: "34px",
            height: "34px",
            borderRadius: "10px",
          },
          "& [data-voice-controls] > button:last-child": { width: "42px" },
          "& [data-voice-controls] .z-icon": { scale: "0.84" },
        },
        // inviting is in the room's menu too
        "@container (max-width: 370px)": {
          "& > div:first-child": { display: "none" },
        },
      },
    },
  },
});

const NoticeLine = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    textAlign: "center",
    // nothing to say: no line, and no gap for one
    "&:not(:has([role=alert], [role=status]:not(:empty), [data-call-e2ee], [data-talk-latched], button))":
      { position: "absolute" },
  },
});

const VoiceCallControlHolder = styled("div", {
  base: {
    display: "flex",
    flex: 1,
    alignSelf: "center",
    gap: "var(--gap-md)",
    padding: "var(--gap-md)",
    opacity: 1,
    transition: "opacity var(--transitions-medium)",
  },
  variants: {
    left: {
      true: {
        justifyContent: "flex-start",
        overflow: "hidden",
        // a long status (e.g. a permission notice) wraps instead of
        // running under the call controls in the middle
        minWidth: 0,
      },
    },
    right: {
      true: {
        justifyContent: "flex-end",
      },
    },
    collapsed: {
      true: {
        opacity: 0,
        pointerEvents: "none",
      },
    },
  },
});

const Call = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "var(--gap-sm)",
    flexGrow: 1,
    minHeight: 0,
  },
});

const Grid = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "safe center",
    alignContent: "safe center",
    minHeight: "100%",
    gap: "var(--gap-md)",
    "@media (min-width: 601px)": {
      gap: "8px",
      // room for the speaking ring, which the scrolled area would cut
      padding: "4px",
    },
  },

  variants: {
    focus: {
      true: {
        flexDirection: "column",
        height: `max(20%, ${TILE_MIN_FOCUS_HEIGHT})`,
        minHeight: 0,
        transition: "height .3s ease",

        "& .vc_tile": {
          width: "auto",
          height: "100%",
        },

        // four in a row, the rest beneath, the wheel for more
        "@media (min-width: 601px)": {
          flexDirection: "row",
          flexShrink: 0,
          alignSelf: "center",
          alignContent: "start",
          width: "100%",
          height: "var(--vc-others-height)",
          paddingInline:
            "max(4px, calc((100% - var(--vc-others-row)) / 2 - 1px))",
          "& .vc_tile": {
            width: "var(--vc-tile-width)",
            height: "auto",
          },
        },
      },
    },
    show: {
      false: {
        height: 0,
        "@media (min-width: 601px)": { display: "none" },
      },
    },
  },
});

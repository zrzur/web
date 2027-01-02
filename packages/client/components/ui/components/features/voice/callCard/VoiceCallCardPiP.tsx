import { useSpeaking } from "@revolt/rtc/speaking";
import { Show } from "solid-js";
import {
  TrackLoop,
  TrackReference,
  useEnsureParticipant,
  useIsMuted,
  useTrackRefContext,
  useTracks,
  VideoTrack,
} from "solid-livekit-components";

import { useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { Track } from "livekit-client";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { callVideoHeld, saveData } from "@revolt/common/lib/saveData";
import { useUser } from "@revolt/markdown/users";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui/components/design";
import { Row } from "@revolt/ui/components/layout";
import { Icon } from "@revolt/ui/icons/Icon";

import { lazyRetry } from "../../../utils/lazyRetry";

import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { reopenPhoneCall } from "../dmCall/dmCallView";
import { cardSize } from "./callView";
import { isPill } from "./floatingDrag";
import { VoiceCallCardActions } from "./VoiceCallCardActions";

const CallCardMenu = lazyRetry(
  () => import("./CallCardMenu"),
  () => null,
);

/**
 * The call while you look at another page: who is in it (tap to go back to
 * the call) and the call's small buttons; a right click offers its three
 * sizes, as in the desktop app. No status or error text here; the call
 * page shows those (owner, 2026-11-09).
 */
export function VoiceCallCardPiP() {
  const voice = useVoice();
  const state = useState();
  const navigate = useNavigate();
  const { t } = useLingui();
  const backToCall = () => {
    // a phone call in a conversation opens full screen again
    reopenPhoneCall();
    navigate(voice.channel()?.path ?? "");
    state.appDrawer()?.setShown(true);
  };
  const audTracks = useTracks(
    [{ source: Track.Source.Microphone, withPlaceholder: true }],
    { onlySubscribed: false },
  );

  const hasFocusVideo = () => {
    const track = voice.focusTrack();
    if (!track) return false;
    // Save data: a camera or screen nobody tapped is not received, so the
    // small card shows the faces instead of subscribing to it
    if (
      callVideoHeld(
        saveData(),
        track.participant.isLocal,
        track.participant.identity,
        track.source,
      )
    )
      return false;

    return (
      track.source === Track.Source.ScreenShare ||
      !useIsMuted({
        participant: track.participant,
        source: Track.Source.Camera,
      })()
    );
  };

  // a phone-sized screen: the pill, the faces only (VoiceCallCardFloat.tsx)
  const pill = () => isPill(window.innerWidth);
  const face = () =>
    pill() ? 32 : { small: 24, medium: 28, large: 32 }[cardSize()];

  return (
    <div
      data-voice-pip
      class={miniCard({
        pill: pill(),
        small: !pill() && cardSize() === "small",
      })}
      use:floating={{
        // the card's sizes; a phone's pill has one
        contextMenu: pill() ? undefined : () => <CallCardMenu />,
      }}
      // the desktop app: the card can lie over the title bar, which would
      // take the press to move the window instead
      style={{ "-webkit-app-region": "no-drag" }}
    >
      {/* a tap here opens the call; a drag that starts here only moves the
          card (floatingDrag.ts) */}
      <Back
        data-pip-back
        type="button"
        // the arrow keys move the card to another corner (VoiceCallCard.tsx)
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        aria-label={t`Return to voice channel`}
        title={t`Return to voice channel`}
        onClick={backToCall}
      >
        <Show
          when={pill() || !hasFocusVideo() || voice.voiceOnly()}
          fallback={<MiniVideoTile />}
        >
          <Row align justify grow wrap gap={face() === 24 ? "sm" : "md"}>
            <TrackLoop tracks={audTracks}>
              {() => <ConnectedUser size={face()} />}
            </TrackLoop>
          </Row>
        </Show>
      </Back>
      <VoiceCallCardActions size="xs" card={pill() ? undefined : cardSize()} />
    </div>
  );
}

function ConnectedUser(props: { size: number }) {
  const { t } = useLingui();
  const participant = useEnsureParticipant();

  const isMuted = useIsMuted({
    participant,
    source: Track.Source.Microphone,
  });

  const isSpeaking = useSpeaking(participant);
  const user = useUser(participant.identity);

  return (
    <UserIcon
      speaking={isSpeaking()}
      style={{ width: `${props.size}px`, height: `${props.size}px` }}
    >
      <AvatarDecoration
        decoration={user().user?.style?.decoration}
        file={user().user?.style?.decoration_file}
        size={props.size}
      >
        <Avatar
          size={props.size}
          src={user().avatar}
          fallback={user().username}
        />
      </AvatarDecoration>
      {/* a small mark in the corner: the face stays visible */}
      <Show when={isMuted()}>
        <MutedMark role="img" aria-label={t`Muted`}>
          <Icon name="call-mic-off" size={10} />
        </MutedMark>
      </Show>
    </UserIcon>
  );
}

function MiniVideoTile() {
  const voice = useVoice();

  return (
    <TrackLoop tracks={() => [voice.focusTrack()!]}>
      {() => <MiniVideo />}
    </TrackLoop>
  );
}

function MiniVideo() {
  const track = useTrackRefContext();

  return (
    <VideoTrack
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        "border-radius": "inherit",
        "object-fit": "cover",
        overflow: "hidden",
      }}
      trackRef={track as TrackReference}
      manageSubscription={true}
    />
  );
}

const UserIcon = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    display: "grid",
    width: "32px",
    height: "32px",
    borderRadius: "var(--borderRadius-circle)",
    // the ring lights at once and fades slowly when they stop
    outline: "2px solid transparent",
    outlineOffset: "1px",
    transition: "outline-color .3s ease",
  },
  variants: {
    speaking: {
      true: {
        outlineColor: "var(--z-presence-online)",
        transition: "outline-color 90ms ease",
      },
    },
  },
});

/** Muted: a small red mark on the face's corner */
const MutedMark = styled("span", {
  base: {
    position: "absolute",
    right: "-3px",
    bottom: "-3px",
    display: "grid",
    placeItems: "center",
    width: "14px",
    height: "14px",
    borderRadius: "5px",
    background: "var(--z-danger-strong, #e5484d)",
    boxShadow: "0 0 0 2px var(--z-bg-raised)",
    color: "#fff",
    "--z-icon-color": "#fff",
  },
});

/** the people (or the video) of the call; a tap goes back to it */
const Back = styled("button", {
  base: {
    all: "unset",
    position: "relative",
    flexGrow: 1,
    alignSelf: "stretch",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 0,
    borderRadius: "8px",
    cursor: "inherit",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const miniCard = cva({
  base: {
    userSelect: "none",
    // a finger on the card moves it, it does not scroll or zoom the page
    touchAction: "none",

    pointerEvents: "all",
    width: "100%",
    height: "100%",

    display: "flex",
    alignItems: "center",
    flexDirection: "column",
    justifyContent: "end",

    gap: "8px",
    padding: "8px",

    borderRadius: "16px",
    // solid: the page under it never shows through
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-subtle)",
    boxShadow: "0 8px 24px -6px rgb(0 0 0 / .35)",
  },
  variants: {
    small: {
      true: { gap: "6px", padding: "6px", borderRadius: "14px" },
    },
    pill: {
      // one row: the faces, then the microphone and hang up
      true: {
        flexDirection: "row",
        justifyContent: "space-between",
        gap: "6px",
        padding: "6px 6px 6px 10px",
        "& [data-pip-back]": {
          minHeight: "40px",
          justifyContent: "flex-start",
        },
        "& [data-pip-back] > *": {
          flexWrap: "nowrap",
          overflow: "hidden",
        },
      },
      false: {},
    },
  },
  defaultVariants: { pill: false },
});

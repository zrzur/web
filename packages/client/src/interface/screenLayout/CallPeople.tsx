/**
 * Who is in the call, for the Screen layout's call part (CallPane.tsx).
 * Read from LiveKit the way the overlay's feed reads it (OverlayFeed.tsx):
 * one row per person, a ring while they speak, a mark when they are muted
 * or do not hear. Loaded on its own, only in a call.
 */
import { useSpeaking } from "@revolt/rtc/speaking";
import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { VoiceName } from "@revolt/ui/components/features/voice/VoiceName";
import {
  RoomContext,
  TrackLoop,
  useEnsureParticipant,
  useIsMuted,
  useTracks,
} from "solid-livekit-components";

import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { Track } from "livekit-client";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";
import { useVoice } from "@revolt/rtc";
import { Avatar } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

export default function CallPeople() {
  const voice = useVoice();
  return (
    <RoomContext.Provider value={voice.room}>
      <People />
    </RoomContext.Provider>
  );
}

function People() {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false },
  );
  return (
    <ul
      class={list}
      use:scrollable={{ direction: "y", showOnHover: true }}
      data-call-people
    >
      <TrackLoop tracks={tracks}>{() => <Person />}</TrackLoop>
    </ul>
  );
}

function Person() {
  const participant = useEnsureParticipant();
  const voice = useVoice();
  const client = useClient();
  const { t } = useLingui();
  const muted = useIsMuted({ participant, source: Track.Source.Microphone });
  const speaking = useSpeaking(participant);
  const id = participant.identity;

  const channel = () => voice.channel();
  const user = () => client().users.get(id);
  const member = () => {
    const server = channel()?.serverId;
    return server
      ? client().serverMembers.getByKey({ server, user: id })
      : undefined;
  };
  const name = () =>
    member()?.displayName ??
    user()?.displayName ??
    user()?.username ??
    participant.name ??
    "";
  const avatar = () => member()?.avatarURL ?? user()?.avatarURL;
  const deafened = () =>
    channel()?.voiceParticipants.get(id)?.isReceiving() === false;

  return (
    <li class={row} data-speaking={speaking()} data-me={participant.isLocal}>
      <span class={picture}>
        <AvatarDecoration
          decoration={user()?.style?.decoration}
          file={user()?.style?.decoration_file}
          size={36}
        >
          <Avatar src={avatar()} fallback={name()} size={36} />
        </AvatarDecoration>
      </span>
      <span class={nameClass}>
        <VoiceName name={name()} user={user()} member={member()} />
      </span>
      <span class={marks}>
        <Show when={deafened()}>
          <span
            role="img"
            aria-label={t`Does not hear`}
            title={t`Does not hear`}
          >
            <Icon name="call-headphones-off" size={18} />
          </span>
        </Show>
        <Show when={muted() && !deafened()}>
          <span role="img" aria-label={t`Muted`} title={t`Muted`}>
            <Icon name="call-mic-off" size={18} />
          </span>
        </Show>
      </span>
    </li>
  );
}

const list = css({
  listStyle: "none",
  margin: 0,
  padding: "6px",
  flex: 1,
  minHeight: 0,
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
  alignContent: "start",
  gap: "4px",
});

const row = css({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "6px 8px",
  borderRadius: "var(--z-radius-sm, 8px)",
  minWidth: 0,
  "&[data-speaking='true']": {
    background:
      "color-mix(in srgb, var(--z-presence-online, #23a55a) 12%, transparent)",
  },
});

const picture = css({
  display: "grid",
  borderRadius: "50%",
  outline: "2px solid transparent",
  outlineOffset: "2px",
  transition: "outline-color 0.08s linear",
  "[data-speaking='true'] > &": {
    outlineColor: "var(--z-presence-online, #23a55a)",
  },
  "@media (prefers-reduced-motion: reduce)": { transition: "none" },
});

const nameClass = css({
  flex: 1,
  minWidth: 0,
  fontSize: "15px",
  fontWeight: 600,
  color: "var(--z-fg-primary)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const marks = css({
  display: "flex",
  gap: "4px",
  color: "var(--z-danger, #f23f42)",
  flexShrink: 0,
});

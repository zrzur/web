import { useSpeaking } from "@revolt/rtc/speaking";
import {
  RoomContext,
  TrackLoop,
  useEnsureParticipant,
  useIsMuted,
  useTracks,
} from "solid-livekit-components";

import { createEffect, onCleanup } from "solid-js";
import { createStore, reconcile } from "solid-js/store";

import { Track } from "livekit-client";

import { useClient } from "@revolt/client";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";

import type { DesktopOverlay } from "./OverlayWorker";

type Person = Parameters<DesktopOverlay["update"]>[0] extends infer C
  ? C extends { people: (infer P)[] }
    ? P
    : never
  : never;

/**
 * Reads the call from LiveKit (who is there, who speaks, muted) and the
 * client (names, pictures, deafened) and sends it to the desktop overlay.
 * Loaded with LiveKit, in a call only.
 */
export default function OverlayFeed(props: { overlay: DesktopOverlay }) {
  const voice = useVoice();
  // by person, in the order they came
  const [people, setPeople] = createStore<Record<string, Person>>({});

  const report = (id: string, person: Person | undefined) =>
    setPeople(id, person ? reconcile(person) : undefined!);

  createEffect(() => {
    const list = Object.values(people).filter(Boolean);
    props.overlay.update({
      channel: voice.channel()?.name ?? "",
      people: list.map((p) => ({ ...p })),
    });
  });
  onCleanup(() => props.overlay.update(null));

  return (
    <RoomContext.Provider value={voice.room}>
      <Participants report={report} />
    </RoomContext.Provider>
  );
}

function Participants(props: {
  report: (id: string, person: Person | undefined) => void;
}) {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false },
  );
  return (
    <TrackLoop tracks={tracks}>
      {() => <OneParticipant report={props.report} />}
    </TrackLoop>
  );
}

function OneParticipant(props: {
  report: (id: string, person: Person | undefined) => void;
}) {
  const participant = useEnsureParticipant();
  const voice = useVoice();
  const client = useClient();
  const state = useState();
  const muted = useIsMuted({
    participant,
    source: Track.Source.Microphone,
  });
  const speaking = useSpeaking(participant);
  const id = participant.identity;

  createEffect(() => {
    const channel = voice.channel();
    const user = client().users.get(id);
    const member = channel?.serverId
      ? client().serverMembers.getByKey({ server: channel.serverId, user: id })
      : undefined;
    props.report(id, {
      id,
      name:
        member?.displayName ??
        user?.displayName ??
        user?.username ??
        participant.name ??
        "",
      // the still picture: an animated one would keep the game's GPU busy
      avatar: member?.avatarURL ?? user?.avatarURL ?? "",
      speaking: speaking(),
      muted: muted(),
      deafened: channel?.voiceParticipants.get(id)?.isReceiving() === false,
      me: participant.isLocal,
      // the overlay's volume slider shows and sets this
      volume: participant.isLocal ? 1 : state.voice.getUserVolume(id),
    });
  });
  onCleanup(() => props.report(id, undefined));

  return null;
}

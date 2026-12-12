import { useSpeaking } from "@revolt/rtc/speaking";
import {
  RoomContext,
  TrackLoop,
  useEnsureParticipant,
  useEnsureTrackRef,
  useIsMuted,
  useTracks,
} from "solid-livekit-components";

import { Show, createEffect, onCleanup } from "solid-js";
import { createStore, reconcile } from "solid-js/store";

import {
  type Track as LkTrack,
  RemoteTrackPublication,
  Track,
} from "livekit-client";

import { useClient } from "@revolt/client";
import {
  callVideoHeld,
  callVideoKey,
  markLoadedByTap,
  saveData,
} from "@revolt/common/lib/saveData";
import { useVoice } from "@revolt/rtc";
import { previewSize } from "@revolt/rtc/streamPreview";
import { useState } from "@revolt/state";

import type { DesktopOverlay } from "./OverlayWorker";
import {
  OVERLAY_FRAME_MAX,
  OVERLAY_FRAME_MS,
  overlayTileId,
  overlayWants,
  overlayWatched,
} from "./overlayShared";

type Call = NonNullable<Parameters<DesktopOverlay["update"]>[0]>;
type Person = Call["people"][number];
type Tile = NonNullable<Call["tiles"]>[number];

/**
 * Reads the call from LiveKit (who is there, who speaks, muted, cameras and
 * shared screens) and the client (names, pictures, deafened, what you play)
 * and sends it to the desktop overlay; sends stills of cameras and screens
 * while the overlay shows them. Loaded with LiveKit, in a call only.
 */
export default function OverlayFeed(props: { overlay: DesktopOverlay }) {
  const voice = useVoice();
  const client = useClient();
  // by person, in the order they came
  const [people, setPeople] = createStore<Record<string, Person>>({});
  const [tiles, setTiles] = createStore<Record<string, Tile>>({});

  const report = (id: string, person: Person | undefined) =>
    setPeople(id, person ? reconcile(person) : undefined!);
  const reportTile = (id: string, tile: Tile | undefined) =>
    setTiles(id, tile ? reconcile(tile) : undefined!);

  createEffect(() => {
    const channel = voice.channel();
    const list = Object.values(people).filter(Boolean);
    props.overlay.update({
      channel: channel?.name ?? "",
      server: channel?.server?.name ?? "",
      connected: voice.state() === "CONNECTED",
      camera: voice.video(),
      sharing: voice.screenshare(),
      people: list.map((p) => ({ ...p })),
      tiles: Object.values(tiles)
        .filter(Boolean)
        .map((t) => ({ ...t })),
      playing: playing(client().user?.activity),
    });
  });
  onCleanup(() => props.overlay.update(null));

  return (
    <RoomContext.Provider value={voice.room}>
      <Participants report={report} />
      <Show when={props.overlay.frames}>
        <Videos overlay={props.overlay} report={reportTile} />
      </Show>
    </RoomContext.Provider>
  );
}

/** What the person plays, for the overlay's activity widget */
function playing(
  activity:
    | {
        type?: string;
        name?: string;
        started_at?: string | null;
        large_image?: string | null;
      }
    | undefined,
): Call["playing"] {
  if (!activity?.name || activity.type !== "Playing") return null;
  const since = activity.started_at ? Date.parse(activity.started_at) : NaN;
  return {
    name: activity.name,
    since: Number.isFinite(since) ? since : 0,
    picture: activity.large_image?.startsWith("https://")
      ? activity.large_image
      : "",
  };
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
      name: displayName(client, channel?.serverId, id, participant.name),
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

function displayName(
  client: ReturnType<typeof useClient>,
  serverId: string | undefined,
  id: string,
  fallback?: string,
) {
  const user = client().users.get(id);
  const member = serverId
    ? client().serverMembers.getByKey({ server: serverId, user: id })
    : undefined;
  return (
    member?.displayName ?? user?.displayName ?? user?.username ?? fallback ?? ""
  );
}

/** Cameras and shared screens: the overlay's video and streams widgets */
function Videos(props: {
  overlay: DesktopOverlay;
  report: (id: string, tile: Tile | undefined) => void;
}) {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });
  return (
    <TrackLoop tracks={tracks}>
      {() => <OneVideo overlay={props.overlay} report={props.report} />}
    </TrackLoop>
  );
}

function OneVideo(props: {
  overlay: DesktopOverlay;
  report: (id: string, tile: Tile | undefined) => void;
}) {
  const ref = useEnsureTrackRef();
  const voice = useVoice();
  const client = useClient();
  const participant = ref.participant;
  const source = ref.source;
  const kind = source === Track.Source.ScreenShare ? "screen" : "camera";
  const id = overlayTileId(participant.identity, source);
  const publication = ref.publication;
  const remote =
    publication instanceof RemoteTrackPublication ? publication : undefined;

  // someone else's screen: only after "Watch" (here or in the app);
  // cameras come as in the app (Save data holds them until a tap)
  const held = () =>
    callVideoHeld(
      saveData(),
      participant.isLocal,
      participant.identity,
      source,
    );
  const watching = () =>
    participant.isLocal ||
    (kind === "screen"
      ? overlayWatched().has(id) || !!remote?.isSubscribed
      : !held());
  const wanted = () => watching() && overlayWants()[kind];

  createEffect(() => {
    props.report(id, {
      id,
      person: participant.identity,
      name: displayName(
        client,
        voice.channel()?.serverId,
        participant.identity,
        participant.name,
      ),
      kind,
      watching: watching(),
      me: participant.isLocal,
    });
  });
  onCleanup(() => props.report(id, undefined));

  // "Watch" in the overlay counts as a tap in the app too
  createEffect(() => {
    if (kind === "screen" && overlayWatched().has(id))
      markLoadedByTap(callVideoKey(participant.identity, source));
  });

  createEffect(() => {
    if (!wanted()) return;
    // the overlay receives it while it shows it; the app's own tiles keep
    // theirs (it is let go only when no other place shows it)
    let subscribedHere = false;
    if (remote && !remote.isSubscribed) {
      remote.setSubscribed(true);
      subscribedHere = true;
    }
    const stop = grab(
      () => publication?.track,
      OVERLAY_FRAME_MS[kind],
      (data) => props.overlay.frames?.({ [id]: data }),
    );
    onCleanup(() => {
      stop();
      const track = remote?.track;
      if (
        subscribedHere &&
        remote &&
        (track?.attachedElements.length ?? 0) === 0
      )
        remote.setSubscribed(false);
    });
  });

  return null;
}

/**
 * Takes a small still of a video track every `every` ms: a hidden video
 * element the size of the overlay's tile (so LiveKit sends its small layer),
 * drawn on a canvas, sent as a JPEG of at most OVERLAY_FRAME_MAX characters.
 */
function grab(
  track: () => LkTrack | undefined,
  every: number,
  send: (data: string) => void,
) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  // on the page (LiveKit's adaptive stream pauses what is not), unseen
  Object.assign(video.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "320px",
    height: "180px",
    opacity: "0",
    pointerEvents: "none",
    zIndex: "-1",
  });
  video.setAttribute("aria-hidden", "true");
  document.body.appendChild(video);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  let attached: LkTrack | undefined;
  let busy = false;

  const timer = setInterval(() => {
    const now = track();
    if (now !== attached) {
      attached?.detach(video);
      attached = now;
      now?.attach(video);
    }
    if (busy || !context || video.readyState < 2 || !video.videoWidth) return;
    busy = true;
    try {
      const size = previewSize(video.videoWidth, video.videoHeight);
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      context.drawImage(video, 0, 0, size.width, size.height);
      for (const quality of [0.65, 0.45, 0.3]) {
        const data = canvas.toDataURL("image/jpeg", quality);
        if (data.length <= OVERLAY_FRAME_MAX) {
          send(data);
          break;
        }
      }
    } catch {
      // a frame that cannot be read is skipped
    } finally {
      busy = false;
    }
  }, every);

  return () => {
    clearInterval(timer);
    attached?.detach(video);
    video.remove();
  };
}

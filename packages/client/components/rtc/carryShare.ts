import type {
  LocalTrackPublication,
  Room,
  TrackPublishOptions,
} from "livekit-client";

import { TrackSource } from "./livekitConstants";

/**
 * A rejoin after a network drop (state.tsx, `rejoin`) opens a new room and
 * closes the old one, and the old one stops every track it published: a
 * screen share ended at every blip of the connection, without a word
 * (owner, 2026-11-29: "fix screen sharing completely"). The captured screen
 * is kept instead (a copy of its track lives on when the room stops the
 * original) and shared again in the new room: no new picker, nothing to
 * press.
 */
export type CarriedShare = {
  video: MediaStreamTrack;
  audio?: MediaStreamTrack;
};

type ShareRoom = Pick<Room, "localParticipant">;

const live = (track?: MediaStreamTrack) => track?.readyState === "live";

/** Before the old room closes: keep what it shares, if it shares a screen */
export function takeShare(
  room: ShareRoom | undefined,
): CarriedShare | undefined {
  const participant = room?.localParticipant;
  const video = participant?.getTrackPublication(TrackSource.ScreenShare)?.track
    ?.mediaStreamTrack;
  if (!video || !live(video)) return;
  const copy = video.clone();
  copy.contentHint = video.contentHint;
  const audio = participant?.getTrackPublication(TrackSource.ScreenShareAudio)
    ?.track?.mediaStreamTrack;
  return { video: copy, audio: live(audio) ? audio!.clone() : undefined };
}

/** Let the captured screen go (the call ended, or the rejoin failed) */
export function dropShare(share: CarriedShare | undefined) {
  share?.video.stop();
  share?.audio?.stop();
}

/**
 * In the new room: share the same screen again. Nothing when it ended
 * meanwhile (stopped from the browser's own bar, the window closed).
 */
export async function resumeShare(
  room: ShareRoom,
  share: CarriedShare,
  options: TrackPublishOptions,
): Promise<LocalTrackPublication | undefined> {
  if (!live(share.video)) {
    dropShare(share);
    return;
  }
  const publication = await room.localParticipant.publishTrack(share.video, {
    ...options,
    source: TrackSource.ScreenShare as never,
  });
  if (share.audio && live(share.audio))
    await room.localParticipant.publishTrack(share.audio, {
      source: TrackSource.ScreenShareAudio as never,
    });
  else share.audio?.stop();
  return publication;
}

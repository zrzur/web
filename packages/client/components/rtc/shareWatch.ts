// Loaded with the first screen share a call receives (see Voice in
// state.tsx), so it stays out of the app shell (scripts/precacheShell.mjs).

/** livekit-client's VideoQuality.HIGH (livekitConstants.test.ts checks it) */
export const SHARE_VIDEO_QUALITY_HIGH = 2;

/** The parts of livekit-client's RemoteVideoTrack this touches */
type AdaptiveVideoTrack = {
  adaptiveStreamSettings?: unknown;
  elementInfos?: { stopObserving?: () => void }[];
};

/** The parts of livekit-client's RemoteTrackPublication this touches */
type SharePublication = {
  source?: string;
  kind?: string;
  videoDimensionsAdaptiveStream?: unknown;
  setVideoQuality?: (quality: number) => void;
  emitTrackUpdate?: () => void;
};

/**
 * A screen share is watched at the quality its sharer picked, whatever the
 * size of the tile. Adaptive stream asks the server for the layer that
 * fits the tile (a share in a small tile came as 640 × 360) and LiveKit
 * always takes the smaller of that and an explicit choice, so it is turned
 * off for this one track; cameras keep it. When the viewer's own
 * connection is short, the server still steps down a layer (that keeps the
 * picture moving instead of freezing); the call info says so.
 *
 * @returns Whether the track is a screen share (and was changed)
 */
export function watchShareAtChosenQuality(
  track: unknown,
  publication: SharePublication,
): boolean {
  if (publication.source !== "screen_share" || publication.kind !== "video")
    return false;
  const video = track as AdaptiveVideoTrack | undefined;
  if (video && "adaptiveStreamSettings" in video) {
    video.adaptiveStreamSettings = undefined;
    // already shown somewhere: stop following that element's size
    for (const info of video.elementInfos ?? []) info.stopObserving?.();
    if (video.elementInfos) video.elementInfos = [];
  }
  publication.videoDimensionsAdaptiveStream = undefined;
  publication.setVideoQuality?.(SHARE_VIDEO_QUALITY_HIGH);
  publication.emitTrackUpdate?.();
  return true;
}

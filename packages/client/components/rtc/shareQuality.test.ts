// Owner, 2026-12-01: a screen share stays at the quality its sharer picked
// (1080p · 60, 720p · 30); it fell to 640 × 360 in a small tile
import {
  RemoteTrackPublication,
  RemoteVideoTrack,
  Track,
  VideoQuality,
} from "livekit-client";
import { describe, expect, it, vi } from "vitest";

import {
  SHARE_VIDEO_QUALITY_HIGH,
  watchShareAtChosenQuality,
} from "./screenShare";

function fakeMediaTrack() {
  return {
    id: "m",
    kind: "video",
    enabled: true,
    muted: false,
    readyState: "live",
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getSettings: () => ({}),
  } as unknown as MediaStreamTrack;
}

describe("screen shares are watched at the chosen quality", () => {
  it("uses livekit-client's own value for the top layer", () => {
    expect(SHARE_VIDEO_QUALITY_HIGH).toBe(VideoQuality.HIGH);
  });

  it("turns off tile-size downscaling for a share and asks for the top layer", () => {
    const track = new RemoteVideoTrack(
      fakeMediaTrack(),
      "TR_share",
      undefined as unknown as RTCRtpReceiver,
      {},
    );
    expect(track.isAdaptiveStream).toBe(true);
    const publication = new RemoteTrackPublication(
      Track.Kind.Video,
      { sid: "TR_share", name: "screen", source: 3 } as never,
      true,
      undefined,
    );
    const update = vi
      .spyOn(publication, "emitTrackUpdate")
      .mockImplementation(() => undefined);
    Object.defineProperty(publication, "source", {
      value: Track.Source.ScreenShare,
    });
    // as if the tile had reported its size already
    (
      publication as unknown as { videoDimensionsAdaptiveStream?: unknown }
    ).videoDimensionsAdaptiveStream = {
      width: 320,
      height: 180,
    };

    expect(watchShareAtChosenQuality(track, publication as never)).toBe(true);
    expect(track.isAdaptiveStream).toBe(false);
    expect(publication.videoQuality).toBe(VideoQuality.HIGH);
    expect(
      (publication as unknown as { videoDimensionsAdaptiveStream?: unknown })
        .videoDimensionsAdaptiveStream,
    ).toBeUndefined();
    expect(update).toHaveBeenCalled();
  });

  it("leaves cameras adaptive", () => {
    const track = new RemoteVideoTrack(
      fakeMediaTrack(),
      "TR_cam",
      undefined as unknown as RTCRtpReceiver,
      {},
    );
    const setVideoQuality = vi.fn();
    expect(
      watchShareAtChosenQuality(track, {
        source: Track.Source.Camera,
        kind: "video",
        setVideoQuality,
      }),
    ).toBe(false);
    expect(track.isAdaptiveStream).toBe(true);
    expect(setVideoQuality).not.toHaveBeenCalled();
  });

  it("stops following a tile it was already shown in", () => {
    const stopObserving = vi.fn();
    const track = {
      adaptiveStreamSettings: {},
      elementInfos: [{ stopObserving }],
    };
    watchShareAtChosenQuality(track, { source: "screen_share", kind: "video" });
    expect(stopObserving).toHaveBeenCalled();
    expect(track.elementInfos).toEqual([]);
    expect(track.adaptiveStreamSettings).toBeUndefined();
  });
});

import { describe, expect, it, vi } from "vitest";

import { dropShare, resumeShare, takeShare } from "./carryShare";

/** A captured track: a copy lives on when the original is stopped */
function capture(kind: string) {
  const track = {
    kind,
    readyState: "live" as MediaStreamTrackState,
    contentHint: kind === "video" ? "detail" : "",
    stop: vi.fn(() => (track.readyState = "ended")),
    clone: vi.fn(() => capture(kind)),
  };
  return track;
}
type Capture = ReturnType<typeof capture>;

function room(screen?: Capture, audio?: Capture) {
  const published: { track: unknown; source: string }[] = [];
  return {
    published,
    localParticipant: {
      getTrackPublication: (source: string) =>
        source === "screen_share" && screen
          ? { track: { mediaStreamTrack: screen } }
          : source === "screen_share_audio" && audio
            ? { track: { mediaStreamTrack: audio } }
            : undefined,
      publishTrack: vi.fn(
        async (track: unknown, options: { source: string }) => {
          published.push({ track, source: options.source });
          return { track: { on() {} } };
        },
      ),
    },
  };
}

describe("a shared screen across a rejoin", () => {
  it("keeps a live copy that outlives the old room stopping the original", () => {
    const screen = capture("video");
    const share = takeShare(room(screen) as never)!;
    expect(screen.clone).toHaveBeenCalledOnce();
    screen.stop(); // the old room closes
    expect(share.video.readyState).toBe("live");
    expect(share.video.contentHint).toBe("detail");
  });

  it("shares the same screen (and its sound) again in the new room", async () => {
    const share = takeShare(room(capture("video"), capture("audio")) as never)!;
    const next = room();
    const publication = await resumeShare(next as never, share, {});
    expect(publication).toBeDefined();
    expect(next.published.map((p) => p.source)).toEqual([
      "screen_share",
      "screen_share_audio",
    ]);
    expect(next.published[0].track).toBe(share.video);
  });

  it("shares nothing when the screen was stopped meanwhile", async () => {
    const share = takeShare(room(capture("video")) as never)!;
    // the browser ended the capture: a fake track, so set it as the browser would
    Object.defineProperty(share.video, "readyState", { value: "ended" });
    const next = room();
    expect(await resumeShare(next as never, share, {})).toBeUndefined();
    expect(next.published).toHaveLength(0);
  });

  it("takes nothing when no screen is shared", () => {
    expect(takeShare(room() as never)).toBeUndefined();
    expect(takeShare(undefined)).toBeUndefined();
  });

  it("lets the screen go when the rejoin does not happen", () => {
    const share = takeShare(room(capture("video"), capture("audio")) as never)!;
    dropShare(share);
    expect(share.video.readyState).toBe("ended");
    expect(share.audio!.readyState).toBe("ended");
  });
});

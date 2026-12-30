import type { Room } from "livekit-client";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyQuality,
  capShareLimits,
  captureOptions,
  clampDisplayMediaOptions,
  isCaptureBlocked,
  isShareCancelled,
  orientToFrame,
  publishOptions,
  publishSafeQuality,
  republishCodec,
  resolveQuality,
  screenShareQualities,
  senderLiveStats,
  setDisplayMediaCap,
  shareBitrateOf,
  shareCapOf,
  videoFlagOf,
  voiceOnlyOf,
  watchRetiredCodecs,
} from "./screenShare";

const free = { resolution: [1280, 720] as [number, number], framerate: 30 };
const plus = { resolution: [1920, 1080] as [number, number], framerate: 60 };

describe("screenShareQualities", () => {
  it("offers 720p 30 FPS only within a 720p plan", () => {
    const q = screenShareQualities(free);
    expect(Object.keys(q)).toEqual(["720p30"]);
    expect(q["720p30"]).toMatchObject({
      width: 1280,
      height: 720,
      frameRate: 30,
    });
  });

  it("offers 60 FPS only where Feather or the server level allow it", () => {
    const q30 = screenShareQualities({
      resolution: [1920, 1080],
      framerate: 30,
    });
    expect(Object.keys(q30)).toEqual(["720p30", "1080p30"]);
    expect(Object.keys(screenShareQualities(plus))).toEqual([
      "720p30",
      "1080p30",
      "1080p60",
    ]);
    // 60 FPS allowed but not 1080p: nothing above 720p 30 FPS
    expect(
      Object.keys(screenShareQualities({ ...free, framerate: 60 })),
    ).toEqual(["720p30"]);
  });

  it("gives 720p room for 30 steady frames, keeps the others' caps", () => {
    const q = screenShareQualities(plus);
    expect(q["720p30"]!.encoding).toEqual({
      maxBitrate: 2_500_000,
      maxFramerate: 30,
    });
    expect(q["1080p30"]!.encoding.maxBitrate).toBe(5_000_000);
    expect(q["1080p60"]!.encoding).toEqual({
      maxBitrate: 8_000_000,
      maxFramerate: 60,
    });
  });

  it("text and slides stay sharp, and every share keeps its frame rate", () => {
    const sharp = screenShareQualities(plus, "detail")["1080p60"]!;
    expect(sharp.contentHint).toBe("detail");
    expect(sharp.degradationPreference).toBe("maintain-framerate");
    const smooth = screenShareQualities(plus, "motion")["1080p60"]!;
    expect(smooth.contentHint).toBe("motion");
    expect(smooth.degradationPreference).toBe("maintain-framerate");
    // smooth is the default: Chrome's screencast mode ("detail") held
    // shares at a few frames a second (owner, 2026-11-27)
    expect(screenShareQualities(plus)["720p30"]!.contentHint).toBe("motion");
  });

  it("offers 1080p at 120 FPS where the server's level allows 120", () => {
    const level3 = screenShareQualities({
      resolution: [1920, 1080],
      framerate: 120,
    });
    expect(Object.keys(level3)).toEqual([
      "720p30",
      "1080p30",
      "1080p60",
      "1080p120",
    ]);
    expect(level3["1080p120"]!.encoding).toEqual({
      maxBitrate: 12_000_000,
      maxFramerate: 120,
    });
    expect(level3["1080p120"]!.frameRate).toBe(120);
    expect(screenShareQualities(plus)["1080p120"]).toBeUndefined();
  });

  it("never offers more than the plan allows", () => {
    const q = screenShareQualities(plus);
    for (const quality of Object.values(q)) {
      expect(quality.width).toBeLessThanOrEqual(1920);
      expect(quality.height).toBeLessThanOrEqual(1080);
      expect(quality.frameRate).toBeLessThanOrEqual(60);
    }
  });
});

describe("resolveQuality", () => {
  it("falls back to the best quality the plan still allows", () => {
    const q = screenShareQualities(free);
    expect(resolveQuality(q, "1080p60").name).toBe("720p30");
    const q30 = screenShareQualities({
      resolution: [1920, 1080],
      framerate: 30,
    });
    expect(resolveQuality(q30, "1080p60").name).toBe("1080p30");
    expect(resolveQuality(screenShareQualities(plus), undefined).name).toBe(
      "720p30",
    );
    expect(resolveQuality(screenShareQualities(plus), "1080p60").name).toBe(
      "1080p60",
    );
    // 120 chosen on a level 3 server, shared later where 60 is the most
    expect(resolveQuality(screenShareQualities(plus), "1080p120").name).toBe(
      "1080p60",
    );
  });
});

describe("capture and publish options", () => {
  it("capture at the chosen quality, not a 640×480 start-up size", () => {
    const high = screenShareQualities(plus)["1080p30"]!;
    expect(captureOptions(high, false)).toEqual({
      resolution: { width: 1920, height: 1080, frameRate: 30 },
      contentHint: "motion",
      audio: false,
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
    });
    expect(publishOptions(high)).toEqual({
      screenShareEncoding: { maxBitrate: 5_000_000, maxFramerate: 30 },
      // one layer: viewers are never moved down to a smaller copy
      simulcast: false,
      degradationPreference: "maintain-framerate",
      // the shared sound: both sides, clear, and quiet parts stay
      audioPreset: { maxBitrate: 128_000 },
      forceStereo: true,
      dtx: false,
      red: false,
    });
  });

  it("asks for system or tab sound only when sharing sound", () => {
    const q = screenShareQualities(plus)["720p30"]!;
    expect(captureOptions(q, { echoCancellation: false })).toMatchObject({
      systemAudio: "include",
      suppressLocalAudioPlayback: false,
    });
    expect(captureOptions(q, false)).not.toHaveProperty("systemAudio");
  });
});

describe("display media cap", () => {
  afterEach(() => setDisplayMediaCap(undefined));

  it("publishes no more pixels than voice-ingress accepts", () => {
    // new accounts: video_resolution = [1080, 720] (777 600 px) < 1280×720
    const low = screenShareQualities({
      resolution: [1080, 720],
      framerate: 30,
    })["720p30"]!;
    const start = publishSafeQuality(low, [1080, 720]);
    expect(start.width * start.height).toBeLessThanOrEqual(1080 * 720);
    expect(start.width / start.height).toBeCloseTo(16 / 9, 2);
    expect((start.width % 2) + (start.height % 2)).toBe(0);
    expect(start.encoding).toEqual(low.encoding);
    // within the plan: unchanged
    const high = screenShareQualities(plus)["1080p30"]!;
    expect(publishSafeQuality(high, [1920, 1080])).toEqual(high);
    // unlimited plans are left alone
    const unlimited = screenShareQualities({
      resolution: [0, 0],
      framerate: 30,
    })["1080p30"]!;
    expect(publishSafeQuality(unlimited, [0, 0])).toEqual(unlimited);
  });

  it("clamps requested constraints but keeps the ideal", () => {
    setDisplayMediaCap({ width: 1280, height: 720, frameRate: 30 });
    expect(
      clampDisplayMediaOptions({
        audio: true,
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: 60,
        },
      }),
    ).toEqual({
      audio: true,
      video: {
        width: { ideal: 1920, max: 1280 },
        height: { ideal: 1080, max: 720 },
        frameRate: { ideal: 60, max: 30 },
      },
    });
  });

  it("leaves calls alone without a cap or video", () => {
    const opts = { video: true };
    expect(clampDisplayMediaOptions(opts)).toBe(opts);
    setDisplayMediaCap({ width: 0, height: 0, frameRate: 15 });
    expect(clampDisplayMediaOptions({ video: true })).toEqual({
      video: { frameRate: { max: 15 } },
    });
    expect(clampDisplayMediaOptions({ audio: true })).toEqual({ audio: true });
  });
});

describe("applyQuality", () => {
  it("forces the encoder caps to follow even when the size is unchanged", async () => {
    const calls: string[] = [];
    const track = {
      lastEncodedDimensions: { width: 1920, height: 1080 },
      mediaStreamTrack: {
        getCapabilities: () => ({
          width: { max: 2560 },
          height: { max: 1440 },
        }),
      },
      applyScreenShareConstraints: vi.fn(async function (this: {
        lastEncodedDimensions?: unknown;
      }) {
        calls.push(`apply dims=${JSON.stringify(this.lastEncodedDimensions)}`);
      }),
      setDegradationPreference: vi.fn(async (p: string) =>
        calls.push(`degradation ${p}`),
      ),
    };
    const motion = screenShareQualities(plus, "motion")["1080p60"]!;
    await applyQuality(
      { videoTrack: track } as unknown as Parameters<typeof applyQuality>[0],
      motion,
    );
    expect(calls).toEqual([
      "apply dims=undefined",
      "degradation maintain-framerate",
    ]);
    expect(track.applyScreenShareConstraints).toHaveBeenCalledWith(
      {
        resolution: { width: 1920, height: 1080, frameRate: 60 },
        contentHint: "motion",
      },
      { maxBitrate: 8_000_000, maxFramerate: 60 },
    );

    const sharp = screenShareQualities(plus, "detail")["720p30"]!;
    await applyQuality(
      { videoTrack: track } as unknown as Parameters<typeof applyQuality>[0],
      sharp,
    );
    expect(track.applyScreenShareConstraints).toHaveBeenLastCalledWith(
      {
        resolution: { width: 1280, height: 720, frameRate: 30 },
        contentHint: "detail",
      },
      { maxBitrate: 2_500_000, maxFramerate: 30 },
    );
  });
});

describe("senderLiveStats", () => {
  it("reports the top layer and why it is limited", async () => {
    const track = {
      getSenderStats: async () => [
        {
          rid: "q",
          frameWidth: 960,
          frameHeight: 540,
          framesPerSecond: 30,
          qualityLimitationReason: "none",
        },
        {
          rid: "h",
          frameWidth: 1920,
          frameHeight: 1080,
          framesPerSecond: 12.4,
          qualityLimitationReason: "bandwidth",
        },
      ],
    };
    expect(
      await senderLiveStats(
        track as unknown as Parameters<typeof senderLiveStats>[0],
      ),
    ).toEqual({
      width: 1920,
      height: 1080,
      fps: 12,
      limitation: "bandwidth",
    });
  });
});

describe("republishCodec", () => {
  it("switches later shares to H.264 once a VP8 video was unpublished", () => {
    const handlers: Record<string, (publication: unknown) => void> = {};
    const room = {
      on: (event: string, fn: (publication: unknown) => void) =>
        (handlers[event] = fn),
    };
    vi.stubGlobal("RTCRtpSender", {
      getCapabilities: () => ({
        codecs: [{ mimeType: "video/VP8" }, { mimeType: "video/H264" }],
      }),
    });
    watchRetiredCodecs(room as unknown as Room);
    watchRetiredCodecs(room as unknown as Room); // registers once
    expect(republishCodec(room as unknown as Room)).toBeUndefined();
    handlers.localTrackUnpublished({ kind: "audio", mimeType: "audio/opus" });
    expect(republishCodec(room as unknown as Room)).toBeUndefined();
    handlers.localTrackUnpublished({ kind: "video", mimeType: "video/H264" });
    expect(republishCodec(room as unknown as Room)).toBeUndefined();
    handlers.localTrackUnpublished({ kind: "video", mimeType: "video/VP8" });
    expect(republishCodec(room as unknown as Room)).toBe("h264");
    vi.unstubAllGlobals();
  });

  it("keeps the default when the browser cannot send H.264", () => {
    const handlers: Record<string, (publication: unknown) => void> = {};
    const room = {
      on: (event: string, fn: (publication: unknown) => void) =>
        (handlers[event] = fn),
    };
    vi.stubGlobal("RTCRtpSender", {
      getCapabilities: () => ({ codecs: [{ mimeType: "video/VP8" }] }),
    });
    watchRetiredCodecs(room as unknown as Room);
    handlers.localTrackUnpublished({ kind: "video" });
    expect(republishCodec(room as unknown as Room)).toBeUndefined();
    vi.unstubAllGlobals();
  });
});

describe("isShareCancelled", () => {
  const err = (name: string, message = "") =>
    Object.assign(new Error(message), { name });
  it("closing the picker is not an error", () => {
    expect(isShareCancelled(err("NotAllowedError", "Permission denied"))).toBe(
      true,
    );
    expect(isShareCancelled(err("AbortError"))).toBe(true);
    expect(isShareCancelled(new Error("anything"), true)).toBe(true);
  });
  it("a refusal by the system is shown", () => {
    expect(
      isShareCancelled(err("NotAllowedError", "Permission denied by system")),
    ).toBe(false);
    expect(isShareCancelled(err("NotReadableError", "Could not start"))).toBe(
      false,
    );
    expect(isShareCancelled("invalid state")).toBe(false);
  });
});

describe("isCaptureBlocked", () => {
  const err = (name: string, message = "") =>
    Object.assign(new Error(message), { name });
  it("a Mac that may not record the screen is explained, not ignored", () => {
    const timeout = err("AbortError", "Timeout starting video source");
    expect(isCaptureBlocked(timeout)).toBe(true);
    expect(isShareCancelled(timeout)).toBe(false);
    expect(
      isCaptureBlocked(err("NotAllowedError", "Permission denied by system")),
    ).toBe(true);
    expect(isCaptureBlocked(err("NotReadableError", "Could not start"))).toBe(
      true,
    );
  });
  it("closing the picker is not a blocked capture", () => {
    expect(isCaptureBlocked(err("NotAllowedError", "Permission denied"))).toBe(
      false,
    );
    expect(isCaptureBlocked(err("AbortError"))).toBe(false);
    expect(isCaptureBlocked("invalid state")).toBe(false);
  });
});

describe("probeSteadyShare", () => {
  const fake = (accepts: boolean) =>
    class {
      addTransceiver() {
        let preference: string | undefined;
        return {
          sender: {
            getParameters: () => ({ degradationPreference: preference }),
            setParameters: async (p: { degradationPreference?: string }) => {
              if (!accepts) throw new TypeError("unknown enum value");
              preference = p.degradationPreference;
            },
          },
        };
      }
      close() {}
    };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  it("keeps size and frame rate where the browser can", async () => {
    vi.stubGlobal("RTCPeerConnection", fake(true));
    const m = await import("./screenShare");
    await m.probeSteadyShare();
    const q = m.screenShareQualities(free)["720p30"]!;
    expect(q.degradationPreference).toBe("maintain-framerate-and-resolution");
  });
  it("keeps the frame rate where it cannot, instead of failing", async () => {
    vi.stubGlobal("RTCPeerConnection", fake(false));
    const m = await import("./screenShare");
    await m.probeSteadyShare();
    const q = m.screenShareQualities(free)["720p30"]!;
    expect(q.degradationPreference).toBe("maintain-framerate");
  });
});

describe("a quality turned to the shared screen's shape", () => {
  it("an upright screen (a phone) gets the box upright", () => {
    expect(orientToFrame(1280, 720, { width: 332, height: 720 })).toEqual([
      720, 1280,
    ]);
  });
  it("a wide screen keeps it", () => {
    expect(orientToFrame(1280, 720, { width: 1920, height: 1080 })).toEqual([
      1280, 720,
    ]);
  });
  it("the source's own size, or no size known, is left alone", () => {
    expect(orientToFrame(0, 0, { width: 332, height: 720 })).toEqual([0, 0]);
    expect(orientToFrame(1280, 720)).toEqual([1280, 720]);
  });
});

describe("commentary room share cap (proposal 0007)", () => {
  it("reads screen_quality of the join answer, and nothing else", () => {
    expect(shareCapOf({ url: "u", token: "t", screen_quality: 720 })).toBe(720);
    expect(shareCapOf({ screen_quality: 1080 })).toBe(1080);
    expect(shareCapOf({ screen_quality: 480 })).toBeUndefined();
    expect(shareCapOf({ url: "u", token: "t" })).toBeUndefined();
    expect(shareCapOf(undefined)).toBeUndefined();
  });

  it("720 publishes 1280x720 at 30 FPS at most, whatever the plan allows", () => {
    const limits = capShareLimits({ resolution: [0, 0], framerate: 120 }, 720);
    expect(limits).toEqual({ resolution: [1280, 720], framerate: 30 });
    const qualities = screenShareQualities(limits);
    expect(Object.keys(qualities)).toEqual(["720p30"]);
    expect(qualities["720p30"]!.encoding.maxFramerate).toBe(30);
  });

  it("1080 publishes 1920x1080 at 60 FPS at most", () => {
    const limits = capShareLimits(
      { resolution: [3840, 2160], framerate: 120 },
      1080,
    );
    expect(limits).toEqual({ resolution: [1920, 1080], framerate: 60 });
    expect(Object.keys(screenShareQualities(limits))).toEqual([
      "720p30",
      "1080p30",
      "1080p60",
    ]);
    // a 120 FPS choice falls to the room's 60
    expect(resolveQuality(screenShareQualities(limits), "1080p120").name).toBe(
      "1080p60",
    );
  });

  it("never raises a plan below the cap, and leaves other calls alone", () => {
    expect(
      capShareLimits({ resolution: [1280, 720], framerate: 30 }, 1080),
    ).toEqual({ resolution: [1280, 720], framerate: 30 });
    const plan = { resolution: [0, 0] as [number, number], framerate: 60 };
    expect(capShareLimits(plan, undefined)).toBe(plan);
  });
});

describe("commentary room: the bitrate cap and voice only", () => {
  it("reads screen_max_bitrate and video from the join answer", () => {
    expect(shareBitrateOf({ screen_max_bitrate: 2_000_000 })).toBe(2_000_000);
    expect(shareBitrateOf({ screen_max_bitrate: 0 })).toBeUndefined();
    expect(shareBitrateOf({})).toBeUndefined();
    expect(voiceOnlyOf({ video: false })).toBe(true);
    expect(voiceOnlyOf({ video: true })).toBe(false);
    // an answer that does not say it is a call with video
    expect(voiceOnlyOf({})).toBe(false);
    // a silent answer (a node move) keeps the room's flag
    expect(videoFlagOf({ video: false })).toBe(false);
    expect(videoFlagOf({ video: true })).toBe(true);
    expect(videoFlagOf({})).toBeUndefined();
    expect(videoFlagOf(null)).toBeUndefined();
  });

  it("no quality sends more than the room's bitrate", () => {
    const limits = capShareLimits(
      { resolution: [0, 0], framerate: 120 },
      1080,
      3_000_000,
    );
    const qualities = screenShareQualities(limits);
    expect(Object.keys(qualities).length).toBeGreaterThan(0);
    for (const quality of Object.values(qualities))
      expect(quality!.encoding.maxBitrate).toBeLessThanOrEqual(3_000_000);
    // below the cap a quality keeps its own
    expect(qualities["720p30"]!.encoding.maxBitrate).toBe(2_500_000);
    expect(qualities["1080p60"]!.encoding.maxBitrate).toBe(3_000_000);
  });

  it("without a bitrate the qualities stay as they were", () => {
    const qualities = screenShareQualities(capShareLimits(plus, undefined));
    expect(qualities["1080p60"]!.encoding.maxBitrate).toBe(8_000_000);
  });
});

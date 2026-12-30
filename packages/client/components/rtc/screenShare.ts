import type {
  LocalTrackPublication,
  LocalVideoTrack,
  Room,
  ScreenShareCaptureOptions,
  TrackPublishOptions,
  VideoCodec,
  VideoEncoding,
} from "livekit-client";

/**
 * Screen share quality profiles and the capture/encoder plumbing behind them.
 *
 * Kept free of Solid/app imports so the real-media harness and unit tests can
 * load it on its own.
 */

/** Size and frame rate of a share */
export type ScreenShareQualityName =
  | "720p30"
  | "1080p30"
  | "1080p60"
  | "1080p120";

/**
 * What is shared, chosen by the person. It sets the track's content hint:
 * "detail" puts the encoder in screen-content mode (crisp letters and lines,
 * no denoising), "motion" tunes it for movement. Under pressure both keep
 * their size and frame rate the same way (see `probeSteadyShare`).
 */
export type ScreenShareContent = "detail" | "motion";

export type ScreenShareQuality = {
  name: ScreenShareQualityName;
  fullName: string;
  width: number;
  height: number;
  frameRate: number;
  /** WebRTC content hint: "detail" is screencast mode, no denoising */
  contentHint: "detail" | "motion";
  /** What the encoder gives up first when bandwidth or CPU run short */
  degradationPreference: RTCDegradationPreference;
  /** The one layer sent: everyone watching gets this size and rate */
  encoding: VideoEncoding;
};

export type ScreenShareLimits = {
  /** [width, height]; 0 = unlimited */
  resolution: [number, number];
  /** highest frame rate the user's plan or the server level allows */
  framerate: number;
  /** most bits per second a share may send (the commentary room's cap) */
  maxBitrate?: number;
};

/** Every quality, smallest first */
export const SCREEN_SHARE_QUALITY_NAMES: ScreenShareQualityName[] = [
  "720p30",
  "1080p30",
  "1080p60",
  "1080p120",
];

/**
 * Qualities the plan allows. 720p 30 FPS always; 1080p when the plan's
 * resolution reaches it; 60 FPS only when Feather or the server's Wings
 * level allow 60, 120 FPS when they allow 120 (level 3;
 * ScreenShareLimits.framerate, see Voice.screenShareLimits).
 */
const STEADY = "maintain-framerate-and-resolution" as RTCDegradationPreference;
let steadyPreference: RTCDegradationPreference = "maintain-framerate";
let steadyProbe: Promise<void> | undefined;

/**
 * Find out once whether this browser keeps a share at the size and frame
 * rate it was asked for ("maintain-framerate-and-resolution", Chromium and
 * the desktop app): a viewer of "720p · 30 FPS" then gets 720p at 30 FPS,
 * and only the sharpness drops when the sender is short of CPU or upload.
 * A browser that does not know the value would refuse the whole share, so
 * it is tried on a throwaway connection first (about 2 ms). Started when a
 * call connects, so it is settled before anyone shares.
 */
export function probeSteadyShare(): Promise<void> {
  steadyProbe ??= (async () => {
    if (typeof RTCPeerConnection === "undefined") return;
    const pc = new RTCPeerConnection();
    try {
      const sender = pc.addTransceiver("video", {
        direction: "sendonly",
      }).sender;
      const parameters = sender.getParameters();
      parameters.degradationPreference = STEADY;
      await sender.setParameters(parameters);
      if (sender.getParameters().degradationPreference === STEADY)
        steadyPreference = STEADY;
    } catch {
      // the frame rate is kept, the size may drop
    } finally {
      pc.close();
    }
  })();
  return steadyProbe;
}

/**
 * The most a commentator may publish in a tournament's commentary room
 * (proposal 0007, "Server cost"): 720 = 1280×720 at 30 FPS (free servers),
 * 1080 = 1920×1080 at 60 FPS (Level 3). The join answer carries it as
 * `screen_quality`; any other call has none.
 */
export type ShareCap = 720 | 1080;

/** `screen_quality` of a join answer; undefined when missing or unknown */
export function shareCapOf(answer: unknown): ShareCap | undefined {
  const value = (answer as { screen_quality?: unknown } | null | undefined)
    ?.screen_quality;
  return value === 720 || value === 1080 ? value : undefined;
}

/**
 * `screen_max_bitrate` of a commentator's join answer (bits per second): the
 * most the commentary room's share may send. Undefined when missing.
 */
export function shareBitrateOf(answer: unknown): number | undefined {
  const value = (answer as { screen_max_bitrate?: unknown } | null | undefined)
    ?.screen_max_bitrate;
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/**
 * `video` of a join answer: false when Zrzur sends a commentary listener
 * the voice only (too many people watching). Any other answer: video.
 */
export function voiceOnlyOf(answer: unknown): boolean {
  return (answer as { video?: unknown } | null | undefined)?.video === false;
}

/**
 * `video` of a join answer as a flag, or undefined when the answer does not
 * say it (a move to another node keeps what the room had)
 */
export function videoFlagOf(answer: unknown): boolean | undefined {
  const video = (answer as { video?: unknown } | null | undefined)?.video;
  return typeof video === "boolean" ? video : undefined;
}

/** Size and frame rate of a cap */
export function shareCapSize(cap: ShareCap) {
  return cap === 720
    ? { width: 1280, height: 720, frameRate: 30 }
    : { width: 1920, height: 1080, frameRate: 60 };
}

/**
 * The plan's limits, lowered to a commentary cap: never above it, never
 * above what the plan already allowed. Without a cap they stay as they are.
 */
export function capShareLimits(
  limits: ScreenShareLimits,
  cap: ShareCap | undefined,
  maxBitrate?: number,
): ScreenShareLimits {
  const withBitrate = maxBitrate
    ? {
        ...limits,
        maxBitrate: Math.min(limits.maxBitrate ?? maxBitrate, maxBitrate),
      }
    : limits;
  if (!cap) return withBitrate;
  const size = shareCapSize(cap);
  const [w, h] = limits.resolution;
  const fits = w !== 0 && h !== 0 && w * h <= size.width * size.height;
  return {
    ...withBitrate,
    resolution: fits ? [w, h] : [size.width, size.height],
    framerate: Math.min(limits.framerate, size.frameRate),
  };
}

export function screenShareQualities(
  limits: ScreenShareLimits,
  content: ScreenShareContent = "motion",
): Partial<Record<ScreenShareQualityName, ScreenShareQuality>> {
  const [maxW, maxH] = limits.resolution;
  const fps60 = limits.framerate >= 60;
  const fps120 = limits.framerate >= 120;
  const allows1080 =
    (maxW === 0 || maxW >= 1920) && (maxH === 0 || maxH >= 1080);
  const base = {
    contentHint: content,
    // The chosen size and frame rate are kept: short of CPU or bandwidth
    // only the sharpness gives way (see `probeSteadyShare`). Where the
    // browser cannot do that, the frame rate is kept and the size lowered;
    // "maintain-resolution" (the old choice for sharp shares) dropped frames
    // instead, so a share fell well below 30 FPS whenever the sender was busy.
    degradationPreference: steadyPreference,
  };

  const qualities: Partial<Record<ScreenShareQualityName, ScreenShareQuality>> =
    {
      "720p30": {
        ...base,
        name: "720p30",
        fullName: "720p · 30 FPS",
        width: 1280,
        height: 720,
        frameRate: 30,
        // 720p at 30 FPS for everyone, held steady: room for motion
        // without the encoder having to drop frames
        encoding: { maxBitrate: 2_500_000, maxFramerate: 30 },
      },
    };

  if (allows1080) {
    qualities["1080p30"] = {
      ...base,
      name: "1080p30",
      fullName: "1080p · 30 FPS",
      width: 1920,
      height: 1080,
      frameRate: 30,
      encoding: { maxBitrate: 5_000_000, maxFramerate: 30 },
    };
    if (fps60) {
      qualities["1080p60"] = {
        ...base,
        name: "1080p60",
        fullName: "1080p · 60 FPS",
        width: 1920,
        height: 1080,
        frameRate: 60,
        encoding: { maxBitrate: 8_000_000, maxFramerate: 60 },
      };
    }
    // level 3 servers (and any plan that allows 120)
    if (fps120) {
      qualities["1080p120"] = {
        ...base,
        name: "1080p120",
        fullName: "1080p · 120 FPS",
        width: 1920,
        height: 1080,
        frameRate: 120,
        encoding: { maxBitrate: 12_000_000, maxFramerate: 120 },
      };
    }
  }

  // the commentary room's bitrate cap: no quality sends more
  const cap = limits.maxBitrate;
  if (cap)
    for (const quality of Object.values(qualities))
      quality!.encoding = {
        ...quality!.encoding,
        maxBitrate: Math.min(quality!.encoding.maxBitrate, cap),
      };

  return qualities;
}

/**
 * A stored quality, or the best one below it that the plan still allows
 * (720p 30 FPS when nothing was stored)
 */
export function resolveQuality(
  qualities: Partial<Record<ScreenShareQualityName, ScreenShareQuality>>,
  name: ScreenShareQualityName | undefined,
): ScreenShareQuality {
  if (name && qualities[name]) return qualities[name]!;
  const wanted = SCREEN_SHARE_QUALITY_NAMES.indexOf(name ?? "720p30");
  // the nearest one below: 120 FPS chosen on a 60 FPS server gives 60
  for (let i = wanted - 1; i >= 0; i--) {
    const quality = qualities[SCREEN_SHARE_QUALITY_NAMES[i]];
    if (quality) return quality;
  }
  return qualities["720p30"]!;
}

/** Capture options for LocalParticipant.setScreenShareEnabled */
export function captureOptions(
  quality: ScreenShareQuality,
  audio: ScreenShareCaptureOptions["audio"],
): ScreenShareCaptureOptions {
  if (!quality.width || !quality.height) {
    // source size: LiveKit drops a 0×0 resolution together with its frame
    // rate, so pass the rate as a plain constraint
    return {
      video: {
        frameRate: quality.frameRate,
      } as ScreenShareCaptureOptions["video"],
      contentHint: quality.contentHint,
      audio,
    };
  }
  return {
    resolution: {
      width: quality.width,
      height: quality.height,
      frameRate: quality.frameRate,
    },
    contentHint: quality.contentHint,
    audio,
    // where the browser allows: offer the whole system's sound with a
    // screen and the tab's sound with a tab, never this tab itself
    ...(audio
      ? { systemAudio: "include" as const, suppressLocalAudioPlayback: false }
      : {}),
    selfBrowserSurface: "exclude",
    surfaceSwitching: "include",
  };
}

/** Bits per second of the sound shared with a screen, both sides together */
export const SHARED_SOUND_BITRATE = 128_000;

/** Publish options matching a quality */
export function publishOptions(
  quality: ScreenShareQuality,
  videoCodec?: VideoCodec,
): TrackPublishOptions {
  return {
    screenShareEncoding: quality.encoding,
    // one layer, the chosen one: with smaller copies the voice server moved
    // viewers down to 720p or 360p whenever their connection dipped, and
    // the share "always lost its quality" (owner, 2026-12-06). Everyone
    // watching gets the size and frame rate the sharer chose.
    simulcast: false,
    degradationPreference: quality.degradationPreference,
    // the shared sound is a game or a film, not a voice: without these it
    // took the microphone's settings (one channel, a voice's bitrate, silence
    // cut). The same values as the desktop app's.
    audioPreset: { maxBitrate: SHARED_SOUND_BITRATE },
    forceStereo: true,
    dtx: false,
    red: false,
    ...(videoCodec ? { videoCodec } : {}),
  };
}

/**
 * Switch a live screen share to a quality: capture size and rate, content
 * hint, degradation preference and the sender's bitrate/frame rate caps.
 */
/**
 * A quality's box turned to the shape of what is shared: an upright screen
 * (a phone) fits 720 × 1280, not 1280 × 720. The box was always landscape,
 * and a phone's screen came out 332 × 720 (owner, 2026-11-29). The same
 * area: the plan's pixel limit holds either way.
 * @param width The quality's width (0: the source's)
 * @param height The quality's height
 * @param frame The size being captured now
 */
export function orientToFrame(
  width: number,
  height: number,
  frame?: { width?: number; height?: number },
): [number, number] {
  const upright =
    !!frame?.width && !!frame.height && frame.height > frame.width;
  return upright && width > height ? [height, width] : [width, height];
}

export async function applyQuality(
  publication: LocalTrackPublication,
  quality: ScreenShareQuality,
) {
  const track = publication.videoTrack as LocalVideoTrack | undefined;
  if (!track) return;
  // The patched applyScreenShareConstraints only recomputes the encoder
  // settings when the frame size changes. A quality with the same size but a
  // different bitrate or frame rate (or a share that already started at the
  // chosen size) would keep the old caps, so force the recompute.
  track.lastEncodedDimensions = undefined;
  // source size: the patch ignores a 0×0 resolution, so ask for the largest
  // size the capture offers
  const capabilities = track.mediaStreamTrack.getCapabilities?.();
  const [width, height] = orientToFrame(
    quality.width,
    quality.height,
    track.mediaStreamTrack.getSettings?.(),
  );
  await track.applyScreenShareConstraints(
    {
      resolution: {
        width: width || capabilities?.width?.max || 0,
        height: height || capabilities?.height?.max || 0,
        frameRate: quality.frameRate,
      },
      contentHint: quality.contentHint,
    },
    quality.encoding,
  );
  await track.setDegradationPreference(quality.degradationPreference);
}

type DisplayMediaCap = { width: number; height: number; frameRate: number };

/**
 * The quality to publish with: voice-ingress removes a user from the call
 * when the video they publish has more pixels than their plan's
 * `video_resolution` (checked once, on track_published). A quality above that
 * area is scaled down (same shape, even sizes); applyQuality raises it after
 * publishing, as the client always did.
 */
export function publishSafeQuality(
  quality: ScreenShareQuality,
  limit: [number, number],
): ScreenShareQuality {
  const [limitW, limitH] = limit;
  const width = quality.width || limitW;
  const height = quality.height || limitH;
  if (!limitW || !limitH || !width || !height) return quality;
  const scale = Math.min(1, Math.sqrt((limitW * limitH) / (width * height)));
  const even = (value: number) => Math.max(2, Math.floor(value / 2) * 2);
  return {
    ...quality,
    width: even(width * scale),
    height: even(height * scale),
  };
}

let cap: DisplayMediaCap | undefined;

/**
 * Hard maximum (width, height, frame rate; 0 = none) for the next
 * getDisplayMedia call, so the published size never trips the server check
 * even when the screen's shape differs from 16:9. Undefined lifts the cap.
 */
export function setDisplayMediaCap(next: DisplayMediaCap | undefined) {
  cap = next;
}

/** Clamp video constraints of a getDisplayMedia call to the current cap */
export function clampDisplayMediaOptions(
  opts: DisplayMediaStreamOptions | undefined,
): DisplayMediaStreamOptions | undefined {
  if (!cap || !opts || !opts.video) return opts;
  const video: MediaTrackConstraints =
    typeof opts.video === "object" ? { ...opts.video } : {};
  if (cap.width > 0) video.width = { ...asRange(video.width), max: cap.width };
  if (cap.height > 0)
    video.height = { ...asRange(video.height), max: cap.height };
  if (cap.frameRate > 0)
    video.frameRate = { ...asRange(video.frameRate), max: cap.frameRate };
  return { ...opts, video };
}

function asRange(
  value: ConstrainULong | ConstrainDouble | undefined,
): ConstrainULongRange | ConstrainDoubleRange {
  if (value === undefined) return {};
  return typeof value === "number" ? { ideal: value } : { ...value };
}

let installed = false;

/** Wrap navigator.mediaDevices.getDisplayMedia once with the cap */
export function installDisplayMediaCap(
  after?: (
    stream: MediaStream,
    opts: DisplayMediaStreamOptions | undefined,
  ) => Promise<MediaStream>,
) {
  if (installed || !navigator.mediaDevices?.getDisplayMedia) return;
  installed = true;
  const original = navigator.mediaDevices.getDisplayMedia;
  navigator.mediaDevices.getDisplayMedia = async function (opts) {
    const clamped = clampDisplayMediaOptions(opts);
    const stream: MediaStream = await original.call(this, clamped);
    return after ? after(stream, clamped) : stream;
  };
}

const watched = new WeakSet<Room>();
const vp8Retired = new WeakSet<Room>();

/**
 * Remember when a VP8 video stops being published in a call.
 *
 * LiveKit 1.9 never negotiates VP8 again on that connection: sharing the
 * screen a second time announced VP8, the server answered without it, the
 * browser fell back to H.264 and viewers never received the new share
 * ("could not find codec for webrtc receiver"). H.264 publishes fine any
 * number of times, so later shares use it (see republishCodec).
 */
export function watchRetiredCodecs(room: Room) {
  if (watched.has(room)) return;
  watched.add(room);
  room.on("localTrackUnpublished", (publication) => {
    if (publication.kind !== "video") return;
    const codec =
      publication.mimeType?.split("/")[1] ??
      (publication.videoTrack as LocalVideoTrack | undefined)?.codec ??
      "vp8";
    if (codec.toLowerCase() === "vp8") vp8Retired.add(room);
  });
}

/** Codec for a new screen share in this call (undefined = room default) */
export function republishCodec(room: Room): VideoCodec | undefined {
  if (!vp8Retired.has(room)) return undefined;
  const h264 = globalThis.RTCRtpSender?.getCapabilities?.("video")?.codecs.some(
    (codec) => codec.mimeType.toLowerCase() === "video/h264",
  );
  return h264 ? "h264" : undefined;
}

/** Live numbers of a screen share as it is really sent or received */
export type ScreenShareLiveStats = {
  width: number;
  height: number;
  fps: number;
  /** why the encoder sends less than asked (sender only) */
  limitation?: "bandwidth" | "cpu" | "other";
};

/** Top simulcast layer actually leaving this client */
export async function senderLiveStats(
  track: LocalVideoTrack,
): Promise<ScreenShareLiveStats | undefined> {
  const layers = await track.getSenderStats();
  const top = layers.reduce<(typeof layers)[number] | undefined>(
    (best, layer) =>
      (layer.frameWidth ?? 0) > (best?.frameWidth ?? 0) ? layer : best,
    undefined,
  );
  if (!top?.frameWidth) return;
  const reason = top.qualityLimitationReason;
  return {
    width: top.frameWidth,
    height: top.frameHeight,
    fps: Math.round(top.framesPerSecond ?? 0),
    limitation:
      reason === "bandwidth" || reason === "cpu" || reason === "other"
        ? reason
        : undefined,
  };
}

/** Short label such as "1920×1080 · 30 FPS" */
export function liveStatsLabel(stats: ScreenShareLiveStats) {
  return `${stats.width}×${stats.height} · ${stats.fps} FPS`;
}

/**
 * Did the capture fail only because the person closed the picker without
 * choosing? That is not an error to show. A refusal by the system (screen
 * recording not allowed for the app) still is.
 * @param pickerClosed the app's own picker (desktop) was closed
 */
export function isShareCancelled(error: unknown, pickerClosed = false) {
  if (pickerClosed) return true;
  if (isCaptureBlocked(error)) return false;
  const name = (error as { name?: unknown } | null)?.name;
  // Chrome: "Permission denied" (picker closed); an AbortError the system
  // did not cause is the picker going away too
  return name === "AbortError" || name === "NotAllowedError";
}

/**
 * Did the system keep the screen from being captured? On a Mac: the app
 * may not record the screen (Privacy & Security), or was allowed but not
 * reopened since. Chrome then says "Permission denied by system", or the
 * capture never starts ("AbortError: Timeout starting video source"). The
 * person chose what to share and nothing happened, so it is explained.
 */
export function isCaptureBlocked(error: unknown) {
  const name = (error as { name?: unknown } | null)?.name;
  const message = String(
    (error as { message?: unknown } | null)?.message ?? "",
  );
  // Firefox: "The request is not allowed by the user agent or the platform
  // in the current context."
  if (name === "NotAllowedError") return /by system|platform/i.test(message);
  if (name === "NotReadableError") return true;
  return (
    name === "AbortError" &&
    /timeout|could not start|starting video source/i.test(message)
  );
}

/**
 * Whether this browser can share a screen at all. Phone browsers (Chrome on
 * Android, Safari on iPhone) cannot: the button was there and did nothing
 * but show an error. People on a phone still watch what others share.
 */
export const canShareScreen =
  typeof navigator !== "undefined" &&
  typeof navigator.mediaDevices?.getDisplayMedia === "function";

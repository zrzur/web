/**
 * Connection details of a call (the panel behind "Voice connected"), from
 * two readings of the browser's WebRTC statistics a second apart. Free of
 * LiveKit and Solid so it can be tested on its own; connectionStatsWatch.ts
 * takes the readings.
 *
 * Packet loss and the good / weak / bad verdict are worked out exactly as
 * the weak-connection watch does (weakNetworkWatch.ts, weakNetwork.ts), so
 * the panel and the call's own steps never disagree about the numbers.
 */
import {
  type NetworkLevel,
  type WeakNetworkSettings,
  rateSample,
} from "./weakNetwork";
import {
  type Reading,
  emptyReading,
  readReport,
  sampleFrom,
} from "./weakNetworkWatch";

/** One WebRTC stats entry, as the browser reports it */
export type StatEntry = Record<string, unknown> & { id: string; type: string };

/** What a track of the call is, for naming it in the panel */
export type TrackLabel = {
  source: "microphone" | "camera" | "screen" | "screen_audio" | "unknown";
  /** Whose it is: undefined for our own */
  who?: string;
  /**
   * What the video should be: for our own share the quality picked, for
   * someone else's the largest layer they publish (no frame rate known)
   */
  target?: VideoTarget;
};

/** A size box and frame rate a video should reach */
export type VideoTarget = { width: number; height: number; fps?: number };

/**
 * Why a screen share is below its target:
 * - upload: our upload is too slow for it (the encoder lowers it)
 * - cpu: our computer cannot encode it fast enough
 * - static: the screen hardly changes, so fewer frames are made (normal)
 * - connection: our download is short, the server sends a smaller layer
 * - sender: frames arrive slower than chosen: a still screen, or the
 *   sharer's upload or computer is short
 */
export type ShareShortfall =
  | "upload"
  | "cpu"
  | "static"
  | "connection"
  | "sender";

/** One reading of every peer connection of the call */
export type StatsSnapshot = {
  /** When it was taken (ms) */
  at: number;
  /** Every entry by id (ids made unique across connections: mergeReports) */
  stats: Map<string, StatEntry>;
};

export type ConnectionType = "udp" | "tcp" | "relay";

export type MediaStream = {
  kind: "audio" | "video";
  direction: "out" | "in";
  label: TrackLabel;
  /** Bits per second over the last reading */
  bitrate?: number;
  /** "Opus", "VP8", "H264", … */
  codec?: string;
  width?: number;
  height?: number;
  fps?: number;
  /** What the browser says holds the sending back ("bandwidth", "cpu") */
  limitation?: string;
  /** Why it is below its target (screen shares only) */
  shortfall?: ShareShortfall;
};

export type ConnectionDetails = {
  /** Round trip time to the voice server (ms) */
  rttMs?: number;
  /** Packet loss since the last reading, worst direction (percent) */
  lossPercent?: number;
  /** Jitter of the voice received, or else of the voice sent (ms) */
  jitterMs?: number;
  /** good / weak / bad by the server's weak-connection thresholds */
  level?: NetworkLevel;
  connection?: ConnectionType;
  /** Transport to the relay (TURN) server, when relayed */
  relayProtocol?: string;
  /** Everything sent and received (bits per second) */
  sendBitrate?: number;
  receiveBitrate?: number;
  streams: MediaStream[];
};

/**
 * One map of the reports of several peer connections. Ids are only unique
 * within one connection, so each gets a prefix, and so does every field
 * that points at another entry (codecId, localCandidateId, …).
 */
export function mergeReports(
  reports: Iterable<unknown>[],
): Map<string, StatEntry> {
  const merged = new Map<string, StatEntry>();
  reports.forEach((report, index) => {
    for (const raw of report) {
      const entry = raw as Record<string, unknown>;
      if (typeof entry?.id !== "string" || typeof entry.type !== "string")
        continue;
      const copy: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(entry))
        copy[key] =
          (key === "id" || key.endsWith("Id")) && typeof value === "string"
            ? `${index}:${value}`
            : value;
      merged.set(copy.id as string, copy as StatEntry);
    }
  });
  return merged;
}

const num = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value);
  return value !== undefined && value !== null && Number.isFinite(parsed)
    ? parsed
    : undefined;
};

/** "audio/opus" → "Opus", "video/VP8" → "VP8" */
export function codecName(mimeType: unknown): string | undefined {
  if (typeof mimeType !== "string") return;
  const name = mimeType.split("/")[1];
  if (!name) return;
  if (name.toLowerCase() === "opus") return "Opus";
  if (name.toLowerCase() === "red") return "RED";
  return name.toUpperCase();
}

/** The candidate pair in use on each connection */
function selectedPairs(stats: Map<string, StatEntry>): StatEntry[] {
  const pairs: StatEntry[] = [];
  const seen = new Set<string>();
  for (const entry of stats.values()) {
    if (entry.type !== "transport") continue;
    const pair =
      typeof entry.selectedCandidatePairId === "string"
        ? stats.get(entry.selectedCandidatePairId)
        : undefined;
    if (pair && !seen.has(pair.id)) {
      seen.add(pair.id);
      pairs.push(pair);
    }
  }
  if (pairs.length) return pairs;
  // Firefox has no transport entry: the nominated pair that works
  for (const entry of stats.values())
    if (
      entry.type === "candidate-pair" &&
      entry.nominated &&
      entry.state === "succeeded"
    )
      pairs.push(entry);
  return pairs;
}

/** UDP, TCP, or relayed through TURN (and how it reaches the relay) */
export function connectionOf(
  stats: Map<string, StatEntry>,
  pair: StatEntry | undefined,
): { connection?: ConnectionType; relayProtocol?: string } {
  if (!pair) return {};
  const local =
    typeof pair.localCandidateId === "string"
      ? stats.get(pair.localCandidateId)
      : undefined;
  const remote =
    typeof pair.remoteCandidateId === "string"
      ? stats.get(pair.remoteCandidateId)
      : undefined;
  if (local?.candidateType === "relay" || remote?.candidateType === "relay") {
    const protocol = local?.relayProtocol ?? local?.protocol;
    return {
      connection: "relay",
      relayProtocol:
        typeof protocol === "string" ? protocol.toUpperCase() : undefined,
    };
  }
  const protocol = String(local?.protocol ?? remote?.protocol ?? "");
  if (protocol.toLowerCase() === "tcp") return { connection: "tcp" };
  if (protocol.toLowerCase() === "udp") return { connection: "udp" };
  return {};
}

/** Bits per second of a byte counter between two readings */
function rate(
  before: number | undefined,
  now: number | undefined,
  seconds: number,
) {
  if (before === undefined || now === undefined || seconds <= 0) return;
  if (now < before) return;
  return ((now - before) * 8) / seconds;
}

function readingOf(stats: Map<string, StatEntry>): Reading {
  const reading = emptyReading();
  readReport(reading, stats.values());
  return reading;
}

/**
 * The details from a reading and the one before (rates and loss need two;
 * the first reading alone gives the rest)
 *
 * @param labels What each track is, by its MediaStreamTrack id
 */
export function summarize(
  before: StatsSnapshot | undefined,
  now: StatsSnapshot,
  labels: Map<string, TrackLabel>,
  settings: WeakNetworkSettings,
): ConnectionDetails {
  const { stats } = now;
  const seconds = before ? (now.at - before.at) / 1000 : 0;
  const old = (id: string) => before?.stats.get(id);

  // round trip time: the slowest connection in use
  const pairs = selectedPairs(stats);
  let rttMs: number | undefined;
  for (const pair of pairs) {
    const rtt = num(pair.currentRoundTripTime);
    if (rtt !== undefined && rtt > 0) rttMs = Math.max(rttMs ?? 0, rtt * 1000);
  }
  // no pair reports it yet: what the server says about our streams
  if (rttMs === undefined)
    for (const entry of stats.values()) {
      const rtt = num(entry.roundTripTime);
      if (entry.type === "remote-inbound-rtp" && rtt !== undefined && rtt > 0)
        rttMs = Math.max(rttMs ?? 0, rtt * 1000);
    }

  // the same loss the weak-connection watch counts
  const sample = sampleFrom(
    before ? readingOf(before.stats) : undefined,
    readingOf(stats),
    undefined,
    now.at,
  );
  const lossPercent = sample.lossPercent ?? (before ? 0 : undefined);
  const level =
    rttMs === undefined && lossPercent === undefined
      ? undefined
      : rateSample({ at: now.at, rttMs, lossPercent }, settings);

  // streams: inbound by track, outbound by media source (simulcast sends
  // several layers of one camera)
  const streams: MediaStream[] = [];
  let jitterIn: number | undefined;
  let jitterUp: number | undefined;
  let sendBitrate: number | undefined;
  let receiveBitrate: number | undefined;
  const outBySource = new Map<string, MediaStream & { area: number }>();

  for (const entry of stats.values()) {
    const kind = entry.kind === "video" ? "video" : "audio";
    if (entry.type === "inbound-rtp") {
      const jitter = num(entry.jitter);
      if (kind === "audio" && jitter !== undefined)
        jitterIn = Math.max(jitterIn ?? 0, jitter * 1000);
      const bitrate = rate(
        num(old(entry.id)?.bytesReceived),
        num(entry.bytesReceived),
        seconds,
      );
      if (bitrate !== undefined)
        receiveBitrate = (receiveBitrate ?? 0) + bitrate;
      const track = String(entry.trackIdentifier ?? "");
      streams.push({
        kind,
        direction: "in",
        label: labels.get(track) ?? { source: "unknown" },
        bitrate,
        codec: codecOf(stats, entry),
        width: num(entry.frameWidth),
        height: num(entry.frameHeight),
        fps: num(entry.framesPerSecond),
      });
    } else if (entry.type === "outbound-rtp") {
      const bitrate = rate(
        num(old(entry.id)?.bytesSent),
        num(entry.bytesSent),
        seconds,
      );
      if (bitrate !== undefined) sendBitrate = (sendBitrate ?? 0) + bitrate;
      // a layer dynacast paused sends nothing and does not count
      const active = entry.active !== false;
      const source =
        typeof entry.mediaSourceId === "string"
          ? stats.get(entry.mediaSourceId)
          : undefined;
      const key = source?.id ?? entry.id;
      const track = String(source?.trackIdentifier ?? "");
      const width = active ? num(entry.frameWidth) : undefined;
      const height = active ? num(entry.frameHeight) : undefined;
      const area = (width ?? 0) * (height ?? 0);
      const stream = outBySource.get(key) ?? {
        kind,
        direction: "out" as const,
        label: labels.get(track) ?? { source: "unknown" as const },
        area: -1,
      };
      if (bitrate !== undefined)
        stream.bitrate = (stream.bitrate ?? 0) + bitrate;
      stream.codec ??= codecOf(stats, entry);
      // the largest layer that is sent is what others can see at best
      if (area > stream.area) {
        stream.area = area;
        stream.width = width;
        stream.height = height;
        stream.fps = num(entry.framesPerSecond);
        const reason = entry.qualityLimitationReason;
        stream.limitation =
          typeof reason === "string" && reason !== "none" ? reason : undefined;
      }
      outBySource.set(key, stream);
    } else if (entry.type === "remote-inbound-rtp" && kind === "audio") {
      const jitter = num(entry.jitter);
      if (jitter !== undefined)
        jitterUp = Math.max(jitterUp ?? 0, jitter * 1000);
    }
  }
  for (const { area: _area, ...stream } of outBySource.values())
    streams.push(stream);
  for (const stream of streams) stream.shortfall = shareShortfall(stream);

  return {
    rttMs,
    lossPercent,
    jitterMs: jitterIn ?? jitterUp,
    level,
    ...connectionOf(stats, pairs[0]),
    sendBitrate,
    receiveBitrate,
    streams,
  };
}

/** Below this share of the target size, a picture counts as smaller */
const SIZE_SLACK = 0.85;
/** Below this share of the target frame rate, it counts as slower */
const FPS_SLACK = 0.8;

/**
 * Whether a screen share is below its target, and why. Size is compared
 * long side to long side, short to short: the target is a box, and a
 * shared window or an upright phone screen fills it only one way.
 */
export function shareShortfall(
  stream: MediaStream,
): ShareShortfall | undefined {
  const target = stream.label.target;
  if (stream.label.source !== "screen" || !target) return;
  if (!stream.width || !stream.height) return;
  const long = Math.max(stream.width, stream.height);
  const short = Math.min(stream.width, stream.height);
  const targetLong = Math.max(target.width, target.height);
  const targetShort = Math.min(target.width, target.height);
  const smaller = Math.max(long / targetLong, short / targetShort) < SIZE_SLACK;
  const slower =
    target.fps !== undefined &&
    stream.fps !== undefined &&
    stream.fps < target.fps * FPS_SLACK;
  if (!smaller && !slower) return;

  if (stream.direction === "out") {
    if (stream.limitation === "bandwidth") return "upload";
    if (stream.limitation === "cpu") return "cpu";
    // nothing holds it back: the screen simply did not change
    return slower && !smaller ? "static" : undefined;
  }
  return smaller ? "connection" : "sender";
}

function codecOf(stats: Map<string, StatEntry>, entry: StatEntry) {
  const codec =
    typeof entry.codecId === "string" ? stats.get(entry.codecId) : undefined;
  return codecName(codec?.mimeType);
}

/** Readings the ping shown is the average of */
export const PING_AVERAGE_OF = 5;

/**
 * The details with the ping averaged over the last few readings (and the
 * verdict taken from that). One reading is a single check of the
 * connection: one late answer on a jittery Wi-Fi would call a fine call
 * weak for a second.
 *
 * @param recent Round trip times of the readings before, oldest first
 */
export function withAveragePing(
  details: ConnectionDetails,
  recent: number[],
  settings: WeakNetworkSettings,
): ConnectionDetails {
  if (details.rttMs === undefined) return details;
  const window = [...recent, details.rttMs].slice(-PING_AVERAGE_OF);
  const rttMs = window.reduce((sum, rtt) => sum + rtt, 0) / window.length;
  return {
    ...details,
    rttMs,
    level: rateSample(
      { at: 0, rttMs, lossPercent: details.lossPercent },
      settings,
    ),
  };
}

/** "1:05" or "1:02:05" */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

/** Bitrate in kbps under a megabit, Mbps above */
export function formatBitrate(bps: number | undefined): string | undefined {
  if (bps === undefined) return;
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  return `${Math.round(bps / 1000)} kbps`;
}

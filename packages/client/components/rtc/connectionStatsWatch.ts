/**
 * Reads a call's connection details about once a second, only while the
 * details panel is open (see connectionStats.ts for what is worked out).
 *
 * The statistics come from LiveKit's peer connections (one with
 * singlePeerConnection, else a publisher and a subscriber). Their track
 * ids are matched to the room's tracks so the panel can say whose camera
 * or screen a stream is.
 */
import type { Room } from "livekit-client";

import {
  type ConnectionDetails,
  type StatsSnapshot,
  type TrackLabel,
  type VideoTarget,
  PING_AVERAGE_OF,
  mergeReports,
  summarize,
  withAveragePing,
} from "./connectionStats";
import type { WeakNetworkSettings } from "./weakNetwork";

export const DETAILS_EVERY_MS = 1000;

type Transport = { getStats?: () => Promise<RTCStatsReport> | undefined };
type WithTransports = {
  engine?: {
    pcManager?: { publisher?: Transport; subscriber?: Transport };
  };
};

const SOURCES: Record<string, TrackLabel["source"]> = {
  microphone: "microphone",
  camera: "camera",
  screen_share: "screen",
  screen_share_audio: "screen_audio",
};

type Publication = {
  source?: string;
  track?: { mediaStreamTrack?: MediaStreamTrack };
  /** The largest layer published (someone else's track) */
  dimensions?: { width: number; height: number };
};

/**
 * Every track of the room by its MediaStreamTrack id
 *
 * @param ownShare The quality our own screen is shared at, as picked
 */
export function trackLabels(
  room: Room,
  ownShare?: VideoTarget,
): Map<string, TrackLabel> {
  const labels = new Map<string, TrackLabel>();
  const add = (publication: Publication, who?: string) => {
    const id = publication.track?.mediaStreamTrack?.id;
    if (!id) return;
    const source = SOURCES[publication.source ?? ""] ?? "unknown";
    const mine = who === undefined;
    const target =
      source !== "screen"
        ? undefined
        : mine
          ? ownShare
          : publication.dimensions?.width && publication.dimensions.height
            ? {
                width: publication.dimensions.width,
                height: publication.dimensions.height,
              }
            : undefined;
    labels.set(id, { source, who, ...(target ? { target } : {}) });
  };
  for (const publication of room.localParticipant.trackPublications.values())
    add(publication as Publication);
  for (const participant of room.remoteParticipants.values())
    for (const publication of participant.trackPublications.values())
      add(publication as Publication, participant.name || participant.identity);
  return labels;
}

async function snapshot(room: Room, at: number): Promise<StatsSnapshot> {
  const manager = (room as unknown as WithTransports).engine?.pcManager;
  const transports = [manager?.publisher, manager?.subscriber].filter(
    (transport, index, all): transport is Transport =>
      !!transport && all.indexOf(transport) === index,
  );
  const reports = await Promise.all(
    transports.map(async (transport) => {
      try {
        const report = await transport.getStats?.();
        return report ? [...report.values()] : [];
      } catch {
        // a connection that just closed has nothing to say
        return [];
      }
    }),
  );
  return { at, stats: mergeReports(reports) };
}

/**
 * Start reading. Calls `onDetails` with every reading (the first one right
 * away); returns the function that stops it.
 */
export function watchConnectionStats(
  room: Room,
  settings: WeakNetworkSettings,
  /** The details (ping averaged) and this reading's own round trip time */
  onDetails: (details: ConnectionDetails, rawRttMs?: number) => void,
  options: {
    every?: number;
    now?: () => number;
    /** The quality our own screen is shared at, read at every reading */
    ownShare?: () => VideoTarget | undefined;
  } = {},
) {
  const now = options.now ?? (() => Date.now());
  let before: StatsSnapshot | undefined;
  /** Round trip times of the last readings, for the average */
  let recent: number[] = [];
  let stopped = false;
  let busy = false;

  const tick = async () => {
    if (stopped || busy) return;
    busy = true;
    try {
      const current = await snapshot(room, now());
      if (stopped) return;
      const details = summarize(
        before,
        current,
        trackLabels(room, options.ownShare?.()),
        settings,
      );
      onDetails(withAveragePing(details, recent, settings), details.rttMs);
      if (details.rttMs !== undefined)
        recent = [...recent, details.rttMs].slice(-PING_AVERAGE_OF);
      before = current;
    } finally {
      busy = false;
    }
  };

  void tick();
  const timer = setInterval(
    () => void tick(),
    options.every ?? DETAILS_EVERY_MS,
  );
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

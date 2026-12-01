import { describe, expect, it } from "vitest";

import {
  type StatsSnapshot,
  type TrackLabel,
  codecName,
  connectionOf,
  formatBitrate,
  formatDuration,
  mergeReports,
  shareShortfall,
  summarize,
  withAveragePing,
} from "./connectionStats";
import { nodeCity, nodeForUrl } from "./voiceNodes";
import { DEFAULT_WEAK_NETWORK } from "./weakNetwork";

/** One peer connection's report at a moment, built from a few counters */
function report(options: {
  rtt?: number;
  bytesSent?: number;
  bytesReceived?: number;
  received?: number;
  lost?: number;
  jitter?: number;
  videoBytes?: number[];
  relay?: boolean;
  protocol?: string;
}) {
  return [
    { id: "T", type: "transport", selectedCandidatePairId: "CP" },
    {
      id: "CP",
      type: "candidate-pair",
      nominated: true,
      state: "succeeded",
      localCandidateId: "L",
      remoteCandidateId: "R",
      currentRoundTripTime: options.rtt,
    },
    {
      id: "L",
      type: "local-candidate",
      candidateType: options.relay ? "relay" : "srflx",
      protocol: options.protocol ?? "udp",
      relayProtocol: options.relay ? "tls" : undefined,
    },
    {
      id: "R",
      type: "remote-candidate",
      candidateType: "host",
      protocol: "udp",
    },
    { id: "Copus", type: "codec", mimeType: "audio/opus" },
    { id: "Cvp8", type: "codec", mimeType: "video/VP8" },
    { id: "MS1", type: "media-source", kind: "audio", trackIdentifier: "mic" },
    { id: "MS2", type: "media-source", kind: "video", trackIdentifier: "cam" },
    {
      id: "O1",
      type: "outbound-rtp",
      kind: "audio",
      ssrc: 1,
      mediaSourceId: "MS1",
      codecId: "Copus",
      bytesSent: options.bytesSent ?? 0,
      packetsSent: (options.bytesSent ?? 0) / 100,
    },
    // simulcast: the camera in two layers
    ...(options.videoBytes ?? []).map((bytes, index) => ({
      id: `OV${index}`,
      type: "outbound-rtp",
      kind: "video",
      ssrc: 10 + index,
      mediaSourceId: "MS2",
      codecId: "Cvp8",
      bytesSent: bytes,
      frameWidth: index ? 1280 : 320,
      frameHeight: index ? 720 : 180,
      framesPerSecond: index ? 30 : 15,
    })),
    {
      id: "I1",
      type: "inbound-rtp",
      kind: "audio",
      ssrc: 2,
      trackIdentifier: "their-mic",
      codecId: "Copus",
      bytesReceived: options.bytesReceived ?? 0,
      packetsReceived: options.received ?? 0,
      packetsLost: options.lost ?? 0,
      jitter: options.jitter,
    },
  ];
}

const labels = new Map<string, TrackLabel>([
  ["mic", { source: "microphone" }],
  ["cam", { source: "camera" }],
  ["their-mic", { source: "microphone", who: "Rana" }],
]);

const snap = (at: number, ...reports: unknown[][]): StatsSnapshot => ({
  at,
  stats: mergeReports(reports),
});

describe("connection details", () => {
  it("reads ping, codec and connection type from one reading", () => {
    const details = summarize(
      undefined,
      snap(0, report({ rtt: 0.034, jitter: 0.003 })),
      labels,
      DEFAULT_WEAK_NETWORK,
    );
    expect(details.rttMs).toBeCloseTo(34);
    expect(details.jitterMs).toBeCloseTo(3);
    expect(details.connection).toBe("udp");
    expect(details.level).toBe("good");
    // rates need two readings
    expect(details.sendBitrate).toBeUndefined();
    expect(details.lossPercent).toBeUndefined();
    expect(details.streams.find((s) => s.direction === "out")?.codec).toBe(
      "Opus",
    );
  });

  it("works out bitrates and loss between two readings", () => {
    const before = snap(
      0,
      report({ rtt: 0.05, bytesSent: 0, bytesReceived: 0, received: 0 }),
    );
    const now = snap(
      1000,
      report({
        rtt: 0.05,
        bytesSent: 8000,
        bytesReceived: 12_000,
        received: 90,
        lost: 10,
      }),
    );
    const details = summarize(before, now, labels, DEFAULT_WEAK_NETWORK);
    expect(details.sendBitrate).toBe(64_000);
    expect(details.receiveBitrate).toBe(96_000);
    expect(details.lossPercent).toBeCloseTo(10);
    // 10 % loss is over the weak threshold (5 %), under bad (15 %)
    expect(details.level).toBe("weak");
    const incoming = details.streams.find((s) => s.direction === "in");
    expect(incoming?.label).toEqual({ source: "microphone", who: "Rana" });
  });

  it("calls a slow round trip bad by the server's numbers", () => {
    const details = summarize(
      undefined,
      snap(0, report({ rtt: 0.9 })),
      labels,
      DEFAULT_WEAK_NETWORK,
    );
    expect(details.level).toBe("bad");
    const custom = summarize(undefined, snap(0, report({ rtt: 0.9 })), labels, {
      ...DEFAULT_WEAK_NETWORK,
      weak_rtt_ms: 1000,
      bad_rtt_ms: 2000,
    });
    expect(custom.level).toBe("good");
  });

  it("shows a simulcast camera as one stream at its largest layer", () => {
    const details = summarize(
      snap(0, report({ videoBytes: [0, 0] })),
      snap(2000, report({ videoBytes: [25_000, 250_000] })),
      labels,
      DEFAULT_WEAK_NETWORK,
    );
    const video = details.streams.filter((s) => s.kind === "video");
    expect(video).toHaveLength(1);
    expect(video[0]).toMatchObject({
      direction: "out",
      label: { source: "camera" },
      width: 1280,
      height: 720,
      fps: 30,
      codec: "VP8",
      bitrate: 1_100_000,
    });
  });

  it("tells a relayed connection and TCP apart", () => {
    const relayed = mergeReports([report({ relay: true })]);
    expect(connectionOf(relayed, relayed.get("0:CP"))).toEqual({
      connection: "relay",
      relayProtocol: "TLS",
    });
    const tcp = mergeReports([report({ protocol: "tcp" })]);
    expect(connectionOf(tcp, tcp.get("0:CP")).connection).toBe("tcp");
  });

  it("keeps two connections' ids apart when merging", () => {
    const merged = mergeReports([report({ rtt: 0.02 }), report({ rtt: 0.08 })]);
    expect(merged.get("1:CP")?.localCandidateId).toBe("1:L");
    // the slower of the two counts
    expect(
      summarize(
        undefined,
        { at: 0, stats: merged },
        labels,
        DEFAULT_WEAK_NETWORK,
      ).rttMs,
    ).toBeCloseTo(80);
  });

  it("names codecs, nodes and numbers", () => {
    expect(codecName("audio/opus")).toBe("Opus");
    expect(codecName("video/H264")).toBe("H264");
    expect(codecName(undefined)).toBeUndefined();
    expect(nodeCity("fra")).toBe("frankfurt");
    expect(nodeCity("fra2")).toBe("frankfurt");
    expect(nodeCity("xyz")).toBeUndefined();
    const nodes = [
      { name: "fra", public_url: "wss://fra.voice.zrzur.com" },
      { name: "ams", public_url: "wss://ams.voice.zrzur.com" },
    ];
    expect(nodeForUrl(nodes, "wss://ams.voice.zrzur.com/")?.name).toBe("ams");
    expect(nodeForUrl(nodes, "wss://other.example")).toBeUndefined();
    expect(formatDuration(65_000)).toBe("1:05");
    expect(formatDuration(3_725_000)).toBe("1:02:05");
    expect(formatBitrate(64_000)).toBe("64 kbps");
    expect(formatBitrate(1_250_000)).toBe("1.3 Mbps");
  });

  it("averages the ping so one late answer does not call a call weak", () => {
    const spike = {
      rttMs: 494,
      lossPercent: 0,
      level: "weak" as const,
      streams: [],
    };
    const shown = withAveragePing(
      spike,
      [36, 40, 38, 42],
      DEFAULT_WEAK_NETWORK,
    );
    expect(shown.rttMs).toBeCloseTo(130);
    expect(shown.level).toBe("good");
    // a connection that stays slow is still called so
    const slow = withAveragePing(
      spike,
      [450, 480, 470, 500],
      DEFAULT_WEAK_NETWORK,
    );
    expect(slow.level).toBe("weak");
    // only the last few readings count
    expect(
      withAveragePing(
        { rttMs: 10, streams: [] },
        [900, 10, 10, 10, 10],
        DEFAULT_WEAK_NETWORK,
      ).rttMs,
    ).toBe(10);
  });

  describe("screen shares below the chosen quality", () => {
    const share = (
      direction: "out" | "in",
      width: number,
      height: number,
      fps: number,
      limitation?: string,
    ) => ({
      kind: "video" as const,
      direction,
      width,
      height,
      fps,
      limitation,
      label: {
        source: "screen" as const,
        target: { width: 1920, height: 1080, fps: 60 },
      },
    });

    it("says nothing when it is at the chosen quality", () => {
      expect(shareShortfall(share("out", 1920, 1080, 58))).toBeUndefined();
      // a 16:10 screen fills the box one way only
      expect(shareShortfall(share("out", 1728, 1080, 60))).toBeUndefined();
      // an upright phone screen in a landscape box
      expect(
        shareShortfall({
          ...share("out", 1080, 1920, 60),
        }),
      ).toBeUndefined();
    });

    it("names the sender's upload or computer", () => {
      expect(shareShortfall(share("out", 1280, 720, 60, "bandwidth"))).toBe(
        "upload",
      );
      expect(shareShortfall(share("out", 1920, 1080, 20, "cpu"))).toBe("cpu");
    });

    it("calls few frames on a still screen normal", () => {
      expect(shareShortfall(share("out", 1920, 1080, 3))).toBe("static");
    });

    it("names the viewer's connection for a smaller picture received", () => {
      expect(shareShortfall(share("in", 640, 360, 30))).toBe("connection");
      expect(shareShortfall(share("in", 1920, 1080, 4))).toBe("sender");
    });

    it("leaves cameras alone", () => {
      expect(
        shareShortfall({
          ...share("in", 320, 180, 5),
          label: { source: "camera", target: { width: 1280, height: 720 } },
        }),
      ).toBeUndefined();
    });

    it("finds the reason in the stats of the largest layer sent", () => {
      const details = summarize(
        undefined,
        snap(0, [
          {
            id: "MS",
            type: "media-source",
            kind: "video",
            trackIdentifier: "scr",
          },
          {
            id: "O1",
            type: "outbound-rtp",
            kind: "video",
            ssrc: 5,
            mediaSourceId: "MS",
            frameWidth: 1280,
            frameHeight: 720,
            framesPerSecond: 60,
            qualityLimitationReason: "bandwidth",
          },
        ]),
        new Map([
          [
            "scr",
            {
              source: "screen" as const,
              target: { width: 1920, height: 1080, fps: 60 },
            },
          ],
        ]),
        DEFAULT_WEAK_NETWORK,
      );
      expect(details.streams[0]).toMatchObject({
        limitation: "bandwidth",
        shortfall: "upload",
      });
    });
  });
});

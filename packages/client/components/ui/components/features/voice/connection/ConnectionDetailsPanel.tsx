import {
  type JSX,
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Room } from "livekit-client";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type ConnectionDetails,
  type MediaStream,
  type VideoTarget,
  formatBitrate,
  formatDuration,
} from "@revolt/rtc/connectionStats";
import { watchConnectionStats } from "@revolt/rtc/connectionStatsWatch";
import type { VoiceConnection } from "@revolt/rtc/state";
import {
  type NetworkLevel,
  weakNetworkSettings,
} from "@revolt/rtc/weakNetwork";
import { Icon } from "@revolt/ui/icons/Icon";

import { CallEncryptionLock } from "../callCard/CallEncryptionLock";
import { useVoiceRegion } from "./voiceRegion";

/** Round trip times kept for the little graph (one a second) */
const HISTORY = 60;

/**
 * The call's connection, the way "Voice connected" opens it: the voice
 * server, ping, loss, jitter and a verdict by the server's weak-connection
 * thresholds, how it is connected, and what is sent and received. Reads
 * the statistics once a second, only while open.
 *
 * Voice server       Frankfurt (fra)
 * Connected for      12:04
 * Ping   ▁▂▁▁▃▁▁     34 ms
 * Packet loss        0.0 %
 * Jitter             3 ms
 * Connection         UDP
 * Voice   sending    64 kbps · Opus
 *         receiving  96 kbps · Opus
 * Video   Your camera   1280×720 · 30 fps · 1.2 Mbps · VP8
 */
export default function ConnectionDetailsPanel(props: {
  room: Room;
  connection: VoiceConnection | undefined;
  onClose: () => void;
  /** The quality our own screen is shared at, as picked */
  ownShare?: () => VideoTarget | undefined;
  /** The call's weak-connection level (it lowers received video itself) */
  network?: () => NetworkLevel;
}) {
  const { t } = useLingui();
  const client = useClient();
  const regionOf = useVoiceRegion();

  const config = () =>
    client().configuration?.features as
      | {
          livekit?: { nodes?: { name: string; public_url: string }[] };
          voice_weak_network?: Parameters<typeof weakNetworkSettings>[0];
        }
      | undefined;
  const settings = weakNetworkSettings(config()?.voice_weak_network);
  const server = createMemo(() =>
    regionOf(config()?.livekit?.nodes, props.connection?.url),
  );

  const [details, setDetails] = createSignal<ConnectionDetails>();
  const [history, setHistory] = createSignal<number[]>([]);
  const [now, setNow] = createSignal(Date.now());

  onMount(() => {
    const stop = watchConnectionStats(
      props.room,
      settings,
      (next, raw) => {
        setDetails(next);
        setNow(Date.now());
        // the graph shows every reading; the number is their average
        if (raw !== undefined)
          setHistory((list) => [...list, raw].slice(-HISTORY));
      },
      { ownShare: () => props.ownShare?.() },
    );
    onCleanup(stop);
  });

  const levelText = () => {
    switch (details()?.level) {
      case "good":
        return t`Good`;
      case "weak":
        return t`Weak`;
      case "bad":
        return t`Bad`;
      default:
        return t`Measuring…`;
    }
  };

  const connectionText = () => {
    const current = details();
    switch (current?.connection) {
      case "udp":
        return "UDP";
      case "tcp":
        return "TCP";
      case "relay": {
        const protocol = current.relayProtocol ?? "";
        return protocol ? t`Relay (TURN, ${protocol})` : t`Relay (TURN)`;
      }
    }
  };

  const streamName = (stream: MediaStream) => {
    const who = stream.label.who ?? "";
    const mine = stream.direction === "out";
    switch (stream.label.source) {
      case "camera":
        return mine ? t`Your camera` : t`${who}'s camera`;
      case "screen":
        return mine ? t`Your screen` : t`${who}'s screen`;
      default:
        return mine ? t`Your video` : t`${who}'s video`;
    }
  };

  const audio = (direction: "out" | "in") => {
    const streams = (details()?.streams ?? []).filter(
      (stream) => stream.kind === "audio" && stream.direction === direction,
    );
    if (!streams.length) return;
    const bitrate = streams.some((stream) => stream.bitrate !== undefined)
      ? streams.reduce((sum, stream) => sum + (stream.bitrate ?? 0), 0)
      : undefined;
    const codec = streams.find((stream) => stream.codec)?.codec;
    return join([formatBitrate(bitrate), codec]);
  };

  const videos = () =>
    (details()?.streams ?? []).filter((stream) => stream.kind === "video");

  const videoLine = (stream: MediaStream) =>
    join([
      stream.width && stream.height
        ? `${stream.width}×${stream.height}`
        : undefined,
      stream.fps !== undefined ? `${Math.round(stream.fps)} fps` : undefined,
      formatBitrate(stream.bitrate),
      stream.codec,
    ]) || t`Paused`;

  const targetLine = (target: VideoTarget) =>
    [
      `${target.width}×${target.height}`,
      target.fps ? `${target.fps} fps` : undefined,
    ]
      .filter(Boolean)
      .join(" · ");

  /** Why a screen share is below what was chosen, in words */
  const shortfallText = (stream: MediaStream) => {
    switch (stream.shortfall) {
      case "upload":
        return t`Lower: your upload is too slow for this quality.`;
      case "cpu":
        return t`Lower: your computer can't encode this quality fast enough.`;
      case "static":
        return t`Fewer frames: the screen hardly changes, so fewer are sent. This is normal.`;
      case "connection":
        // on a weak connection the call lowers others' video itself
        return props.network && props.network() !== "good"
          ? t`Lower: your connection is weak, so the call receives video at a lower quality.`
          : t`Lower: your connection can't take the full quality right now, so the server sends a smaller version.`;
      case "sender":
        return t`Fewer frames: the screen hardly changes, or the sharer's upload or computer is short.`;
    }
  };

  const ms = (value: number | undefined) =>
    value === undefined ? "—" : `${Math.round(value)} ms`;

  return (
    <Box
      role="dialog"
      aria-label={t`Connection details`}
      data-connection-details
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          props.onClose();
        }
      }}
    >
      <Head>
        <HeadTitle>
          <Trans>Connection details</Trans>
          {/* the connection's state is three bars, as on a phone: a word
              in a coloured pill read as a template (owner, 2026-12-06) */}
          <Bars
            role="img"
            aria-label={levelText()}
            title={levelText()}
            data-level={details()?.level ?? "unknown"}
            data-testid="level"
          >
            <i />
            <i />
            <i />
          </Bars>
        </HeadTitle>
        <Close type="button" aria-label={t`Close`} onClick={props.onClose}>
          <Icon name="x" size={16} />
        </Close>
      </Head>

      <Rows>
        <Row label={t`Voice server`}>
          <span data-testid="server">
            {[
              server().region,
              server().node && server().region !== server().node?.toUpperCase()
                ? `(${server().node})`
                : undefined,
            ]
              .filter(Boolean)
              .join(" ") || "—"}
          </span>
        </Row>
        <Row label={t`Connected for`}>
          <span dir="ltr" data-testid="since">
            {props.connection
              ? formatDuration(now() - props.connection.since)
              : "—"}
          </span>
        </Row>
        <Row label={t`Ping`}>
          <PingCell>
            <Sparkline values={history()} />
            <span dir="ltr" data-testid="ping">
              {ms(details()?.rttMs)}
            </span>
          </PingCell>
        </Row>
        <Row label={t`Packet loss`}>
          <span dir="ltr" data-testid="loss">
            {details()?.lossPercent === undefined
              ? "—"
              : `${details()!.lossPercent!.toFixed(1)} %`}
          </span>
        </Row>
        <Row label={t`Jitter`}>
          <span dir="ltr">{ms(details()?.jitterMs)}</span>
        </Row>
        <Row label={t`Connection type`}>
          <span data-testid="transport">{connectionText() ?? "—"}</span>
        </Row>
      </Rows>

      <Section>
        <Trans>Audio</Trans>
      </Section>
      <Rows>
        <Row label={t`Sending`}>
          <span dir="ltr">{audio("out") ?? "—"}</span>
        </Row>
        <Row label={t`Receiving`}>
          <span dir="ltr">{audio("in") ?? "—"}</span>
        </Row>
      </Rows>

      <Show when={videos().length}>
        <Section>
          <Trans>Video and screen share</Trans>
        </Section>
        <Rows>
          <For each={videos()}>
            {(stream) => (
              <Row label={streamName(stream)}>
                <span dir="ltr">{videoLine(stream)}</span>
                <Show when={stream.label.target}>
                  {(target) => (
                    <Hint data-testid="share-target">
                      {stream.direction === "out"
                        ? t`Chosen quality: ${targetLine(target())}`
                        : t`Sent at up to: ${targetLine(target())}`}
                    </Hint>
                  )}
                </Show>
                <Show when={shortfallText(stream)}>
                  {(text) => (
                    <Hint data-testid="share-shortfall" data-warn="">
                      {text()}
                    </Hint>
                  )}
                </Show>
              </Row>
            )}
          </For>
        </Rows>
      </Show>

      {/* last, as Discord does: whether the call is end-to-end encrypted */}
      <CallEncryptionLock footer />
    </Box>
  );
}

function join(parts: (string | undefined)[]) {
  return parts.filter(Boolean).join(" · ");
}

function Row(props: { label: string; children: JSX.Element }) {
  return (
    <>
      <dt>{props.label}</dt>
      <dd>{props.children}</dd>
    </>
  );
}

/** Ping over the last minute, as one line */
function Sparkline(props: { values: number[] }) {
  const points = () => {
    const values = props.values;
    if (values.length < 2) return "";
    const top = Math.max(100, ...values);
    return values
      .map(
        (value, index) =>
          `${(index / (HISTORY - 1)) * 60},${16 - (value / top) * 14}`,
      )
      .join(" ");
  };
  return (
    <svg
      width="60"
      height="18"
      viewBox="0 0 60 18"
      aria-hidden="true"
      style={{ transform: document.dir === "rtl" ? "scaleX(-1)" : undefined }}
    >
      <polyline
        points={points()}
        fill="none"
        stroke="var(--z-presence-online)"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    </svg>
  );
}

const Box = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "12px",
    maxHeight: "min(70vh, 560px)",
    overflowY: "auto",
    // the chrome of the call card it opens above
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-box-shadow)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
  },
});

const Head = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const HeadTitle = styled("strong", {
  base: { flex: 1, fontSize: "14px", fontWeight: 700 },
});

const Close = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    border: "none",
    borderRadius: "6px",
    background: "none",
    color: "var(--z-fg-secondary)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

/** three bars that fill with the connection's quality */
const Bars = styled("span", {
  base: {
    "--level": "var(--z-fg-muted)",
    display: "inline-flex",
    alignItems: "flex-end",
    gap: "2px",
    height: "12px",
    marginInlineStart: "8px",
    verticalAlign: "middle",
    "& i": {
      width: "3px",
      borderRadius: "1px",
      background: "color-mix(in srgb, var(--z-fg-muted) 35%, transparent)",
      transition: "background 0.2s",
    },
    "& i:nth-child(1)": { height: "5px" },
    "& i:nth-child(2)": { height: "8px" },
    "& i:nth-child(3)": { height: "12px" },
    "&[data-level='good'] i": { background: "var(--z-presence-online)" },
    "&[data-level='weak']": { "--level": "var(--z-status-warning)" },
    "&[data-level='weak'] i:nth-child(-n+2)": { background: "var(--level)" },
    "&[data-level='bad']": { "--level": "var(--z-status-error)" },
    "&[data-level='bad'] i:nth-child(1)": { background: "var(--level)" },
  },
});

const Rows = styled("dl", {
  base: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    columnGap: "12px",
    rowGap: "6px",
    margin: 0,
    "& dt": { color: "var(--z-fg-secondary)", whiteSpace: "nowrap" },
    "& dd": {
      margin: 0,
      textAlign: "end",
      fontVariantNumeric: "tabular-nums",
      overflowWrap: "anywhere",
    },
  },
});

const Hint = styled("span", {
  base: {
    display: "block",
    marginTop: "2px",
    fontSize: "11px",
    lineHeight: "14px",
    color: "var(--z-fg-muted)",
    "&[data-warn]": { color: "var(--z-status-warning)" },
  },
});

const PingCell = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
  },
});

const Section = styled("div", {
  base: {
    marginTop: "4px",
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: ".04em",
    textTransform: "uppercase",
    color: "var(--z-fg-muted)",
  },
});

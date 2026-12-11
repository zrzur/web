// Owner, 2026-12-01: "Voice connected" opens the call's connection the way
// Discord does: server and region, ping, loss, jitter, a verdict, the
// connection type and what is sent; it reads only while open
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    configuration: {
      features: {
        livekit: {
          nodes: [{ name: "fra", public_url: "wss://fra.voice.zrzur.com" }],
        },
        voice_weak_network: {
          enabled: true,
          weak_rtt_ms: 400,
          bad_rtt_ms: 800,
        },
      },
    },
  }),
}));
// the call's encryption line (0029), its own test is in callCard
vi.mock("../callCard/CallEncryptionLock", () => ({
  CallEncryptionLock: (props: { footer?: boolean }) => (
    <p data-encryption-line data-footer={props.footer ? "" : undefined} />
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <i data-icon={props.name} />,
}));

import ConnectionDetailsPanel from "./ConnectionDetailsPanel";

/** A peer connection whose counters move by one step per reading */
function transport() {
  let step = 0;
  return {
    getStats: vi.fn(async () => {
      const n = step++;
      return new Map(
        [
          { id: "T", type: "transport", selectedCandidatePairId: "CP" },
          {
            id: "CP",
            type: "candidate-pair",
            localCandidateId: "L",
            remoteCandidateId: "R",
            currentRoundTripTime: 0.042,
          },
          {
            id: "L",
            type: "local-candidate",
            candidateType: "srflx",
            protocol: "udp",
          },
          {
            id: "R",
            type: "remote-candidate",
            candidateType: "host",
            protocol: "udp",
          },
          { id: "C", type: "codec", mimeType: "audio/opus" },
          {
            id: "O",
            type: "outbound-rtp",
            kind: "audio",
            ssrc: 1,
            codecId: "C",
            bytesSent: n * 8000,
            packetsSent: n * 50,
          },
        ].map((entry) => [entry.id, entry]),
      );
    }),
  };
}

function room(pc = transport()) {
  return {
    pc,
    room: {
      engine: { pcManager: { publisher: pc } },
      localParticipant: { trackPublications: new Map() },
      remoteParticipants: new Map(),
    },
  };
}

let dispose: (() => void) | undefined;

function show(fake: ReturnType<typeof room>, since: number) {
  const onClose = vi.fn();
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ConnectionDetailsPanel
          room={fake.room as never}
          connection={{ url: "wss://fra.voice.zrzur.com", since }}
          onClose={onClose}
        />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  return onClose;
}

const text = (id: string) =>
  document.querySelector(`[data-testid=${id}]`)?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.useRealTimers();
});

describe("the call's connection details", () => {
  it("shows the server, ping, connection type and a verdict, live", async () => {
    const fake = room();
    show(fake, Date.now() - 65_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(text("server")).toBe("Frankfurt (fra)");
    expect(text("ping")).toBe("42 ms");
    expect(text("transport")).toBe("UDP");
    const level = document.querySelector("[data-testid=level]");
    expect(level?.getAttribute("data-level")).toBe("good");
    expect(level?.getAttribute("aria-label")).toBe("Good");
    expect(level?.textContent).toBe("");
    expect(text("since")).toBe("1:05");

    await vi.advanceTimersByTimeAsync(1000);
    expect(document.body.textContent).toContain("64 kbps · Opus");
    expect(text("since")).toBe("1:06");
  });

  it("ends with the call's encryption, as Discord does", () => {
    show(room(), Date.now());
    const line = document.querySelector("[data-encryption-line]");
    expect(line?.hasAttribute("data-footer")).toBe(true);
    expect(
      document.querySelector("[data-connection-details]")?.lastElementChild,
    ).toBe(line);
  });

  it("reads only while open", async () => {
    const fake = room();
    show(fake, Date.now());
    await vi.advanceTimersByTimeAsync(2000);
    const calls = fake.pc.getStats.mock.calls.length;
    expect(calls).toBe(3);
    dispose?.();
    dispose = undefined;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.pc.getStats.mock.calls.length).toBe(calls);
  });

  it("closes with Escape and the close button", () => {
    const onClose = show(room(), Date.now());
    document
      .querySelector("[data-connection-details]")!
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    (
      document.querySelector("[data-icon=x]")!.parentElement as HTMLElement
    ).click();
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

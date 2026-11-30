import { For, Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { audioCaptureFor } from "@revolt/rtc/audioQuality";
import {
  MIC_TEST_SECONDS,
  captureConstraints,
  filterTake,
  listenLive,
  playTake,
  recordMic,
  takeLevels,
} from "@revolt/rtc/micTest";
import { useState } from "@revolt/state";
import { Button, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

type Version = {
  key: "original" | "rnnoise" | "deepfilter";
  samples: Float32Array;
  noise: number;
  voice: number;
};

/**
 * Microphone test. Hear yourself live, captured and filtered exactly as a
 * call would send you, with a level meter; or record a few seconds and
 * compare the take as it is with each on-device noise filter. Nothing
 * leaves the device.
 */
export function MicTestOptions() {
  const { voice } = useState();
  const { t } = useLingui();

  // live check: what a call would send, played back right away
  const [live, setLive] = createSignal<"off" | "starting" | "on" | "failed">(
    "off",
  );
  const [liveLevel, setLiveLevel] = createSignal(-100);
  let stopLive: (() => void) | undefined;
  onCleanup(() => stopLive?.());

  async function toggleLive() {
    if (live() === "on" || live() === "starting") {
      stopLive?.();
      stopLive = undefined;
      setLive("off");
      setLiveLevel(-100);
      return;
    }
    stopPlayback?.();
    abort?.abort();
    setLive("starting");
    const music = voice.highQualityAudio;
    try {
      const stop = await listenLive({
        constraints: captureConstraints(audioCaptureFor(voice, music)),
        filter: music
          ? "none"
          : voice.noiseSupression === "enhanced"
            ? "rnnoise"
            : voice.noiseSupression === "deepfilter"
              ? "deepfilter"
              : "none",
        strong: voice.noiseStrength === "strong",
        inputVolume: voice.inputVolume,
        outputDevice: voice.preferredAudioOutputDevice,
        onLevel: setLiveLevel,
      });
      // stopped while the microphone was opening
      if (live() !== "starting") return stop();
      stopLive = stop;
      setLive("on");
    } catch (error) {
      console.warn("[mic test]", error);
      setLive("failed");
    }
  }

  const [phase, setPhase] = createSignal<
    "idle" | "recording" | "filtering" | "ready" | "failed"
  >("idle");
  const [elapsed, setElapsed] = createSignal(0);
  const [level, setLevel] = createSignal(-100);
  const [versions, setVersions] = createSignal<Version[]>([]);
  const [playing, setPlaying] = createSignal<Version["key"]>();

  let abort: AbortController | undefined;
  let stopPlayback: (() => void) | undefined;
  let ticker: ReturnType<typeof setInterval> | undefined;
  onCleanup(() => {
    abort?.abort();
    stopPlayback?.();
    clearInterval(ticker);
  });

  const strong = () => voice.noiseStrength === "strong";

  async function record() {
    if (stopLive) void toggleLive();
    stopPlayback?.();
    abort?.abort();
    abort = new AbortController();
    setVersions([]);
    setElapsed(0);
    setPhase("recording");
    const started = performance.now();
    clearInterval(ticker);
    ticker = setInterval(
      () => setElapsed((performance.now() - started) / 1000),
      100,
    );
    try {
      const take = await recordMic(
        {
          deviceId: voice.preferredAudioInputDevice,
          echoCancellation: voice.echoCancellation ?? true,
          autoGainControl: voice.autoGainControl ?? true,
          inputVolume: voice.inputVolume,
        },
        MIC_TEST_SECONDS,
        setLevel,
        abort.signal,
      );
      clearInterval(ticker);
      setPhase("filtering");
      const out: Version[] = [
        { key: "original", samples: take, ...takeLevels(take) },
      ];
      for (const key of ["rnnoise", "deepfilter"] as const) {
        const filtered = await filterTake(take, key, strong());
        if (filtered)
          out.push({ key, samples: filtered, ...takeLevels(filtered) });
      }
      setVersions(out);
      setPhase("ready");
    } catch (error) {
      clearInterval(ticker);
      if ((error as DOMException)?.name === "AbortError") setPhase("idle");
      else {
        console.warn("[mic test]", error);
        setPhase("failed");
      }
    }
  }

  function play(version: Version) {
    const again = playing() === version.key;
    stopPlayback?.();
    if (again) return;
    setPlaying(version.key);
    stopPlayback = playTake(
      version.samples,
      () => setPlaying((now) => (now === version.key ? undefined : now)),
      voice.preferredAudioOutputDevice,
    );
  }

  const name = (key: Version["key"]) =>
    key === "original"
      ? t`Original`
      : key === "rnnoise"
        ? t`Enhanced (RNNoise)`
        : t`AI (DeepFilterNet 3)`;

  /** "-42 dB" */
  const db = (value: number) => `${Math.round(value)} dB`;
  const original = () => versions()[0];

  return (
    <SettingsSection title={<Trans>Microphone test</Trans>}>
      <SettingsRow
        icon={<Icon name="headphones" size={20} />}
        title={<Trans>Hear yourself</Trans>}
        description={
          live() === "failed" ? (
            <Trans>
              The microphone could not be opened. Check that the browser may use
              it.
            </Trans>
          ) : (
            <Trans>
              Plays your microphone back live, with the settings above, the way
              others hear you in a call. Use headphones, or your speakers will
              echo. Nothing is recorded or sent.
            </Trans>
          )
        }
        control={() => (
          <Button
            size="sm"
            variant={live() === "on" ? "tonal" : "filled"}
            onPress={() => void toggleLive()}
          >
            {live() === "on" || live() === "starting" ? t`Stop` : t`Start`}
          </Button>
        )}
      />
      <Show when={live() === "on"}>
        <Meter level={liveLevel()} label={t`Microphone level`} />
      </Show>
      <SettingsRow
        icon={<Icon name="microphone" size={20} />}
        title={<Trans>Compare the noise filters</Trans>}
        description={
          phase() === "recording" ? (
            <Trans>
              Talk normally, with the noise around you on.{" "}
              {Math.max(0, Math.ceil(MIC_TEST_SECONDS - elapsed()))} s
            </Trans>
          ) : phase() === "filtering" ? (
            <Trans>Running the noise filters…</Trans>
          ) : phase() === "failed" ? (
            <Trans>
              The microphone could not be recorded. Check access to it.
            </Trans>
          ) : (
            <Trans>
              Records {MIC_TEST_SECONDS} seconds, then plays it back as it is
              and through each noise filter. It stays on this device.
            </Trans>
          )
        }
        control={() => (
          <Button
            size="sm"
            variant={phase() === "recording" ? "tonal" : "filled"}
            isDisabled={phase() === "filtering"}
            onPress={() =>
              phase() === "recording" ? abort?.abort() : void record()
            }
          >
            {phase() === "recording"
              ? t`Stop`
              : phase() === "ready"
                ? t`Record again`
                : t`Record`}
          </Button>
        )}
      />
      <Show when={phase() === "recording"}>
        <Meter level={level()} label={t`Microphone level`} />
      </Show>
      <Show when={phase() === "ready"}>
        <For each={versions()}>
          {(version) => (
            <SettingsRow
              icon={
                <Icon
                  name={version.key === "original" ? "waveform" : "funnel"}
                  size={20}
                />
              }
              title={name(version.key)}
              description={
                version.key === "original" ? (
                  <Trans>
                    Background {db(version.noise)} · voice {db(version.voice)}
                  </Trans>
                ) : (
                  <Trans>
                    Background {db(version.noise)} (
                    {Math.max(0, Math.round(original()!.noise - version.noise))}{" "}
                    dB quieter) · voice {db(version.voice)}
                  </Trans>
                )
              }
              control={() => (
                <Button
                  size="sm"
                  variant="tonal"
                  onPress={() => play(version)}
                  aria-label={
                    playing() === version.key
                      ? t`Stop ${name(version.key)}`
                      : t`Play ${name(version.key)}`
                  }
                >
                  {playing() === version.key ? t`Stop` : t`Play`}
                </Button>
              )}
            />
          )}
        </For>
      </Show>
    </SettingsSection>
  );
}

/**
 * The microphone level from -60 dB (empty) to 0 dB (full). A meter for
 * screen readers too; it is read out only when they ask for it.
 */
function Meter(props: { level: number; label: string }) {
  const percent = () =>
    Math.round(Math.max(0, Math.min(100, ((props.level + 60) / 60) * 100)));
  return (
    <LevelBar
      role="meter"
      aria-label={props.label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent()}
    >
      <span style={{ width: `${percent()}%` }} />
    </LevelBar>
  );
}

const LevelBar = styled("div", {
  base: {
    height: "6px",
    marginInline: "16px",
    borderRadius: "var(--z-shape-pill)",
    overflow: "hidden",
    background: "var(--z-bg-input, var(--md-sys-color-surface-container))",
    "& span": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "var(--z-presence-online, #23a55a)",
      transition: "width 90ms linear",
    },
  },
});

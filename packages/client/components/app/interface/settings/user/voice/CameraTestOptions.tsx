import { Show, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Track } from "livekit-client";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { Button, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { chosenBackgroundEffect } from "../../../../../rtc/cameraBackground";
import type { CameraBackgroundEffect } from "../../../../../rtc/cameraBackgroundEffect";

import { SelectInput } from "./VoiceInputOptions";

/**
 * Camera: which one, and a test showing it at the size a call sends (720p),
 * with the chosen background, only here. Nothing is recorded or sent, and
 * the camera is let go as soon as the preview stops or the page closes.
 */
export function CameraTestOptions() {
  const { voice } = useState();
  const { t } = useLingui();

  const [status, setStatus] = createSignal<
    "off" | "starting" | "on" | "failed"
  >("off");
  const [size, setSize] = createSignal<string>();
  // what the preview shows: the camera as it is, or with its background
  const [shown, setShown] = createSignal<MediaStream>();
  const [effectState, setEffectState] = createSignal<
    "none" | "loading" | "on" | "failed"
  >("none");
  let stream: MediaStream | undefined;
  let effect: CameraBackgroundEffect | undefined;
  let source: HTMLVideoElement | undefined;
  // changes to the preview's effect, one after the other
  let queue: Promise<void> = Promise.resolve();

  async function dropEffect() {
    const running = effect;
    effect = undefined;
    if (source) source.srcObject = null;
    source = undefined;
    await running?.destroy();
  }

  function stop() {
    void dropEffect();
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = undefined;
    setShown(undefined);
    setSize(undefined);
    setEffectState("none");
    setStatus("off");
  }
  onCleanup(stop);

  /** Show the camera with the background chosen now */
  async function applyEffect() {
    const camera = stream;
    const track = camera?.getVideoTracks()[0];
    if (!camera || !track) return;
    const wanted = chosenBackgroundEffect(
      voice.cameraBackground,
      voice.cameraBackgroundImage,
    );
    if (!wanted) {
      await dropEffect();
      if (stream === camera) {
        setShown(camera);
        setEffectState("none");
      }
      return;
    }
    if (effect && !effect.failed) {
      await effect.switchTo(wanted);
      return;
    }
    await dropEffect();
    setEffectState("loading");
    try {
      const fx = await import("../../../../../rtc/cameraBackgroundEffect");
      if (!fx.effectSupported()) throw new Error("not supported here");
      const next = new fx.CameraBackgroundEffect(wanted);
      // the effect reads the camera from a playing video, as in a call
      const element = document.createElement("video");
      element.muted = true;
      element.playsInline = true;
      element.srcObject = camera;
      void element.play().catch(() => undefined);
      await next.init({
        kind: "video" as Track.Kind.Video,
        track,
        element,
      });
      if (stream !== camera) {
        await next.destroy();
        return;
      }
      effect = next;
      source = element;
      if (next.failed || !next.processedTrack) throw new Error("not started");
      setShown(new MediaStream([next.processedTrack]));
      setEffectState("on");
    } catch (error) {
      console.warn("[camera test] background", error);
      await dropEffect();
      // like a call: never show the room when it should be hidden
      if (stream === camera) setShown(undefined);
      setEffectState("failed");
    }
  }

  function refresh() {
    queue = queue.then(applyEffect).catch(() => undefined);
  }

  // a background chosen below while the preview runs
  createEffect(
    on(
      () =>
        JSON.stringify(
          chosenBackgroundEffect(
            voice.cameraBackground,
            voice.cameraBackgroundImage,
          ) ?? null,
        ),
      () => {
        if (status() === "on") refresh();
      },
      { defer: true },
    ),
  );

  async function start() {
    setStatus("starting");
    try {
      const device = voice.preferredVideoDevice;
      const opened = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: device ? { exact: device } : undefined,
          // what a call captures (rtc/state.tsx videoCaptureDefaults)
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      // stopped while the camera was opening
      if (status() !== "starting") {
        for (const track of opened.getTracks()) track.stop();
        return;
      }
      stream = opened;
      const settings = opened.getVideoTracks()[0]?.getSettings();
      if (settings?.width && settings.height)
        setSize(`${settings.width} × ${settings.height}`);
      setStatus("on");
      refresh();
    } catch (error) {
      console.warn("[camera test]", error);
      setStatus("failed");
    }
  }

  return (
    <SettingsSection description={<Trans>Nothing is recorded or sent.</Trans>}>
      <SelectInput kind="videoinput" />
      <SettingsRow
        icon={<Icon name="video-camera" size={20} />}
        title={<Trans>Check your camera</Trans>}
        description={
          status() === "failed" ? (
            <Trans>
              The camera could not be opened. Check that the browser may use it
              and that no other app holds it.
            </Trans>
          ) : status() === "on" && effectState() === "failed" ? (
            <Trans>
              The background could not start here, so a call would keep your
              camera off. Turn the background off to send your camera as it
              is.
            </Trans>
          ) : status() === "on" && size() ? (
            <Trans>What others see in a call: {size()}.</Trans>
          ) : (
            <Trans>See yourself as others do in a call.</Trans>
          )
        }
        control={() => (
          <Button
            size="sm"
            variant={status() === "on" ? "tonal" : "filled"}
            onPress={() =>
              status() === "off" || status() === "failed"
                ? void start()
                : stop()
            }
          >
            {status() === "off" || status() === "failed" ? t`Start` : t`Stop`}
          </Button>
        )}
      />
      <Show when={status() === "on"}>
        <Preview data-loading={effectState() === "loading" || undefined}>
          <video
            ref={(element) => {
              createEffect(() => {
                element.srcObject = shown() ?? null;
              });
            }}
            autoplay
            muted
            playsinline
            aria-label={t`Camera preview`}
          />
          <Show when={effectState() === "loading"}>
            <Loading>
              <Trans>Preparing the background…</Trans>
            </Loading>
          </Show>
        </Preview>
      </Show>
    </SettingsSection>
  );
}

const Preview = styled("div", {
  base: {
    position: "relative",
    maxWidth: "480px",
    marginInline: "16px",
    marginBlockEnd: "16px",
    "& video": {
      display: "block",
      width: "100%",
      aspectRatio: "16 / 9",
      objectFit: "cover",
      borderRadius: "var(--z-shape-card)",
      background: "var(--z-bg-input, var(--md-sys-color-surface-container))",
    },
  },
});

const Loading = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "grid",
    placeItems: "center",
    borderRadius: "var(--z-shape-card)",
    background: "rgb(0 0 0 / .45)",
    color: "#fff",
    fontSize: "13px",
  },
});

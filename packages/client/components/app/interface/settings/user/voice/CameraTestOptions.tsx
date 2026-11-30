import { Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { Button, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Camera test: the chosen camera at the size a call sends (720p), shown
 * only here. Nothing is recorded or sent, and the camera is let go as soon
 * as the preview stops or the page closes.
 */
export function CameraTestOptions() {
  const { voice } = useState();
  const { t } = useLingui();

  const [status, setStatus] = createSignal<
    "off" | "starting" | "on" | "failed"
  >("off");
  const [size, setSize] = createSignal<string>();
  let stream: MediaStream | undefined;
  let video: HTMLVideoElement | undefined;

  function stop() {
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = undefined;
    if (video) video.srcObject = null;
    setSize(undefined);
    setStatus("off");
  }
  onCleanup(stop);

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
    } catch (error) {
      console.warn("[camera test]", error);
      setStatus("failed");
    }
  }

  return (
    <SettingsSection title={<Trans>Camera test</Trans>}>
      <SettingsRow
        icon={<Icon name="video-camera" size={20} />}
        title={<Trans>Check your camera</Trans>}
        description={
          status() === "failed" ? (
            <Trans>
              The camera could not be opened. Check that the browser may use it
              and that no other app holds it.
            </Trans>
          ) : status() === "on" && size() ? (
            <Trans>
              This is the picture others see in a call: {size()}. Nothing is
              recorded or sent.
            </Trans>
          ) : (
            <Trans>
              Shows the chosen camera as others see it in a call. Nothing is
              recorded or sent.
            </Trans>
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
        <Preview>
          <video
            ref={(element) => {
              video = element;
              element.srcObject = stream ?? null;
            }}
            autoplay
            muted
            playsinline
            aria-label={t`Camera preview`}
          />
        </Preview>
      </Show>
    </SettingsSection>
  );
}

const Preview = styled("div", {
  base: {
    paddingInline: "16px",
    paddingBlockEnd: "16px",
    "& video": {
      display: "block",
      width: "100%",
      maxWidth: "480px",
      aspectRatio: "16 / 9",
      objectFit: "cover",
      borderRadius: "var(--z-shape-card)",
      background: "var(--z-bg-input, var(--md-sys-color-surface-container))",
    },
  },
});

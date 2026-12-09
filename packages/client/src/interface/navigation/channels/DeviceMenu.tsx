import { For, Show, createMemo } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useMediaDevices } from "@revolt/app/interface/settings/user/voice/mediaDevices";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useModals } from "@revolt/modal";
import { stoatSinkName, useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Slider } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  audioDeviceChoices,
  canChooseSpeaker,
  namesHidden,
} from "./deviceChoices";

/**
 * The menu beside the microphone and headphones buttons: pick the device
 * (a call changes over at once, the same way voice settings do it), the
 * volume, and a way to the voice settings.
 *
 * Only built while the menu is open, so the devices are not listed (and no
 * `devicechange` listener runs) before then.
 */
export function DeviceMenu(props: { kind: "audioinput" | "audiooutput" }) {
  const { t } = useLingui();
  const state = useState();
  const voice = useVoice();
  const { openModal } = useModals();
  const input = () => props.kind === "audioinput";
  // eslint-disable-next-line solid/reactivity -- a menu is for one kind
  const available = useMediaDevices(props.kind);
  const speakerFixed = () => !input() && !canChooseSpeaker();

  const choices = createMemo(() =>
    audioDeviceChoices(available(), t`Default`, stoatSinkName),
  );
  const active = () =>
    (input()
      ? state.voice.preferredAudioInputDevice
      : state.voice.preferredAudioOutputDevice) ?? "default";

  function choose(id: string) {
    if (speakerFixed() || id === active()) return;
    // in a call it changes there at once; otherwise the next call uses it
    void voice
      .room()
      ?.switchActiveDevice(props.kind, id)
      .catch((error: unknown) =>
        console.warn("[user panel] could not switch device", error),
      );
    const stored = id === "default" ? undefined : id;
    if (input()) state.voice.preferredAudioInputDevice = stored;
    else state.voice.preferredAudioOutputDevice = stored;
  }

  return (
    <ContextMenu
      data-device-menu={props.kind}
      style={{ width: "300px", "max-width": "calc(100vw - 16px)" }}
    >
      <Title>{input() ? t`Microphone` : t`Speaker`}</Title>
      <For each={choices()}>
        {(choice) => (
          <ContextMenuButton
            role="menuitemradio"
            aria-checked={active() === choice.id}
            aria-disabled={speakerFixed()}
            selected={active() === choice.id}
            data-device={choice.id}
            actionIcon={
              active() === choice.id ? (
                <Icon name="check" size={16} />
              ) : undefined
            }
            onClick={() => choose(choice.id)}
            title={choice.detail ?? choice.label}
          >
            <DeviceName>
              <span>{choice.label}</span>
              <Show when={choice.detail}>
                <small>{choice.detail}</small>
              </Show>
            </DeviceName>
          </ContextMenuButton>
        )}
      </For>
      <Show when={speakerFixed()}>
        <Note>
          {t`This browser plays calls on the device's own speaker choice.`}
        </Note>
      </Show>
      <Show
        when={
          namesHidden(choices()) || available().some((device) => !device.label)
        }
      >
        <Note>{t`Device names appear after you allow access once.`}</Note>
      </Show>
      <ContextMenuDivider />
      <SliderRow>
        <span id={`z-vol-${props.kind}`}>
          {input() ? t`Input volume` : t`Output volume`}
        </span>
        <Slider
          aria-labelledby={`z-vol-${props.kind}`}
          min={0}
          max={3}
          mark={1}
          step={0.1}
          value={input() ? state.voice.inputVolume : state.voice.outputVolume}
          onInput={(event) => {
            if (input()) state.voice.inputVolume = event.currentTarget.value;
            else state.voice.outputVolume = event.currentTarget.value;
          }}
          labelFormatter={(label) => (label * 100).toFixed(0) + "%"}
        />
      </SliderRow>
      <ContextMenuDivider />
      <ContextMenuButton
        icon={<Icon name="sliders-horizontal" size={18} />}
        onClick={() =>
          openModal({
            type: "settings",
            config: "user",
            context: { page: "voice" },
          })
        }
        data-voice-settings
      >
        {t`Voice settings`}
      </ContextMenuButton>
    </ContextMenu>
  );
}

const Title = styled("div", {
  base: {
    padding: "6px 10px 4px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
});

/**
 * A device on one line, cut with "…" when long (the full name shows on
 * hover); the default entry names the device it is now on a second line
 */
const DeviceName = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    maxWidth: "220px",
    minWidth: 0,
    "& > span, & > small": {
      display: "block",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& > small": {
      fontSize: "12px",
      lineHeight: "16px",
      color: "var(--z-fg-muted)",
    },
  },
});

const Note = styled("div", {
  base: {
    padding: "4px 10px 6px",
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
  },
});

const SliderRow = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "6px 10px 8px",
    fontSize: "13px",
    fontWeight: 500,
    color: "var(--z-fg-secondary)",
  },
});

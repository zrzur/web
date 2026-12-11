import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useInstance } from "@revolt/instance";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";

import { SettingsTabs } from "../../SettingsTabs";

import { CameraBackgroundOptions } from "./CameraBackgroundOptions";
import { CameraTestOptions } from "./CameraTestOptions";
import { GameKeysOptions } from "./GameKeysOptions";
import { InputSensitivityRows } from "./InputSensitivityOptions";
import { MicTestOptions } from "./MicTestOptions";
import { PushToTalkOptions } from "./PushToTalkOptions";
import { ScreenShareOptions } from "./ScreenShareOptions";
import { SoundboardOptions } from "./SoundboardOptions";
import { VoiceInputOptions } from "./VoiceInputOptions";
import { VoiceProcessingOptions } from "./VoiceProcessingOptions";

type Tab = "voice" | "video" | "screen" | "keys";

/**
 * Voice and video, one part at a time: your voice (devices, how you talk,
 * processing, the test), the camera, screen sharing, and the keys that
 * work in games. Video parts only where the server allows video.
 */
export function VoiceSettings() {
  const { limits } = useInstance();
  const { t } = useLingui();

  const tabs = () => [
    {
      id: "voice" as Tab,
      label: <Trans>Your voice</Trans>,
      render: () => <VoiceTab />,
    },
    ...(limits().video
      ? [
          {
            id: "video" as Tab,
            label: <Trans>Camera</Trans>,
            render: () => (
              <Column gap="xl">
                <CameraTestOptions />
                <CameraBackgroundOptions />
              </Column>
            ),
          },
          {
            id: "screen" as Tab,
            label: <Trans>Screen share</Trans>,
            render: () => <ScreenShareOptions />,
          },
        ]
      : []),
    {
      id: "keys" as Tab,
      label: <Trans>Keys in games</Trans>,
      render: () => <GameKeysOptions />,
    },
  ];

  return (
    <SettingsTabs<Tab> label={t`Voice & Video`} initial="voice" tabs={tabs()} />
  );
}

/**
 * Your voice: devices and volume, how you talk, what is done to your
 * microphone, and the test
 */
function VoiceTab() {
  const state = useState();

  return (
    <Column gap="xl">
      <VoiceInputOptions />
      <PushToTalkOptions>
        <Show when={state.voice.inputMode === "voice"}>
          <InputSensitivityRows />
        </Show>
      </PushToTalkOptions>
      <VoiceProcessingOptions />
      <MicTestOptions />
      <SoundboardOptions />
    </Column>
  );
}

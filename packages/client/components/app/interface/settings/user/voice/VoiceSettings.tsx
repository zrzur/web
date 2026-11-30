import { Show } from "solid-js";

import { useInstance } from "@revolt/instance";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";

import { CameraTestOptions } from "./CameraTestOptions";
import { GameKeysOptions } from "./GameKeysOptions";
import { InputSensitivityOptions } from "./InputSensitivityOptions";
import { MicTestOptions } from "./MicTestOptions";
import { PushToTalkOptions } from "./PushToTalkOptions";
import { ScreenShareOptions } from "./ScreenShareOptions";
import { SoundboardOptions } from "./SoundboardOptions";
import { VoiceInputOptions } from "./VoiceInputOptions";
import { VoiceProcessingOptions } from "./VoiceProcessingOptions";

/**
 * Configure voice options
 */
export function VoiceSettings() {
  const { limits } = useInstance();
  const state = useState();

  return (
    <Column gap="xl">
      <VoiceInputOptions />
      <PushToTalkOptions />
      <GameKeysOptions />
      <Show when={state.voice.inputMode === "voice"}>
        <InputSensitivityOptions />
      </Show>
      <VoiceProcessingOptions />
      <MicTestOptions />
      <Show when={limits().video}>
        <CameraTestOptions />
      </Show>
      <SoundboardOptions />
      <Show when={limits().video}>
        <ScreenShareOptions />
      </Show>
    </Column>
  );
}

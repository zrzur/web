import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import {
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Voice processing: one panel, select + switches
 */
export function VoiceProcessingOptions() {
  const { voice } = useState();
  const { t } = useLingui();
  // music turns every voice treatment off; the rows say so instead of
  // pretending to work
  const music = () => voice.highQualityAudio;
  const toggleMusic = () => (voice.highQualityAudio = !voice.highQualityAudio);

  return (
    <SettingsSection title={<Trans>Voice processing</Trans>}>
      <SettingsRow
        icon={<Icon name="music-note" size={20} />}
        title={<Trans>Music mode</Trans>}
        description={t`For music or an instrument: your microphone is sent in stereo at 128 kbps or more, with noise suppression, echo cancellation, automatic volume and the input gate turned off. Leave it off for talking.`}
        onClick={toggleMusic}
        control={(ids) => (
          <Toggle
            checked={music()}
            onChange={toggleMusic}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
      <SettingsRow
        disabled={music()}
        icon={<Icon name="waveform" size={20} />}
        title={<Trans>Noise suppression</Trans>}
        description={
          music() ? (
            <Trans>Off while music mode is on.</Trans>
          ) : voice.noiseSupression === "deepfilter" ? (
            <Trans>
              AI removes noise, music and street sounds on your device. It uses
              more of your processor; voices of other people stay.
            </Trans>
          ) : voice.noiseSupression === "enhanced" ? (
            <Trans>
              Filters keyboard, fan and other steady noise on your device.
            </Trans>
          ) : voice.noiseSupression === "browser" ? (
            <Trans>
              Your browser's own filter. Light, but how well it works depends on
              the browser.
            </Trans>
          ) : (
            <Trans>Your microphone is sent as it is.</Trans>
          )
        }
        control={(ids) => (
          <SelectWidth>
            <FloatingSelect
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              disabled={music()}
              value={voice.noiseSupression}
              onChange={(e) => {
                const v = e.currentTarget.value as
                  | "disabled"
                  | "browser"
                  | "enhanced"
                  | "deepfilter";
                if (v) voice.noiseSupression = v;
              }}
            >
              <MenuItem value="disabled">
                <Trans>Off</Trans>
              </MenuItem>
              <MenuItem value="browser">
                <Trans>Browser</Trans>
              </MenuItem>
              <MenuItem value="enhanced">
                <Trans>Enhanced (RNNoise)</Trans>
              </MenuItem>
              <MenuItem value="deepfilter">
                <Trans>AI (DeepFilterNet 3)</Trans>
              </MenuItem>
            </FloatingSelect>
          </SelectWidth>
        )}
      />
      {/* how hard the on-device filter works: only shown where it applies */}
      <Show
        when={
          !music() &&
          (voice.noiseSupression === "enhanced" ||
            voice.noiseSupression === "deepfilter")
        }
      >
        <SettingsRow
          icon={<Icon name="funnel" size={20} />}
          title={<Trans>Suppression strength</Trans>}
          description={
            voice.noiseSupression === "deepfilter" ? (
              voice.noiseStrength === "strong" ? (
                <Trans>Also turns down what is left between words.</Trans>
              ) : (
                <Trans>
                  Removes noise, music and typing; keeps your voice.
                </Trans>
              )
            ) : voice.noiseStrength === "strong" ? (
              <Trans>
                Also quietens typing, clicks and breathing between words.
              </Trans>
            ) : (
              <Trans>Removes steady noise such as fans and hum.</Trans>
            )
          }
          control={(ids) => (
            <SelectWidth>
              <FloatingSelect
                aria-labelledby={ids.labelId}
                value={voice.noiseStrength}
                onChange={(e) => {
                  const v = e.currentTarget.value as "standard" | "strong";
                  if (v) voice.noiseStrength = v;
                }}
              >
                <MenuItem value="standard">
                  <Trans>Standard</Trans>
                </MenuItem>
                <MenuItem value="strong">
                  <Trans>Strong</Trans>
                </MenuItem>
              </FloatingSelect>
            </SelectWidth>
          )}
        />
      </Show>
      <SettingsRow
        icon={<Icon name="speaker-low" size={20} />}
        title={<Trans>Echo cancellation</Trans>}
        description={
          <Trans>
            Keeps others from hearing themselves when you use speakers instead
            of headphones.
          </Trans>
        }
        disabled={music()}
        onClick={() => (voice.echoCancellation = !voice.echoCancellation)}
        control={(ids) => (
          <Toggle
            disabled={music()}
            checked={!!voice.echoCancellation}
            onChange={() => (voice.echoCancellation = !voice.echoCancellation)}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
      <SettingsRow
        icon={<Icon name="sliders-horizontal" size={20} />}
        title={<Trans>Automatic volume</Trans>}
        description={
          <Trans>
            Evens out your volume when you move closer to the microphone or away
            from it.
          </Trans>
        }
        disabled={music()}
        onClick={() => (voice.autoGainControl = !voice.autoGainControl)}
        control={(ids) => (
          <Toggle
            disabled={music()}
            checked={!!voice.autoGainControl}
            onChange={() => (voice.autoGainControl = !voice.autoGainControl)}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
    </SettingsSection>
  );
}

const SelectWidth = styled("div", {
  base: {
    width: "min(220px, 36vw)",
  },
});

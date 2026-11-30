import { For, createMemo } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  billingAvailable,
  billingPlans,
  plusActive,
} from "@revolt/client/billing";
import { useVoice } from "@revolt/rtc";
import { resolveQuality } from "@revolt/rtc/screenShare";
import { useState } from "@revolt/state";
import { ScreenShareQualityName } from "@revolt/state/stores/Voice";
import {
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/** "1080p · 60 FPS" from a plan's limits */
function qualityName(limits?: {
  video_resolution?: number[];
  video_framerate?: number;
}) {
  const height = limits?.video_resolution?.[1];
  if (!height) return undefined;
  return `${height}p · ${limits?.video_framerate ?? 30} FPS`;
}

/**
 * Screen share: the quality you usually share in, what you share, sound,
 * and whether to ask each time. The list holds what your plan allows here;
 * in a call, a server's Wings level can add more, offered when you share.
 */
export function ScreenShareOptions() {
  const { voice } = useState();
  const voiceContext = useVoice();
  const { t } = useLingui();

  // follows Feather (billing loads after the page opens)
  const qualities = createMemo(() =>
    voiceContext.getEnabledScreenShareQualities(),
  );
  const names = () => Object.keys(qualities()) as ScreenShareQualityName[];
  const top = () => names()[names().length - 1] ?? "720p30";
  const best = () => qualities()[top()]?.fullName;
  // the choice shown: the saved one, or what a share would use instead
  const shown = () =>
    resolveQuality(qualities(), voice.screenShareQuality).name;

  const free = () => qualityName(billingPlans()?.free);
  const feather = () => qualityName(billingPlans()?.plus);

  return (
    <SettingsSection title={<Trans>Screen share</Trans>}>
      <SettingsRow
        icon={<Icon name="monitor-arrow-up" size={20} />}
        title={<Trans>Stream quality</Trans>}
        description={
          plusActive() ? (
            <Trans>
              Zrzur Feather lets you stream up to {best()}. Higher quality needs
              a faster upload.
            </Trans>
          ) : billingAvailable() && feather() && free() !== feather() ? (
            <Trans>
              Without Feather you stream up to {free()}; Zrzur Feather allows{" "}
              {feather()}. A server with enough Wings raises it for everyone in
              its calls, and you can choose that when you share.
            </Trans>
          ) : (
            <Trans>Up to {best()}. Higher quality needs a faster upload.</Trans>
          )
        }
        control={(ids) => (
          <SelectWidth>
            <FloatingSelect
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              value={shown()}
              onChange={(e) => {
                const value = e.currentTarget.value as ScreenShareQualityName;
                if (value) voice.screenShareQuality = value;
              }}
            >
              <For each={names()}>
                {(name) => (
                  <MenuItem value={name}>
                    {qualities()[name]!.fullName}
                  </MenuItem>
                )}
              </For>
            </FloatingSelect>
          </SelectWidth>
        )}
      />
      <SettingsRow
        icon={<Icon name="monitor" size={20} />}
        title={<Trans>What you usually share</Trans>}
        description={
          <Trans>
            Tells the video encoder what to favour: crisp letters and lines for
            text and slides, smooth movement for video and games.
          </Trans>
        }
        control={(ids) => (
          <SelectWidth>
            <FloatingSelect
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              value={voice.screenShareContent}
              onChange={(e) => {
                const value = e.currentTarget.value;
                if (value === "detail" || value === "motion")
                  voice.screenShareContent = value;
              }}
            >
              <MenuItem value="detail">{t`Text and slides`}</MenuItem>
              <MenuItem value="motion">{t`Video and games`}</MenuItem>
            </FloatingSelect>
          </SelectWidth>
        )}
      />
      <SettingsRow
        icon={<Icon name="speaker-high" size={20} />}
        title={<Trans>Share sound</Trans>}
        description={
          <Trans>
            Also sends the sound of what you share, where the browser allows it.
          </Trans>
        }
        onClick={() => (voice.screenShareAudio = !voice.screenShareAudio)}
        control={(ids) => (
          <Toggle
            checked={voice.screenShareAudio}
            onChange={() => (voice.screenShareAudio = !voice.screenShareAudio)}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
      <SettingsRow
        icon={<Icon name="question" size={20} />}
        title={<Trans>Ask every time</Trans>}
        description={
          <Trans>
            Before each share, choose the quality, what you share and the sound.
            Off: the choices above are used.
          </Trans>
        }
        onClick={() =>
          (voice.screenShareQualityAsk = !voice.screenShareQualityAsk)
        }
        control={(ids) => (
          <Toggle
            checked={voice.screenShareQualityAsk}
            onChange={() =>
              (voice.screenShareQualityAsk = !voice.screenShareQualityAsk)
            }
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

import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import {
  Column,
  Segmented,
  SettingsRow,
  SettingsSection,
  Slider,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";
import type { ReduceMotion } from "@revolt/ui/motion";
import {
  APPEARANCE_PRESETS,
  getAppearancePreset,
} from "@revolt/ui/themes/appearancePresets";

import { useSettingsNavigation } from "../Settings";

const HIGH_CONTRAST = "high-contrast";

/**
 * The theme someone had before turning on high contrast, so that turning it
 * off goes back to it (this visit only; after a reload: the default theme)
 */
let themeBeforeContrast: string | undefined;

/**
 * Accessibility: the settings that help people see, read and use the app,
 * in one place. They are the same settings as under Appearance (one value,
 * two pages), not copies: changing one here changes it there.
 */
export function AccessibilitySettings() {
  const state = useState();
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();

  const highContrast = () => state.theme.appearancePreset === HIGH_CONTRAST;

  function toggleHighContrast() {
    if (highContrast()) {
      const back =
        getAppearancePreset(themeBeforeContrast) ?? APPEARANCE_PRESETS[0];
      state.theme.applyAppearancePreset(back);
    } else {
      themeBeforeContrast = state.theme.appearancePreset;
      const preset = getAppearancePreset(HIGH_CONTRAST);
      if (preset) state.theme.applyAppearancePreset(preset);
    }
  }

  return (
    <Column gap="lg">
      <SettingsSection title={<Trans>Motion</Trans>}>
        <SettingsRow
          icon={<Icon name="person-arms-spread" size={20} />}
          title={<Trans>Reduce motion</Trans>}
          description={
            <>
              <Trans>Swaps movement and zoom for short fades.</Trans>{" "}
              <Show
                when={state.motion.deviceReduced}
                fallback={<Trans>Your device allows full motion.</Trans>}
              >
                <Trans>Your device asks for less motion.</Trans>
              </Show>
              <Show when={state.motion.mode === "off"}>
                {" "}
                <Trans>Animations are off now, so nothing moves.</Trans>
              </Show>
            </>
          }
          control={(ids) => (
            <Segmented<ReduceMotion>
              aria-labelledby={ids.labelId}
              value={state.motion.reduce}
              onChange={(value) => state.motion.setReduce(value)}
              options={[
                { value: "system", label: <Trans>Follow device</Trans> },
                { value: "on", label: <Trans>Reduce</Trans> },
                { value: "off", label: <Trans>Full</Trans> },
              ]}
            />
          )}
        />
        <SettingsRow
          icon={<Icon name="sparkle" size={20} />}
          title={<Trans>All animation settings</Trans>}
          description={
            <Trans>
              Under Appearance: when animations play and how each part of the
              app moves.
            </Trans>
          }
          onClick={() => navigate("appearance")}
          navigational
        />
      </SettingsSection>

      <SettingsSection title={<Trans>Reading</Trans>}>
        <SettingsRow
          icon={<Icon name="text-aa" size={20} />}
          title={<Trans>Message text size</Trans>}
          control={() => (
            <SliderBox>
              <Slider
                aria-label={t`Message text size`}
                min={12}
                max={20}
                value={state.theme.messageSize}
                labelFormatter={(v) => `${v}px`}
                onInput={(event) =>
                  (state.theme.messageSize = Number(event.currentTarget.value))
                }
              />
            </SliderBox>
          )}
        />
      </SettingsSection>

      <SettingsSection title={<Trans>Contrast</Trans>}>
        <SettingsRow
          icon={<Icon name="circle-half" size={20} />}
          title={<Trans>High Contrast</Trans>}
          description={
            <Trans>
              Pure black and white with a bright accent, larger text, clear
              focus rings and underlined links, for low vision and bright
              screens.
            </Trans>
          }
          onClick={toggleHighContrast}
          control={(ids) => (
            <Toggle
              checked={highContrast()}
              onChange={toggleHighContrast}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
        <SettingsRow
          icon={<Icon name="sparkle" size={20} />}
          title={<Trans>Transparency and blur</Trans>}
          description={
            <Trans>
              Frosted menus and overlays. Turn off on older computers.
            </Trans>
          }
          onClick={() => state.theme.toggleBlur()}
          control={(ids) => (
            <Toggle
              checked={state.theme.blur}
              onChange={() => state.theme.toggleBlur()}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
      </SettingsSection>
    </Column>
  );
}

const SliderBox = styled("div", {
  base: { width: "min(240px, 40vw)" },
});

import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { pluginsEnabled } from "@revolt/plugins/enabled";
import { useState } from "@revolt/state";
import {
  AVAILABLE_EXPERIMENTS,
  EXPERIMENTS,
} from "@revolt/state/stores/Experiments";
import { Column, SettingsRow, SettingsSection, Toggle } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";
import type { IconName } from "@revolt/ui/icons/registry";

import { browserBuiltIn } from "../../features";
import { useSettingsNavigation } from "../Settings";

/**
 * Advanced settings
 */
const isNative = typeof window !== "undefined" && !!window.native;
/** The key that goes with a click or a letter for tabs: Ctrl, or ⌘ on a Mac */
const mod =
  typeof navigator !== "undefined" && navigator.platform.startsWith("Mac")
    ? "⌘"
    : "Ctrl";

export default function AdvancedSettings() {
  const state = useState();
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();
  const client = useClient();
  const showPlugins = () => pluginsEnabled(client());

  /** a switch row bound to one setting */
  const settingRow = (
    key:
      | "appearance:compact_mode"
      | "appearance:profile_effects"
      | "appearance:name_styles"
      | "advanced:copy_id"
      | "advanced:tabs"
      | "advanced:video_tab"
      | "advanced:own_window"
      | "advanced:browser",
    icon: IconName,
    title: string,
    description: string,
  ) => {
    const toggle = () =>
      state.settings.setValue(key, !state.settings.getValue(key));
    return (
      <SettingsRow
        icon={<Icon name={icon} size={20} />}
        title={title}
        description={description}
        onClick={toggle}
        control={(ids) => (
          <Toggle
            checked={!!state.settings.getValue(key)}
            onChange={toggle}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
    );
  };

  /** experiment names in the user's language */
  const experimentText = (key: keyof typeof EXPERIMENTS) =>
    ({
      gif_picker: { title: t`GIF picker`, description: t`Not available yet.` },
      plugins: { title: t`Plugins`, description: t`Not available yet.` },
    })[key] ?? EXPERIMENTS[key];

  return (
    <Column gap="xl">
      <SettingsSection title={<Trans>Display</Trans>}>
        {settingRow(
          "appearance:compact_mode",
          "list-bullets",
          t`Compact mode`,
          t`Fit more messages on screen with tighter spacing.`,
        )}
        {settingRow(
          "appearance:profile_effects",
          "sparkle",
          t`Show profile effects`,
          t`Play the short effects people add to their profiles. They never play with reduced motion on.`,
        )}
        {settingRow(
          "appearance:name_styles",
          "text-aa",
          t`Show name styles`,
          t`Fonts, colours and effects people chose for their names. Off shows every name plain.`,
        )}
      </SettingsSection>
      <SettingsSection title={<Trans>Tabs</Trans>}>
        {settingRow(
          "advanced:tabs",
          "app-window",
          t`Tabs`,
          isNative
            ? t`Keep several channels, conversations and servers open in tabs at the top. ${mod}+click opens a place in a new tab, ${mod}+T a new tab, Ctrl+Tab the next one and ${mod}+1 to 9 a tab by its position. Saved on this device only.`
            : t`Keep several channels, conversations and servers open in tabs at the top. ${mod}+click opens a place in a new tab; right-click a tab for more. Saved on this device only.`,
        )}
      </SettingsSection>
      <SettingsSection title={<Trans>New features</Trans>}>
        {settingRow(
          "advanced:video_tab",
          "play",
          t`Video tab`,
          t`Watch a video or a live stream from YouTube, Kick, Twitch and 25 sites large, beside the chat. Adds “Watch large” under videos in messages.`,
        )}
        {settingRow(
          "advanced:own_window",
          "app-window",
          t`Open in a new window`,
          t`Open a channel or a tab in a window of its own, for a second screen beside a game.`,
        )}
        <Show when={browserBuiltIn()}>
          {settingRow(
            "advanced:browser",
            "globe",
            t`Watch links in Zrzur`,
            t`Video and live links (YouTube, Kick, Twitch and more) open inside Zrzur, in a sealed box: it cannot reach Zrzur, your camera or your microphone, and it forgets everything when the app closes. Other links open in your browser.`,
          )}
        </Show>
      </SettingsSection>
      <SettingsSection title={<Trans>Developer tools</Trans>}>
        {settingRow(
          "advanced:copy_id",
          "copy",
          t`Show “Copy ID” in context menus`,
          t`Copy the ID of a user, message, channel or server.`,
        )}
      </SettingsSection>
      <Show when={showPlugins() || AVAILABLE_EXPERIMENTS.length > 0}>
        <SettingsSection title={<Trans>Extensions</Trans>}>
          <Show when={showPlugins()}>
            <SettingsRow
              icon={<Icon name="squares-four" size={20} />}
              title={experimentText("plugins").title}
              description={t`Install, turn on and manage reviewed plugins.`}
              onClick={() => navigate("plugins")}
              navigational
            />
          </Show>
          <For each={AVAILABLE_EXPERIMENTS}>
            {(key) => (
              <SettingsRow
                icon={<Icon name="gif" size={20} />}
                title={experimentText(key).title}
                description={experimentText(key).description}
                onClick={() =>
                  state.experiments.setEnabled(
                    key,
                    !state.experiments.isEnabled(key),
                  )
                }
                control={(ids) => (
                  <Toggle
                    checked={state.experiments.isEnabled(key)}
                    onChange={() =>
                      state.experiments.setEnabled(
                        key,
                        !state.experiments.isEnabled(key),
                      )
                    }
                    aria-labelledby={ids.labelId}
                    aria-describedby={ids.descriptionId}
                  />
                )}
              />
            )}
          </For>
        </SettingsSection>
      </Show>
    </Column>
  );
}

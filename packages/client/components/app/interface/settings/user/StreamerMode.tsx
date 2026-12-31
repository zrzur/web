import { Trans } from "@lingui/solid/macro";

import { deviceMac } from "@revolt/keybinds/active";
import { comboLabel } from "@revolt/keybinds/keyLabels";
import { comboKeys } from "@revolt/keybinds/keymapRules";
import { useState } from "@revolt/state";
import { SettingsRow, SettingsSection, Toggle } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Settings › Streamer mode: its switch, plus "on while sharing the screen"
 */
export function StreamerModeSection() {
  const state = useState();
  const on = () => state.settings.streamerMode;
  const onShare = () => !!state.settings.getValue("privacy:streamer_on_share");
  const setOnShare = (next: boolean) =>
    state.settings.setValue("privacy:streamer_on_share", next);
  const combo = () => {
    const mac = deviceMac();
    return comboLabel(
      comboKeys(state.keybinds.table().byId["toggle_streamer"]),
      mac,
    ).join(mac ? "" : "+");
  };

  return (
    <SettingsSection
      title={<Trans>Streamer mode</Trans>}
      description={
        <Trans>Hides your email, tag, invites and DM previews.</Trans>
      }
    >
      <SettingsRow
        icon={<Icon name="eye-slash" size={20} />}
        title={<Trans>Hide private details</Trans>}
        description={
          <Trans>
            Shortcut: <bdi dir="ltr">{combo()}</bdi>
          </Trans>
        }
        onClick={() => (state.settings.streamerMode = !on())}
        control={(ids) => (
          <Toggle
            checked={on()}
            onChange={(next) => (state.settings.streamerMode = next)}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
      <SettingsRow
        icon={<Icon name="monitor-arrow-up" size={20} />}
        title={<Trans>Turn on while sharing your screen</Trans>}
        description={
          <Trans>
            Goes off again when the share ends, unless you turned it on
            yourself.
          </Trans>
        }
        onClick={() => setOnShare(!onShare())}
        control={(ids) => (
          <Toggle
            checked={onShare()}
            onChange={setOnShare}
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
    </SettingsSection>
  );
}

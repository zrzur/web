import { For, JSX, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import {
  saveData,
  setSaveData,
  smallPreviews,
} from "@revolt/common/lib/saveData";
import { useInstance } from "@revolt/instance";
import { SettingsRow, SettingsSection, Toggle } from "@revolt/ui";
import { Column } from "@revolt/ui/components/layout";
import { Icon } from "@revolt/ui/icons/Icon";
import type { IconName } from "@revolt/ui/icons/registry";

/**
 * Settings page "Save data": one switch for this device, and under it what
 * the switch changes, one plain line each. The lines are the promise the
 * code keeps (`common/lib/saveData.ts`); nothing is listed that the app does
 * not do. Two lines depend on the media server: one that makes small previews
 * shows every picture small and animated emoji still; one that does not
 * holds large pictures back.
 */
export function SaveDataSettings() {
  const instance = useInstance();
  const small = () => smallPreviews(instance.mediaUrl);

  const changes: {
    icon: IconName;
    text: () => JSX.Element;
    /** only where the media server makes small previews */
    needsSmall?: boolean;
  }[] = [
    {
      icon: "image",
      text: () => (
        <Show
          when={small()}
          fallback={
            <Trans>
              Large pictures wait for a tap. Small ones load as usual.
            </Trans>
          }
        >
          <Trans>
            Pictures load as small previews. One tap loads the full picture.
          </Trans>
        </Show>
      ),
    },
    {
      icon: "gif",
      text: () => (
        <Trans>GIFs and videos do not load or play until you tap them.</Trans>
      ),
    },
    {
      icon: "link",
      text: () => (
        <Trans>
          Link previews show their text. Their pictures wait for a tap.
        </Trans>
      ),
    },
    {
      icon: "user-circle",
      text: () => (
        <Trans>
          Avatars, server icons and banners load as previews, never as the
          animated original.
        </Trans>
      ),
    },
    {
      icon: "smiley",
      needsSmall: true,
      text: () => <Trans>Animated emoji show still.</Trans>,
    },
    {
      icon: "sparkle",
      text: () => (
        <Trans>
          Animated decorations, nameplates and profile effects stay still.
        </Trans>
      ),
    },
    {
      icon: "cloud-arrow-down",
      text: () => (
        <Trans>
          Nothing is downloaded ahead for screens you have not opened.
        </Trans>
      ),
    },
    {
      icon: "video-camera",
      text: () => (
        <Trans>
          Your own camera is sent smaller the next time you turn it on.
        </Trans>
      ),
    },
    {
      icon: "microphone",
      text: () => (
        <Trans>
          In calls your voice is sent at a lower bitrate, and other people's
          cameras and screens wait for a tap.
        </Trans>
      ),
    },
  ];

  return (
    <Column gap="xl">
      <SettingsSection
        // the page's own title says "Save data"; a second one here would repeat it
        description={<Trans>For weak or metered internet.</Trans>}
      >
        <SettingsRow
          icon={<Icon name="cloud-arrow-down" size={20} />}
          title={<Trans>On this device</Trans>}
          description={
            <Trans>
              Uses less mobile data. You can load anything with a tap.
            </Trans>
          }
          onClick={() => setSaveData(!saveData())}
          control={(ids) => (
            <Toggle
              checked={saveData()}
              onChange={setSaveData}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
      </SettingsSection>
      {/* what it changes: an ordinary group of settings rows, one per line */}
      <div data-save-data-changes style={{ display: "contents" }}>
        <SettingsSection title={<Trans>What changes while it is on</Trans>}>
          <For each={changes}>
            {(change) => (
              <Show when={!change.needsSmall || small()}>
                <SettingsRow
                  icon={<Icon name={change.icon} size={20} />}
                  title={change.text()}
                />
              </Show>
            )}
          </For>
        </SettingsSection>
      </div>
    </Column>
  );
}

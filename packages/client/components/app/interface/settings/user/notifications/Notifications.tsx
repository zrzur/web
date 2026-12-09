import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useNotifications } from "@revolt/client";
import { translatedError } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import {
  Button,
  Column,
  SettingsRow,
  SettingsSection,
  Toggle,
  useSnackbar,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { SettingsTabs } from "../../SettingsTabs";

import EventNotices from "./EventNotices";
import Sounds from "./Sounds";

/**
 * Notifications page in two parts: the notices (this device, events) and
 * the sounds
 */
export default function Notifications(props: { isDesktop: boolean }) {
  const { settings } = useState();

  const { t } = useLingui();
  const snackbar = useSnackbar();
  const { showError } = useModals();
  const {
    toggleNotificationPermission,
    togglePushPermission,
    sendTestNotification,
  } = useNotifications();

  const [testing, setTesting] = createSignal(false);
  /** A test on this device, and what came of it in plain words */
  async function test() {
    if (testing()) return;
    setTesting(true);
    try {
      switch (await sendTestNotification()) {
        case "pushed":
          snackbar.show({
            message: t`Sent. A push follows in a few seconds and takes its place.`,
          });
          break;
        case "shown":
          snackbar.show({ message: t`Test notification sent.` });
          break;
        case "denied":
          showError(
            translatedError(
              t`Notifications are blocked for Zrzur. Allow them in your browser's site settings (the icon next to the address) or in your system's settings, then try again.`,
            ),
          );
          break;
        case "unsupported":
          showError(translatedError(t`This browser can't show notifications.`));
          break;
        default:
          showError(
            translatedError(
              t`The notification could not be shown. Check that notifications are on for this browser in your system's settings.`,
            ),
          );
      }
    } finally {
      setTesting(false);
    }
  }

  const notices = (
    <Column gap="xl">
      <Show when={settings.desktopNotificationsState !== "unsupported"}>
        <SettingsSection title={<Trans>Alerts</Trans>}>
          <SettingsRow
            icon={<Icon name="bell" size={20} />}
            title={<Trans>Desktop notifications</Trans>}
            description={
              <Show
                when={props.isDesktop}
                fallback={
                  <Trans>Show notifications while this tab is open.</Trans>
                }
              >
                <Trans>
                  Show notifications while the app is open or in the background.
                </Trans>
              </Show>
            }
            onClick={() => toggleNotificationPermission(true)}
            control={(ids) => (
              <Toggle
                checked={settings.desktopNotificationsState === "allowed"}
                onChange={() => toggleNotificationPermission(true)}
                aria-labelledby={ids.labelId}
                aria-describedby={ids.descriptionId}
              />
            )}
          />

          <Show when={!props.isDesktop}>
            <SettingsRow
              icon={<Icon name="device-mobile" size={20} />}
              title={<Trans>Push notifications</Trans>}
              description={<Trans>Also while Zrzur is closed.</Trans>}
              onClick={() => togglePushPermission(true)}
              control={(ids) => (
                <Toggle
                  checked={settings.pushNotificationsState === "allowed"}
                  onChange={() => togglePushPermission(true)}
                  aria-labelledby={ids.labelId}
                  aria-describedby={ids.descriptionId}
                />
              )}
            />
          </Show>

          <SettingsRow
            icon={<Icon name="paper-plane-tilt" size={20} />}
            title={<Trans>Test notification</Trans>}
            description={<Trans>Send one to this device now.</Trans>}
            control={() => (
              <Button
                size="sm"
                variant="tonal"
                isDisabled={testing()}
                onPress={() => void test()}
                data-test-notification
              >
                <Trans>Send</Trans>
              </Button>
            )}
          />
        </SettingsSection>
      </Show>

      <EventNotices />
    </Column>
  );

  return (
    <SettingsTabs<"notices" | "sounds">
      label={t`Notifications`}
      initial="notices"
      tabs={[
        {
          id: "notices",
          label: <Trans>Notifications</Trans>,
          render: () => notices,
        },
        {
          id: "sounds",
          label: <Trans>Alert sounds</Trans>,
          render: () => <Sounds />,
        },
      ]}
    />
  );
}

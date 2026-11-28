import { Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type {
  DirectMessagePrivacy,
  GroupInvitePrivacy,
  UserPrivacy,
} from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { directMessagesFriendsOnly } from "@revolt/client/age";
import {
  type MediaShieldMode,
  isUnder18,
  mediaShieldMode,
  setMediaShieldMode,
} from "@revolt/client/shield";
import { useModals } from "@revolt/modal";
import {
  Button,
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import {
  allowedMediaPlayers,
  alwaysLoadMediaPlayers,
  forgetMediaPlayers,
  playerProvider,
  setAlwaysLoadMediaPlayers,
} from "@revolt/ui/components/features/messaging/elements/embedSettings";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Defaults the server uses, shown while loading or when it can't answer
 */
const DEFAULTS: UserPrivacy = {
  direct_messages: "Mutual",
  group_invites: "Friends",
};

/**
 * Privacy section of My account: who can message you and who can add you
 * to group chats. The server enforces both; this only reads and changes them.
 */
export function PrivacySection() {
  const client = useClient();
  const { showError } = useModals();
  const { t } = useLingui();

  const [privacy, { mutate }] = createResource(() =>
    client().users.fetchPrivacy(),
  );

  // a server without these settings, or one that can't be reached
  const unavailable = () => !!privacy.error;
  const disabled = () => unavailable() || !privacy();
  const current = () => (privacy.error ? DEFAULTS : privacy()) ?? DEFAULTS;

  /**
   * Save one change at once, and go back if the server refuses it
   */
  async function change(update: Partial<UserPrivacy>) {
    const before = privacy();
    if (!before) return;

    mutate({ ...before, ...update });
    try {
      mutate(await client().users.editPrivacy(update));
    } catch (error) {
      mutate(before);
      showError(error);
    }
  }

  return (
    <SettingsSection
      title={<Trans>Privacy</Trans>}
      description={
        unavailable() ? (
          <Trans>These settings aren't available yet.</Trans>
        ) : undefined
      }
    >
      <SettingsRow
        icon={<Icon name="chat-circle" size={20} />}
        title={<Trans>Who can message you</Trans>}
        description={
          directMessagesFriendsOnly() ? (
            <Trans>
              Under 18, only friends can start a direct message with you. Anyone
              you write to first can reply.
            </Trans>
          ) : undefined
        }
        disabled={unavailable()}
        control={(ids) => (
          <SelectWidth>
            <FloatingSelect
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              disabled={disabled()}
              value={current().direct_messages}
              onChange={(e) =>
                change({
                  direct_messages: e.currentTarget
                    .value as DirectMessagePrivacy,
                })
              }
            >
              {/* under 18 the server keeps friends only, so nothing wider is offered */}
              <Show when={!directMessagesFriendsOnly()}>
                <MenuItem value="Everyone">
                  <Trans>Everyone</Trans>
                </MenuItem>
                <MenuItem value="Mutual">
                  <Trans>Friends and server members</Trans>
                </MenuItem>
              </Show>
              <MenuItem value="Friends">
                <Trans>Friends only</Trans>
              </MenuItem>
            </FloatingSelect>
          </SelectWidth>
        )}
      />
      <SettingsRow
        icon={<Icon name="users-three" size={20} />}
        title={<Trans>Who can add you to group chats</Trans>}
        disabled={unavailable()}
        control={(ids) => (
          <SelectWidth>
            <FloatingSelect
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              disabled={disabled()}
              value={current().group_invites}
              onChange={(e) =>
                change({
                  group_invites: e.currentTarget.value as GroupInvitePrivacy,
                })
              }
            >
              <MenuItem value="Everyone">
                <Trans>Everyone</Trans>
              </MenuItem>
              <MenuItem value="Friends">
                <Trans>Friends</Trans>
              </MenuItem>
              <MenuItem value="Nobody">
                <Trans>Nobody</Trans>
              </MenuItem>
            </FloatingSelect>
          </SelectWidth>
        )}
      />
      {/* Zrzur Shield: message requests are kept by the server; under 18
          they can't be turned off */}
      <SettingsRow
        icon={<Icon name="shield-check" size={20} />}
        title={t`Put messages from people who aren't my friends in Message requests`}
        description={
          isUnder18()
            ? t`Under 18, Zrzur Shield always keeps them there until you accept.`
            : t`Zrzur Shield keeps them apart until you accept or reply.`
        }
        disabled={unavailable() || isUnder18()}
        onClick={() =>
          !disabled() &&
          !isUnder18() &&
          change({ message_requests_off: !current().message_requests_off })
        }
        control={(ids) => (
          <Toggle
            checked={isUnder18() || !current().message_requests_off}
            disabled={disabled() || isUnder18()}
            onChange={() =>
              change({ message_requests_off: !current().message_requests_off })
            }
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
      <SettingsRow
        icon={<Icon name="eye-slash" size={20} />}
        title={t`Blur media from people who aren't my friends`}
        description={
          isUnder18()
            ? t`Under 18, Zrzur Shield always blurs or hides pictures and videos from people who aren't your friends in direct messages and groups.`
            : t`Pictures and videos in direct messages and groups. Kept on this device.`
        }
        control={(ids) => (
          <SelectWidth>
            <FloatingSelect
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              value={mediaShieldMode()}
              onChange={(e) =>
                setMediaShieldMode(e.currentTarget.value as MediaShieldMode)
              }
            >
              {/* under 18 media from people who aren't friends is never shown as is */}
              <Show when={!isUnder18()}>
                <MenuItem value="off">
                  <Trans>Show as is</Trans>
                </MenuItem>
              </Show>
              <MenuItem value="blur">
                <Trans>Blur</Trans>
              </MenuItem>
              <MenuItem value="block">
                <Trans>Hide</Trans>
              </MenuItem>
            </FloatingSelect>
          </SelectWidth>
        )}
      />
      <SettingsRow
        icon={<Icon name="play" size={20} />}
        title={t`Always load media players from other sites`}
        description={t`Players load right away, and their sites see your IP address.`}
        onClick={() => setAlwaysLoadMediaPlayers(!alwaysLoadMediaPlayers())}
        control={(ids) => (
          <Toggle
            checked={alwaysLoadMediaPlayers()}
            onChange={() =>
              setAlwaysLoadMediaPlayers(!alwaysLoadMediaPlayers())
            }
            aria-labelledby={ids.labelId}
            aria-describedby={ids.descriptionId}
          />
        )}
      />
      <Show when={allowedMediaPlayers().length}>
        <SettingsRow
          icon={<Icon name="shield" size={20} />}
          title={t`Sites you allowed`}
          description={allowedMediaPlayers()
            .map((type) => playerProvider(type)?.name ?? type)
            .join(" · ")}
          control={() => (
            <Button variant="secondary" onPress={forgetMediaPlayers}>
              {t`Forget`}
            </Button>
          )}
        />
      </Show>
    </SettingsSection>
  );
}

/**
 * Wide enough for the longest choice; on a phone the control moves under
 * the text, so it may use the row's width instead of a share of the screen
 */
const SelectWidth = styled("div", {
  base: {
    width: "min(280px, calc(100vw - 96px))",
  },
});

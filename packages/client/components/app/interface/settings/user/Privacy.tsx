import { type JSX, Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type {
  DirectMessagePrivacy,
  GroupInvitePrivacy,
  UserPrivacy,
} from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { richPresenceEnabled } from "@revolt/client/ActivityWorker";
import { directMessagesFriendsOnly } from "@revolt/client/age";
import { useModals } from "@revolt/modal";
import {
  Button,
  Column,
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

import { useSettingsNavigation } from "../Settings";

import {
  type FriendRequestPrivacy,
  type Privacy,
  type PrivacyAudience,
  PRIVATE,
  isPrivate,
} from "./privacyModel";

/**
 * Defaults the server uses, shown while loading or when it can't answer
 */
const DEFAULTS: Privacy = {
  direct_messages: "Mutual",
  group_invites: "Friends",
};

/**
 * Privacy: who can reach you and who sees what of you. Every setting is
 * enforced by the server; this page only reads and changes them. Under 18,
 * or without a stated age, the server keeps some of them narrower and the
 * wider choices are not offered.
 */
export function PrivacySettings() {
  const client = useClient();
  const { showError } = useModals();
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();

  const [privacy, { mutate }] = createResource(
    () => client().users.fetchPrivacy() as Promise<Privacy>,
  );

  // a server without these settings, or one that can't be reached
  const unavailable = () => !!privacy.error;
  const disabled = () => unavailable() || !privacy();
  const current = (): Privacy =>
    (privacy.error ? DEFAULTS : privacy()) ?? DEFAULTS;
  // the server knows the settings added on 2026-11-30
  const newer = () => current().friend_requests !== undefined;
  const young = () => directMessagesFriendsOnly();

  /**
   * Save a change, and go back if the server refuses it
   */
  async function change(update: Partial<Privacy>) {
    const before = privacy();
    if (!before) return;

    mutate({ ...before, ...update });
    try {
      mutate(
        (await client().users.editPrivacy(
          update as Partial<UserPrivacy>,
        )) as Privacy,
      );
    } catch (error) {
      mutate(before);
      showError(error);
    }
  }

  function makePrivate() {
    // a server from before 2026-11-30 knows only these
    const older: Partial<Privacy> = {
      direct_messages: PRIVATE.direct_messages,
      group_invites: PRIVATE.group_invites,
      share_activity: PRIVATE.share_activity,
      message_requests_off: PRIVATE.message_requests_off,
    };
    void change(newer() ? PRIVATE : older);
  }

  return (
    <Column gap="xl">
      <SettingsSection
        title={<Trans>Private account</Trans>}
        description={
          unavailable() ? (
            <Trans>These settings aren't available right now.</Trans>
          ) : young() ? (
            <Trans>
              Because you are under 18 or have not given your age, some choices
              stay narrower than for adults. The server keeps them that way,
              whatever is saved.
            </Trans>
          ) : undefined
        }
      >
        <SettingsRow
          icon={<Icon name="lock-simple" size={20} />}
          title={
            isPrivate(current()) ? (
              <Trans>Your account is private</Trans>
            ) : (
              <Trans>Make my account private</Trans>
            )
          }
          description={
            <Trans>
              Only friends can message you or add you to groups and see your
              profile and what you have in common; only people you share a
              server or group with can send you a friend request; your activity
              is not shared. You can still change each setting below.
            </Trans>
          }
          disabled={disabled()}
          control={() => (
            <Button
              size="sm"
              variant={isPrivate(current()) ? "tonal" : "filled"}
              isDisabled={disabled() || isPrivate(current())}
              onPress={makePrivate}
            >
              {isPrivate(current()) ? t`Private` : t`Make private`}
            </Button>
          )}
        />
      </SettingsSection>

      <SettingsSection title={<Trans>Who can reach you</Trans>}>
        <SettingsRow
          icon={<Icon name="chat-circle" size={20} />}
          title={<Trans>Who can message you</Trans>}
          description={
            young() ? (
              <Trans>
                Only friends can start a direct message with you. Anyone you
                write to first can reply.
              </Trans>
            ) : (
              <Trans>
                Who can start a direct message with you. Anyone you write to
                first can always reply.
              </Trans>
            )
          }
          disabled={unavailable()}
          control={(ids) => (
            <Choice
              ids={ids}
              disabled={disabled()}
              value={current().direct_messages ?? "Mutual"}
              onChange={(value) =>
                change({ direct_messages: value as DirectMessagePrivacy })
              }
            >
              <Show when={!young()}>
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
            </Choice>
          )}
        />
        <SettingsRow
          icon={<Icon name="tray" size={20} />}
          title={<Trans>Message requests</Trans>}
          description={
            young() ? (
              <Trans>
                A first message from someone who is not your friend always waits
                in your requests until you accept it.
              </Trans>
            ) : (
              <Trans>
                A first message from someone who is not your friend waits in
                your requests until you accept it. Off: it goes straight to your
                conversations.
              </Trans>
            )
          }
          disabled={disabled() || young()}
          onClick={() =>
            change({ message_requests_off: !current().message_requests_off })
          }
          control={(ids) => (
            <Toggle
              checked={!current().message_requests_off}
              disabled={disabled() || young()}
              onChange={() =>
                change({
                  message_requests_off: !current().message_requests_off,
                })
              }
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
        <SettingsRow
          icon={<Icon name="user-plus" size={20} />}
          title={<Trans>Who can send you friend requests</Trans>}
          description={
            !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : young() ? (
              <Trans>
                Only people you share a server or group with, because you are
                under 18 or have not given your age.
              </Trans>
            ) : (
              <Trans>
                You can always send requests yourself, whatever you choose.
              </Trans>
            )
          }
          disabled={disabled() || !newer()}
          control={(ids) => (
            <Choice
              ids={ids}
              disabled={disabled() || !newer()}
              value={current().friend_requests ?? "Everyone"}
              onChange={(value) =>
                change({ friend_requests: value as FriendRequestPrivacy })
              }
            >
              <Show when={!young()}>
                <MenuItem value="Everyone">
                  <Trans>Everyone</Trans>
                </MenuItem>
              </Show>
              <MenuItem value="Mutual">
                <Trans>Server and group members</Trans>
              </MenuItem>
              <MenuItem value="Nobody">
                <Trans>Nobody</Trans>
              </MenuItem>
            </Choice>
          )}
        />
        <SettingsRow
          icon={<Icon name="users-three" size={20} />}
          title={<Trans>Who can add you to group chats</Trans>}
          disabled={unavailable()}
          control={(ids) => (
            <Choice
              ids={ids}
              disabled={disabled()}
              value={current().group_invites ?? "Friends"}
              onChange={(value) =>
                change({ group_invites: value as GroupInvitePrivacy })
              }
            >
              <MenuItem value="Everyone">
                <Trans>Everyone</Trans>
              </MenuItem>
              <MenuItem value="Friends">
                <Trans>Friends only</Trans>
              </MenuItem>
              <MenuItem value="Nobody">
                <Trans>Nobody</Trans>
              </MenuItem>
            </Choice>
          )}
        />
      </SettingsSection>

      <SettingsSection
        title={<Trans>Who can see you</Trans>}
        description={
          <Trans>
            Only friends and people you share a server or group with can see
            anything of you. These settings narrow that further.
          </Trans>
        }
      >
        <SettingsRow
          icon={<Icon name="identification-card" size={20} />}
          title={<Trans>Your profile</Trans>}
          description={
            !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : (
              <Trans>
                About, banner, links, interests, linked accounts and the other
                sections. Others see your name and picture only.
              </Trans>
            )
          }
          disabled={disabled() || !newer()}
          control={(ids) => (
            <AudienceChoice
              ids={ids}
              disabled={disabled() || !newer()}
              value={current().profile ?? "Mutual"}
              onChange={(profile) => change({ profile })}
            />
          )}
        />
        <SettingsRow
          icon={<Icon name="users" size={20} />}
          title={<Trans>What you have in common</Trans>}
          description={
            !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : (
              <Trans>
                The friends, servers and groups you share with someone.
              </Trans>
            )
          }
          disabled={disabled() || !newer()}
          control={(ids) => (
            <AudienceChoice
              ids={ids}
              disabled={disabled() || !newer()}
              value={current().mutuals ?? "Mutual"}
              onChange={(mutuals) => change({ mutuals })}
            />
          )}
        />
        <Show when={richPresenceEnabled(client())}>
          <SettingsRow
            icon={<Icon name="pulse" size={20} />}
            title={<Trans>What you are doing</Trans>}
            description={
              current().share_activity ? (
                young() ? (
                  <Trans>Shared with your friends only.</Trans>
                ) : (
                  <Trans>Shared with friends and server members.</Trans>
                )
              ) : (
                <Trans>Not shared.</Trans>
              )
            }
            navigational
            onClick={() => navigate("activity")}
          />
        </Show>
        <SettingsRow
          icon={<Icon name="circle" size={20} />}
          title={<Trans>Whether you are online</Trans>}
          description={
            <Trans>
              Friends and people you share a server or group with see it. To
              look offline to everyone, set your status to Invisible.
            </Trans>
          }
        />
      </SettingsSection>

      <SettingsSection title={<Trans>Media from other sites</Trans>}>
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
    </Column>
  );
}

/**
 * A select in a settings row
 */
function Choice(props: {
  ids: { labelId: string; descriptionId?: string };
  disabled: boolean;
  value: string;
  onChange: (value: string) => void;
  children: JSX.Element;
}) {
  return (
    <SelectWidth>
      <FloatingSelect
        aria-labelledby={props.ids.labelId}
        aria-describedby={props.ids.descriptionId}
        disabled={props.disabled}
        value={props.value}
        onChange={(e) => {
          const value = e.currentTarget.value;
          if (value) props.onChange(value);
        }}
      >
        {props.children}
      </FloatingSelect>
    </SelectWidth>
  );
}

/**
 * Who may see a part of you
 */
function AudienceChoice(props: {
  ids: { labelId: string; descriptionId?: string };
  disabled: boolean;
  value: PrivacyAudience;
  onChange: (value: PrivacyAudience) => void;
}) {
  return (
    <Choice
      ids={props.ids}
      disabled={props.disabled}
      value={props.value}
      onChange={(value) => props.onChange(value as PrivacyAudience)}
    >
      <MenuItem value="Mutual">
        <Trans>Friends and server members</Trans>
      </MenuItem>
      <MenuItem value="Friends">
        <Trans>Friends only</Trans>
      </MenuItem>
      <MenuItem value="Nobody">
        <Trans>Only you</Trans>
      </MenuItem>
    </Choice>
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

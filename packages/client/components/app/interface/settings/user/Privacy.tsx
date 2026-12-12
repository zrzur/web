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
import {
  type MediaFilter,
  type MediaFilterAction,
  DEFAULT_MEDIA_FILTER,
  mediaSafetyOn,
  rememberMediaFilter,
} from "@revolt/client/sensitiveMedia";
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
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../Settings";

import {
  type FriendRequestPrivacy,
  type JoinRequestPrivacy,
  type Privacy,
  type PrivacyAudience,
  narrowToPrivate,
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

  const [privacy, { mutate }] = createResource(async () => {
    const answer = (await client().users.fetchPrivacy()) as Privacy;
    rememberMediaFilter(answer.media_filter);
    return answer;
  });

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

    const next = { ...before, ...update };
    // the private account narrows every row at once, as the server will
    mutate(update.private_account ? narrowToPrivate(next) : next);
    try {
      const answer = (await client().users.editPrivacy(
        update as Partial<UserPrivacy>,
      )) as Privacy;
      rememberMediaFilter(answer.media_filter);
      mutate(answer);
    } catch (error) {
      mutate(before);
      showError(error);
    }
  }

  // the private account decides every row while it is on
  const locked = () => !!current().private_account;
  const togglePrivate = () =>
    void change({ private_account: !current().private_account });

  return (
    <Column gap="xl">
      <SettingsSection
        description={
          unavailable() ? (
            <Trans>These settings aren't available right now.</Trans>
          ) : young() ? (
            <Trans>
              Under 18 or without a stated age, some choices stay narrower.
            </Trans>
          ) : undefined
        }
      >
        <SettingsRow
          icon={<Icon name="lock-simple" size={20} />}
          title={<Trans>Private account</Trans>}
          description={
            !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : (
              <Trans>
                Only friends see your profile, badges, look, online status and
                activity. Others see your name and picture only.
              </Trans>
            )
          }
          disabled={disabled() || !newer()}
          onClick={togglePrivate}
          control={(ids) => (
            <Toggle
              checked={locked()}
              disabled={disabled() || !newer()}
              onChange={togglePrivate}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
      </SettingsSection>

      <SettingsSection title={<Trans>Who can reach you</Trans>}>
        <SettingsRow
          icon={<Icon name="chat-circle" size={20} />}
          title={<Trans>Direct messages</Trans>}
          description={
            locked() ? (
              <Trans>Set by your private account.</Trans>
            ) : young() ? (
              <Trans>Under 18: friends only.</Trans>
            ) : (
              <Trans>Anyone you write to first can always reply.</Trans>
            )
          }
          disabled={unavailable() || locked()}
          control={(ids) => (
            <Choice
              ids={ids}
              disabled={disabled() || locked()}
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
            locked() ? (
              <Trans>Set by your private account.</Trans>
            ) : young() ? (
              <Trans>Under 18: always on.</Trans>
            ) : (
              <Trans>First messages from non-friends wait for your OK.</Trans>
            )
          }
          disabled={disabled() || young() || locked()}
          onClick={() =>
            change({ message_requests_off: !current().message_requests_off })
          }
          control={(ids) => (
            <Toggle
              checked={!current().message_requests_off}
              disabled={disabled() || young() || locked()}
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
          title={<Trans>Friend requests</Trans>}
          description={
            locked() ? (
              <Trans>Set by your private account.</Trans>
            ) : !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : young() ? (
              <Trans>Under 18: server and group members only.</Trans>
            ) : undefined
          }
          disabled={disabled() || !newer() || locked()}
          control={(ids) => (
            <Choice
              ids={ids}
              disabled={disabled() || !newer() || locked()}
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
          title={<Trans>Group chats</Trans>}
          description={
            locked() ? <Trans>Set by your private account.</Trans> : undefined
          }
          disabled={unavailable() || locked()}
          control={(ids) => (
            <Choice
              ids={ids}
              disabled={disabled() || locked()}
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

      <Show when={richPresenceEnabled(client())}>
        <SettingsSection title={<Trans>Games</Trans>}>
          <SettingsRow
            icon={<Icon name="game-controller" size={20} />}
            title={<Trans>Join requests</Trans>}
            description={
              current().join_requests === undefined && !disabled() ? (
                <Trans>Not available on this server yet.</Trans>
              ) : locked() || young() ? (
                <Trans>
                  Friends can ask to join the game you are playing, when the
                  game allows it.
                </Trans>
              ) : (
                <Trans>
                  Who can ask to join the game you are playing, when the game
                  allows it. You say yes or no each time.
                </Trans>
              )
            }
            disabled={disabled() || current().join_requests === undefined}
            control={(ids) => (
              <Choice
                ids={ids}
                disabled={disabled() || current().join_requests === undefined}
                value={current().join_requests ?? "Nobody"}
                onChange={(value) =>
                  change({ join_requests: value as JoinRequestPrivacy })
                }
              >
                <MenuItem value="Nobody">
                  <Trans>Off</Trans>
                </MenuItem>
                <MenuItem value="Friends">
                  <Trans>Friends only</Trans>
                </MenuItem>
                <Show when={!young() && !locked()}>
                  <MenuItem value="Mutual">
                    <Trans>Friends and server members</Trans>
                  </MenuItem>
                </Show>
              </Choice>
            )}
          />
        </SettingsSection>
      </Show>

      <SettingsSection title={<Trans>Who can see you</Trans>}>
        <SettingsRow
          icon={<Icon name="user-circle" size={20} />}
          title={<Trans>Profile</Trans>}
          description={
            locked() ? (
              <Trans>Set by your private account.</Trans>
            ) : !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : (
              <Trans>About, banner, links and sections.</Trans>
            )
          }
          disabled={disabled() || !newer() || locked()}
          control={(ids) => (
            <AudienceChoice
              ids={ids}
              disabled={disabled() || !newer() || locked()}
              value={current().profile ?? "Mutual"}
              onChange={(profile) => change({ profile })}
            />
          )}
        />
        <SettingsRow
          icon={<Icon name="users" size={20} />}
          title={<Trans>What you have in common</Trans>}
          description={
            locked() ? (
              <Trans>Set by your private account.</Trans>
            ) : !newer() && !disabled() ? (
              <Trans>Not available on this server yet.</Trans>
            ) : (
              <Trans>Shared friends, servers and groups.</Trans>
            )
          }
          disabled={disabled() || !newer() || locked()}
          control={(ids) => (
            <AudienceChoice
              ids={ids}
              disabled={disabled() || !newer() || locked()}
              value={current().mutuals ?? "Mutual"}
              onChange={(mutuals) => change({ mutuals })}
            />
          )}
        />
        <Show when={richPresenceEnabled(client())}>
          <SettingsRow
            icon={<Icon name="pulse" size={20} />}
            title={<Trans>Activity</Trans>}
            description={
              locked() ? (
                <Trans>Set by your private account.</Trans>
              ) : current().share_activity ? (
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
          icon={<Icon name="radio-button" size={20} />}
          title={<Trans>Online status</Trans>}
          description={
            locked() ? (
              <Trans>Set by your private account.</Trans>
            ) : (
              <Trans>To look offline, set your status to Invisible.</Trans>
            )
          }
        />
      </SettingsSection>

      <Show when={mediaSafetyOn(client()) && current().media_filter}>
        <SettingsSection
          title={<Trans>Sensitive media</Trans>}
          description={
            young() ? (
              <Trans>
                Under 18, flagged pictures are always blurred or hidden.
              </Trans>
            ) : (
              <Trans>
                Your device checks pictures and covers the ones that may be
                sexual. Nothing is sent anywhere.
              </Trans>
            )
          }
        >
          <MediaFilterRow
            icon="users"
            title={<Trans>Direct messages from friends</Trans>}
            context="friends"
            filter={current().media_filter!}
            young={young()}
            disabled={disabled()}
            onChange={(media_filter) => change({ media_filter })}
          />
          <MediaFilterRow
            icon="user"
            title={<Trans>Direct messages from others</Trans>}
            context="others"
            filter={current().media_filter!}
            young={young()}
            disabled={disabled()}
            onChange={(media_filter) => change({ media_filter })}
          />
          <MediaFilterRow
            icon="hash"
            title={<Trans>Servers</Trans>}
            context="servers"
            filter={current().media_filter!}
            young={young()}
            disabled={disabled()}
            onChange={(media_filter) => change({ media_filter })}
          />
        </SettingsSection>
      </Show>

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
 * One kind of conversation in the sensitive-media filter: Show, Blur or
 * Hide (Show is not offered under 18)
 */
function MediaFilterRow(props: {
  icon: IconName;
  title: JSX.Element;
  context: keyof MediaFilter;
  filter: MediaFilter;
  young: boolean;
  disabled: boolean;
  onChange: (filter: MediaFilter) => void;
}) {
  const { t } = useLingui();
  const value = () =>
    (props.filter ?? DEFAULT_MEDIA_FILTER)[props.context] ?? "Blur";
  return (
    <SettingsRow
      icon={<Icon name={props.icon} size={20} />}
      title={props.title}
      disabled={props.disabled}
      control={(ids) => (
        <Choice
          ids={ids}
          disabled={props.disabled}
          value={value()}
          onChange={(next) =>
            props.onChange({
              ...DEFAULT_MEDIA_FILTER,
              ...props.filter,
              [props.context]: next as MediaFilterAction,
            })
          }
        >
          <Show when={!props.young}>
            <MenuItem value="Show">
              <Trans>Show</Trans>
            </MenuItem>
          </Show>
          <MenuItem value="Blur">
            {t({ message: "Blur", context: "sensitive media" })}
          </MenuItem>
          <MenuItem value="Hide">
            <Trans>Hide</Trans>
          </MenuItem>
        </Choice>
      )}
    />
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

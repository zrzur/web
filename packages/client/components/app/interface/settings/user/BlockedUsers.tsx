import { For, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Avatar, Button, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * The people you block, each with Unblock: the same list as Friends →
 * Blocked, kept next to Ignored under Privacy & safety
 */
export function BlockedUsers() {
  const client = useClient();
  const { showError } = useModals();

  const blocked = () =>
    client()
      .users.filter((user) => user.relationship === "Blocked")
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

  return (
    <SettingsSection
      title={<Trans>Blocked</Trans>}
      description={
        <Trans>Blocked people can't message you or send requests.</Trans>
      }
    >
      <Show
        when={blocked().length}
        fallback={
          <SettingsRow
            icon={<Icon name="prohibit" size={20} />}
            title={<Trans>You haven't blocked anyone</Trans>}
            data-testid="blocked-empty"
          />
        }
      >
        <For each={blocked()}>
          {(user) => (
            <SettingsRow
              icon={
                <Avatar
                  size={32}
                  src={user.avatarURL}
                  fallback={user.displayName}
                />
              }
              title={user.displayName}
              description={`@${user.username}`}
              control={() => (
                <Button
                  size="sm"
                  variant="tonal"
                  data-testid="unblock"
                  onPress={() => user.unblockUser().catch(showError)}
                >
                  <Trans>Unblock</Trans>
                </Button>
              )}
            />
          )}
        </For>
      </Show>
    </SettingsSection>
  );
}

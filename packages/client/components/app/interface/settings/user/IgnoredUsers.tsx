import { For, Show, createEffect } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { ignoredUsers, unignoreUser } from "@revolt/client/ignored";
import { useModals } from "@revolt/modal";
import { Avatar, Button, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * The people you ignore (client/ignored.ts), each with Stop ignoring. They
 * still can write to you; you get no notification from them.
 */
export function IgnoredUsers() {
  const client = useClient();
  const { showError } = useModals();

  // people not met in this session yet are fetched for their name and face
  createEffect(() => {
    for (const id of ignoredUsers()) {
      if (!client().users.get(id))
        client()
          .users.fetch(id)
          .catch(() => undefined);
    }
  });

  return (
    <SettingsSection
      title={<Trans>Ignored</Trans>}
      description={
        <Trans>
          You get no notifications, pings or calls from people you ignore, and
          their messages stay folded. They are not told and can still message
          you.
        </Trans>
      }
    >
      <Show
        when={ignoredUsers().length}
        fallback={
          <SettingsRow
            icon={<Icon name="eye-slash" size={20} />}
            title={<Trans>You are not ignoring anyone.</Trans>}
            data-testid="ignored-empty"
          />
        }
      >
        <For each={ignoredUsers()}>
          {(id) => {
            const user = () => client().users.get(id);
            return (
              <SettingsRow
                icon={
                  <Avatar
                    size={32}
                    src={user()?.avatarURL}
                    fallback={user()?.displayName ?? "?"}
                  />
                }
                title={user()?.displayName ?? id}
                description={user() ? `@${user()!.username}` : undefined}
                control={() => (
                  <Button
                    size="sm"
                    variant="tonal"
                    data-testid="stop-ignoring"
                    onPress={() => unignoreUser(client(), id).catch(showError)}
                  >
                    <Trans>Stop ignoring</Trans>
                  </Button>
                )}
              />
            );
          }}
        </For>
      </Show>
    </SettingsSection>
  );
}

import { For } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { Avatar, Dialog, DialogProps, List, OverflowingText } from "@revolt/ui";
import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";

import { useModals } from "..";
import { Modals } from "../types";

export function UserProfileMutualFriendsModal(
  props: DialogProps & Modals & { type: "user_profile_mutual_friends" },
) {
  const { openModal } = useModals();

  return (
    <Dialog
      minWidth={420}
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Mutual friends</Trans>}
      actions={[{ text: <Trans>Close</Trans> }]}
    >
      <List>
        <For each={props.users}>
          {(user) => (
            <List.Item
              onClick={() =>
                openModal({
                  type: "user_profile",
                  user,
                  member: props.server?.getMember(user.id),
                })
              }
            >
              <div slot="icon">
                <AvatarDecoration
                  decoration={user?.style?.decoration}
                  file={user?.style?.decoration_file}
                  size={36}
                >
                  <Avatar
                    size={36}
                    src={user.animatedAvatarURL}
                    fallback={user.displayName}
                  />
                </AvatarDecoration>
              </div>
              <OverflowingText>{user.username}</OverflowingText>
            </List.Item>
          )}
        </For>
      </List>
    </Dialog>
  );
}

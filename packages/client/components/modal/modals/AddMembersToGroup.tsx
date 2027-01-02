import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { VoiceName } from "@revolt/ui/components/features/voice/VoiceName";
import { createFormControl, createFormGroup } from "solid-forms";
import { createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import {
  Avatar,
  Column,
  Dialog,
  DialogProps,
  Form2,
  Row,
  TextField,
} from "@revolt/ui";

import { anyTextMatches, compareNames } from "@revolt/common/lib/arabicFold";
import { useModals } from "..";
import { Modals } from "../types";

/**
 * Add members to an existing group
 */
export function AddMembersToGroupModal(
  props: DialogProps & Modals & { type: "add_members_to_group" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();

  const group = createFormGroup({
    users: createFormControl([] as string[], { required: true }),
  });

  async function onSubmit() {
    try {
      for (const user of group.controls.users.value) {
        await props.group.addMember(user);
      }

      props.onClose();
    } catch (err) {
      showError(err);
    }
  }

  const [filter, setFilter] = createSignal("");

  const users = createMemo(() =>
    client()
      .users.filter((user) => user.relationship === "Friend")
      .filter((user) => !props.group.recipientIds.has(user.id))
      .filter((user) =>
        anyTextMatches([user.displayName, user.username], filter()),
      )
      .toSorted((a, b) => compareNames(a.displayName, b.displayName))
      .map((user) => ({ item: user, value: user.id })),
  );

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      tone="invite"
      iconName="user-plus"
      minWidth={420}
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Add friends to group</Trans>}
      actions={[
        { text: <Trans>Close</Trans> },
        {
          text: <Trans>Add</Trans>,
          onClick: () => {
            onSubmit();
            return false;
          },
          isDisabled: !Form2.canSubmit(group),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Column>
          <TextField
            value={filter()}
            variant="filled"
            placeholder={t`Search for users...`}
            onInput={(e) => setFilter(e.currentTarget.value)}
          />

          <Form2.VirtualSelect
            items={users()}
            control={group.controls.users}
            itemHeight={48}
            multiple
          >
            {(item) => (
              <Row align>
                <AvatarDecoration
                  decoration={item?.style?.decoration}
                  file={item?.style?.decoration_file}
                  size={32}
                >
                  <Avatar
                    src={item.animatedAvatarURL}
                    fallback={item.displayName}
                    size={32}
                  />
                </AvatarDecoration>{" "}
                <span>
                  <VoiceName name={item.displayName} user={item} />
                </span>
              </Row>
            )}
          </Form2.VirtualSelect>
        </Column>
      </form>
    </Dialog>
  );
}

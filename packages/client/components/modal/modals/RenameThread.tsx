import { createFormControl, createFormGroup } from "solid-forms";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { Column, Dialog, DialogProps, Form2 } from "@revolt/ui";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * A new name for a thread or a post of a forum
 */
export function RenameThreadModal(
  props: DialogProps & Modals & { type: "rename_thread" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();
  const post = () =>
    !!client().channels.get(props.channel.parentId ?? "")?.isForum;

  const group = createFormGroup({
    // eslint-disable-next-line solid/reactivity
    name: createFormControl(props.channel.name ?? "", { required: true }),
  });
  const name = () => group.controls.name.value.trim();

  async function onSubmit() {
    if (!name() || name() === props.channel.name) return;
    try {
      await props.channel.editThread({ name: name() });
      props.onClose();
    } catch (error) {
      showError(error);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      tone="edit"
      show={props.show}
      onClose={props.onClose}
      title={post() ? <Trans>Rename post</Trans> : <Trans>Rename thread</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Save</Trans>,
          onClick: () => {
            void onSubmit();
            return false;
          },
          isDisabled:
            !Form2.canSubmit(group) || !name() || name() === props.channel.name,
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Column>
          <Form2.TextField
            minlength={1}
            maxlength={100}
            counter
            name="name"
            control={group.controls.name}
            label={post() ? t`Title` : t`Thread name`}
          />
        </Column>
      </form>
    </Dialog>
  );
}

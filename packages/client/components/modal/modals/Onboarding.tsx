import { createFormControl, createFormGroup } from "solid-forms";

import { Trans, useLingui } from "@lingui/solid/macro";

import { usernameProblem } from "@revolt/common/usernameRule";
import { Column, Dialog, DialogProps, Form2 } from "@revolt/ui";

import { useModals } from "..";
import { Modals } from "../types";

// TODO: port the onboarding modal design

/**
 * Modal to pick a new username
 */
export function OnboardingModal(
  props: DialogProps & Modals & { type: "onboarding" },
) {
  const { t } = useLingui();
  const { showError } = useModals();

  const group = createFormGroup({
    username: createFormControl("", { required: true }),
  });

  const problem = () => {
    const value = group.controls.username.value.trim();
    if (!value) return undefined;
    switch (usernameProblem(value)) {
      case "characters":
        return t`Use Latin letters (a-z), numbers, underscores (_) or dots (.).`;
      case "dots":
        return t`No two dots in a row.`;
      case "short":
        return t`Use at least 2 characters.`;
    }
    return undefined;
  };

  async function onSubmit() {
    if (problem()) return;
    try {
      await props.callback(group.controls.username.value);
      props.onClose();
    } catch (error) {
      showError(error);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      tone="info"
      iconName="sparkle"
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Choose username</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Good</Trans>,
          onClick: () => {
            onSubmit();
            return false;
          },
          isDisabled: !Form2.canSubmit(group) || !!problem(),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Column>
          <Form2.TextField
            minlength={2}
            maxlength={32}
            counter
            name="username"
            autocapitalize="none"
            spellcheck={false}
            control={group.controls.username}
            label={t`Username`}
            error={problem()}
            helper={t`Latin letters, numbers, _ and . (2 to 32).`}
          />
        </Column>
      </form>
    </Dialog>
  );
}

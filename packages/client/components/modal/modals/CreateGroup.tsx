import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { VoiceName } from "@revolt/ui/components/features/voice/VoiceName";
import { createFormControl, createFormGroup } from "solid-forms";
import { Show, createMemo, createSignal } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import {
  Avatar,
  Dialog,
  DialogProps,
  Form2,
  Row,
  Text,
  TextField,
} from "@revolt/ui";

import { StepsLine } from "@revolt/ui/components/design/StepCard";
import { styled } from "styled-system/jsx";

import { anyTextMatches, compareNames } from "@revolt/common/lib/arabicFold";
import { useModals } from "..";
import { Modals } from "../types";

/**
 * Create a new group and optionally add members
 */
export function CreateGroupModal(
  props: DialogProps & Modals & { type: "create_group" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();

  const group = createFormGroup({
    name: createFormControl("", { required: true }),
    users: createFormControl([] as string[]),
  });

  async function onSubmit() {
    try {
      await props.client.channels.createGroup(
        group.controls.name.value,
        group.controls.users.value,
      );

      props.onClose();
    } catch (err) {
      showError(err);
    }
  }

  const [filter, setFilter] = createSignal("");

  const users = createMemo(() =>
    client()
      .users.filter((user) => user.relationship === "Friend")
      .filter((user) =>
        anyTextMatches([user.displayName, user.username], filter()),
      )
      .toSorted((a, b) => compareNames(a.displayName, b.displayName))
      .map((user) => ({ item: user, value: user.id })),
  );

  const submit = Form2.useSubmitHandler(group, onSubmit);

  // who first, then the name (as in the desktop app)
  const [step, setStep] = createSignal(0);
  const [reached, setReached] = createSignal(0);
  let form!: HTMLFormElement;
  function go(to: number) {
    setStep(to);
    setReached(Math.max(reached(), to));
    queueMicrotask(() =>
      form
        .querySelector<HTMLInputElement>(`[data-part="${to}"] input`)
        ?.focus(),
    );
  }

  return (
    <Dialog
      tone="create"
      iconName="users-three"
      appearance="creation"
      size="sm"
      showClose={false}
      persistent={
        !!group.controls.name.value || !!group.controls.users.value.length
      }
      show={props.show}
      onClose={props.onClose}
      title={
        step() === 0 ? t`Who is in the group?` : t`What is the group called?`
      }
      description={
        step() === 0
          ? t`Pick your friends; more can join later.`
          : t`Everyone in it sees this name.`
      }
      steps={
        <StepsLine
          steps={[t`Members`, t`Name`]}
          now={step()}
          reached={reached()}
          onStep={go}
        />
      }
      actions={
        step() === 0
          ? [
              { variant: "text", text: <Trans>Cancel</Trans> },
              {
                text: <Trans>Next</Trans>,
                onClick: () => {
                  go(1);
                  return false;
                },
              },
            ]
          : [
              {
                variant: "text",
                placement: "start",
                text: <Trans>Back</Trans>,
                onClick: () => {
                  go(0);
                  return false;
                },
              },
              { variant: "text", text: <Trans>Cancel</Trans> },
              {
                text: <Trans>Create</Trans>,
                onClick: () => {
                  onSubmit();
                  return false;
                },
                isDisabled: !Form2.canSubmit(group),
              },
            ]
      }
      isDisabled={group.isPending}
    >
      <form
        ref={form}
        onSubmit={(event) => {
          // Enter in the search field is not "create"
          if (step() === 0) {
            event.preventDefault();
            go(1);
          } else submit(event);
        }}
      >
        <Part data-part="1" hidden={step() !== 1}>
          <Form2.TextField
            minlength={1}
            maxlength={32}
            counter
            name="name"
            control={group.controls.name}
            label={t`Group name`}
          />
        </Part>
        <Part data-part="0" hidden={step() !== 0}>
          <Row align style={{ "justify-content": "space-between" }}>
            <Text class="label">
              <Trans>Select members to add</Trans>
            </Text>
            <Show when={group.controls.users.value.length}>
              <Text class="label">
                <Plural
                  value={group.controls.users.value.length}
                  one="# selected"
                  other="# selected"
                />
              </Text>
            </Show>
          </Row>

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
        </Part>
      </form>
    </Dialog>
  );
}

const Part = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    "&[hidden]": { display: "none" },
  },
});

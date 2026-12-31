import { createFormControl, createFormGroup } from "solid-forms";
import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import {
  type StepChoice,
  Column,
  Dialog,
  DialogProps,
  Form2,
  SettingsRow,
  StepChoices,
  StepsLine,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to create a new server channel
 */
export function CreateChannelModal(
  props: DialogProps & Modals & { type: "create_channel" },
) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { showError } = useModals();

  const group = createFormGroup({
    name: createFormControl("", { required: true }),
    description: createFormControl(""),
    type: createFormControl<string>(props.initialType ?? "Text"),
  });

  // hidden from @everyone until access is given
  const [isPrivate, setPrivate] = createSignal(false);

  async function onSubmit() {
    try {
      const kind = group.controls.type.value;
      const description = group.controls.description.value.trim();
      const catId = props.categoryId;
      // one request: type, name, description, category and privacy
      const voiceRoom = kind === "Voice" || kind === "Stage";
      const channel = await props.server.createChannel({
        type: voiceRoom ? "Voice" : kind === "Forum" ? "Forum" : "Text",
        name: group.controls.name.value,
        ...(description ? { description } : {}),
        // a stage is a voice room with speakers and an audience
        ...(kind === "Stage" ? { voice: { stage: true } } : {}),
        ...(kind === "Announcement" ? { announcement: true } : {}),
        ...(catId && catId !== "default" ? { category: catId } : {}),
        ...(isPrivate() ? { private: true } : {}),
      } as Parameters<typeof props.server.createChannel>[0]);
      const newChId = channel.id;

      if (props.cb) {
        props.cb(channel);
      } else {
        navigate(`/server/${props.server.id}/channel/${newChId}`);
      }

      props.onClose();
    } catch (error) {
      showError(error);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  // the type first, then its name: as in the desktop app
  const [step, setStep] = createSignal(0);
  const [reached, setReached] = createSignal(0);
  function go(to: number) {
    setStep(to);
    setReached((before) => Math.max(before, to));
  }

  const kinds = (): StepChoice<string>[] => [
    {
      value: "Text",
      label: t`Text`,
      detail: t`Messages, images, GIFs and links`,
      icon: <Icon name="hash" size={24} />,
    },
    {
      value: "Voice",
      label: t`Voice`,
      detail: t`Talk, video and screen sharing`,
      icon: <Icon name="speaker-high" size={24} />,
    },
    {
      value: "Stage",
      label: t({ message: "Stage", context: "channel-type" }),
      detail: t`Speakers talk, everyone else listens and can ask to speak.`,
      icon: <Icon name="waveform" size={24} />,
    },
    {
      value: "Announcement",
      label: t`Announcement`,
      detail: t`News and updates. Only moderators post, everyone reads.`,
      icon: <Icon name="megaphone" size={24} />,
    },
    ...(props.server.forumsDisabled
      ? []
      : [
          {
            value: "Forum",
            label: t`Forum`,
            detail: t`Posts with a title and tags; each post has its own conversation.`,
            icon: <Icon name="note-pencil" size={24} />,
          },
        ]),
  ];

  return (
    <Dialog
      appearance="creation"
      tone="create"
      iconName={
        group.controls.type.value === "Voice"
          ? "speaker-high"
          : group.controls.type.value === "Stage"
            ? "waveform"
            : group.controls.type.value === "Announcement"
              ? "megaphone"
              : group.controls.type.value === "Forum"
                ? "note-pencil"
                : "hash"
      }
      showClose={false}
      show={props.show}
      onClose={props.onClose}
      steps={
        <StepsLine
          steps={[t`Type`, t`Details`]}
          now={step()}
          reached={reached()}
          onStep={go}
        />
      }
      title={
        step() === 0 ? (
          <Trans>What kind of channel?</Trans>
        ) : (
          <Trans>What is it called?</Trans>
        )
      }
      description={
        props.server.categories?.find(
          (category) => category.id === props.categoryId,
        )?.title ?? <Trans>Channels are where your community talks.</Trans>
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
                text: <Trans>Create channel</Trans>,
                onClick: () => {
                  onSubmit();
                  return false;
                },
                isDisabled: !Form2.canSubmit(group),
                isLoading: group.isPending,
              },
            ]
      }
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Show when={step() === 0}>
          <StepChoices
            aria-label={t`Type`}
            value={group.controls.type.value}
            options={kinds()}
            onChange={(kind) => group.controls.type.setValue(kind)}
          />
        </Show>
        <Show when={step() === 1}>
          <Column gap="lg">
            <Form2.TextField
              minlength={1}
              maxlength={32}
              counter
              name="name"
              control={group.controls.name}
              label={t`Channel name`}
              placeholder={
                group.controls.type.value === "Voice"
                  ? t`Voice channel`
                  : group.controls.type.value === "Stage"
                    ? t`Stage`
                    : "new-channel"
              }
              prefix={
                group.controls.type.value !== "Voice" &&
                group.controls.type.value !== "Stage"
                  ? "#"
                  : undefined
              }
            />
            <Form2.TextField
              maxlength={1024}
              name="description"
              control={group.controls.description}
              label={t`Description (optional)`}
              placeholder={t`What this channel is for`}
            />
            {/* one boxed row, on the same edges as the fields above it */}
            <PrivateWell>
              <SettingsRow
                icon={<Icon name="lock-simple" size={20} />}
                title={<Trans>Private channel</Trans>}
                description={
                  <Trans>
                    Only you and the roles or members you add can see it.
                  </Trans>
                }
                control={(ids) => (
                  <Toggle
                    checked={isPrivate()}
                    aria-labelledby={ids.labelId}
                    onChange={() => setPrivate(!isPrivate())}
                  />
                )}
              />
            </PrivateWell>
          </Column>
        </Show>
      </form>
    </Dialog>
  );
}

/** The private switch on the field colours, like the fields above it */
const PrivateWell = styled("div", {
  base: {
    borderRadius: "var(--z-shape-inner, 12px)",
    border: "1px solid var(--z-field-border, var(--z-border-subtle))",
    background: "var(--z-field-bg, var(--z-bg-input))",
    "& > *": { background: "transparent !important" },
  },
});

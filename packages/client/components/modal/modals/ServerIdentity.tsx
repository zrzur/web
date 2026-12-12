import { createFormControl, createFormGroup } from "solid-forms";
import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { isolate } from "@revolt/common/lib/isolate";
import { API } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { useInstance } from "@revolt/instance";
import {
  Avatar,
  Button,
  Dialog,
  DialogProps,
  Form2,
  humanFileSize,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useModals } from "..";
import { Modals } from "../types";

import { MemberLinkedRoles } from "@revolt/app/interface/settings/server/roles/LinkedRoleRow";

import { cropProcess } from "./CropProcess";

/**
 * Per-server identity: the picture in one box on top, the names under it.
 *
 * [ (avatar)  Server avatar          [Change] [Remove] ]
 * [           Up to 4 MB                               ]
 * Nickname              Pronouns
 * [                   ] [                   ]
 *
 * Moderators changing someone else's nickname get the box with a
 * read-only picture and only the nickname field.
 */
export function ServerIdentityModal(
  props: DialogProps & Modals & { type: "server_identity" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const describeError = useError();
  const instance = useInstance();

  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string>();

  /* eslint-disable solid/reactivity */
  const self = !!props.member.user?.self;
  const group = createFormGroup({
    avatar: createFormControl<string | File[] | null>(
      props.member.avatar ? props.member.animatedAvatarURL : null,
    ),
    pronouns: createFormControl<string>(props.member.pronouns ?? ""),
    nickname: createFormControl(props.member.nickname ?? ""),
  });
  /* eslint-enable solid/reactivity */

  const avatarLimit = () =>
    instance.limits().file_upload_size_limits["avatars"];

  async function onSubmit() {
    if (saving()) return;
    setError(undefined);
    setSaving(true);
    try {
      const changes: API.DataMemberEdit = {
        remove: [],
      };

      if (group.controls.nickname.isDirty) {
        const nickname = group.controls.nickname.value.trim();
        if (nickname) {
          changes.nickname = nickname;
        } else {
          changes.remove!.push("Nickname");
        }
      }

      if (group.controls.avatar.isDirty) {
        if (!group.controls.avatar.value) {
          changes.remove!.push("Avatar");
        } else if (Array.isArray(group.controls.avatar.value)) {
          changes.avatar = await client().uploadFile(
            "avatars",
            group.controls.avatar.value[0],
            instance.mediaUrl,
          );
        }
      }

      if (group.controls.pronouns.isDirty) {
        const pronouns = group.controls.pronouns.value.trim();
        if (pronouns) {
          changes.pronouns = pronouns;
        } else {
          changes.remove!.push("Pronouns");
        }
      }

      await props.member.edit(changes);
      props.onClose();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  let picker: HTMLDivElement | undefined;
  /** the Change button opens the same file chooser as the picture */
  const choose = () =>
    picker?.querySelector<HTMLElement>("[role='button']")?.click();

  function removeAvatar() {
    group.controls.avatar.setValue(null);
    group.controls.avatar.markDirty(true);
  }

  return (
    <Dialog
      tone="edit"
      iconName="identification-card"
      show={props.show}
      onClose={props.onClose}
      size="md"
      title={
        <Show
          when={self}
          fallback={
            <Trans>
              Change{" "}
              {props.member.nickname ??
                props.member.user?.displayName ??
                props.member.user?.username}
              's nickname
            </Trans>
          }
        >
          <Trans>Change identity on {isolate(props.member.server!.name)}</Trans>
        </Show>
      }
      description={
        <Show
          when={self}
          fallback={<Trans>Only shown on {props.member.server!.name}.</Trans>}
        >
          <Trans>Server only. Empty fields use your main profile.</Trans>
        </Show>
      }
      error={error()}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Save</Trans>,
          // the dialog closes itself on success; errors stay inline
          onClick: () => {
            onSubmit();
            return false;
          },
          isLoading: saving(),
          isDisabled: !Form2.canSubmit(group),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Layout>
          <PictureBox>
            <Show
              when={self}
              fallback={
                <Avatar
                  src={props.member.animatedAvatarURL}
                  fallback={props.member.user?.displayName}
                  size={72}
                />
              }
            >
              <AvatarPicker
                ref={picker}
                style={{
                  "--main-avatar": props.member.user?.animatedAvatarURL
                    ? `url('${props.member.user.animatedAvatarURL}')`
                    : undefined,
                }}
              >
                <Form2.FileInput
                  control={group.controls.avatar}
                  accept="image/*"
                  label={t`Change server avatar`}
                  imageJustify={false}
                  imageHeight={72}
                  allowRemoval={false}
                  hideMaxSize
                  maxSize={avatarLimit()}
                  process={cropProcess({
                    ratio: 1,
                    ratioLabel: t`Square`,
                    openModal,
                    allowModeToggle: false,
                    dialogTitle: t`Crop avatar`,
                    circularMask: true,
                  })}
                />
              </AvatarPicker>
            </Show>

            <Hint>
              <Show
                when={self}
                fallback={
                  <strong dir="auto">
                    {props.member.user?.displayName ??
                      props.member.user?.username}
                  </strong>
                }
              >
                <strong>
                  <Show
                    when={group.controls.avatar.value}
                    fallback={<Trans>Using your main avatar</Trans>}
                  >
                    <Trans>Server avatar</Trans>
                  </Show>
                </strong>
                <span>
                  <Trans>Up to {humanFileSize(avatarLimit())}</Trans>
                </span>
              </Show>
            </Hint>

            <Show when={self}>
              <PictureActions>
                <Button size="sm" variant="tonal" onPress={choose}>
                  <Trans>Change</Trans>
                </Button>
                <Show when={group.controls.avatar.value}>
                  <Button size="sm" variant="text" onPress={removeAvatar}>
                    <Icon name="trash" size={16} />
                    <Trans>Remove</Trans>
                  </Button>
                </Show>
              </PictureActions>
            </Show>
          </PictureBox>

          <Fields data-single={!self || undefined}>
            <Form2.TextField
              minlength={1}
              maxlength={32}
              counter
              name="nickname"
              label={t`Nickname`}
              control={group.controls.nickname}
              placeholder={props.member.user?.displayName}
              autocomplete="off"
            />
            <Show when={self}>
              <Form2.TextField
                minlength={1}
                maxlength={24}
                counter
                name="pronouns"
                control={group.controls.pronouns}
                label={t`Pronouns`}
                placeholder={props.member.user?.pronouns ?? t`e.g. they/them`}
                autocomplete="off"
              />
            </Show>
          </Fields>
          <Show when={self}>
            <MemberLinkedRoles
              server={props.member.server!}
              memberRoles={props.member.roles ?? []}
            />
          </Show>
        </Layout>
      </form>
    </Dialog>
  );
}

const Layout = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    minWidth: 0,
  },
});

/** the picture and what it is, in the box colour of a Settings group */
const PictureBox = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "14px 16px",
    padding: "14px 16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
  },
});

/**
 * The round picture. With no server avatar it shows the main one as it is
 * (it is the one in use); the upload mark only on hover and focus.
 */
const AvatarPicker = styled("div", {
  base: {
    flexShrink: 0,
    "& [role='button']": {
      borderRadius: "50%",
      borderStyle: "solid",
      borderColor: "var(--z-border-subtle)",
    },
    "& [role='button'][data-empty='true']": {
      borderStyle: "solid",
      backgroundImage: "var(--main-avatar, none)",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    // the upload mark only when asked for, not over the picture in use
    "& [role='button'][data-empty='true']:not(:hover):not(:focus-visible) > :last-child":
      { opacity: 0 },
  },
});

const Hint = styled("div", {
  base: {
    flex: "1 1 140px",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    fontSize: "13px",
    lineHeight: "18px",

    "& strong": {
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& span": { color: "var(--z-fg-muted)", fontSize: "12px" },
  },
});

const PictureActions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    flexShrink: 0,
    marginInlineStart: "auto",
  },
});

/** the names side by side; one column on narrow windows */
const Fields = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "16px",
    minWidth: 0,
    "&[data-single]": { gridTemplateColumns: "minmax(0, 1fr)" },
    "@media (max-width: 520px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

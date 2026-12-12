import { createFormControl, createFormGroup } from "solid-forms";
import { For, createEffect, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { useInstance } from "@revolt/instance";
import { Column, Form2, SettingsSection, humanFileSize } from "@revolt/ui";

import { useModals } from "@revolt/modal";
import { cropProcess } from "@revolt/modal/modals/CropProcess";
import { ServerSettingsProps } from "../ServerSettings";
import { SaveSlot } from "./pageSave";

/** What the profile fields hold while being edited */
export type ProfileDraft = {
  name: string;
  description: string;
  icon: string | File[] | null;
  banner: string | File[] | null;
};

/**
 * Server profile: icon, banner, name and description
 */
export default function ServerOverview(
  props: ServerSettingsProps & {
    /** Called with what the fields hold right now (for the live preview) */
    onDraft?: (draft: ProfileDraft) => void;
  },
) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const { openModal } = useModals();
  const describeError = useError();

  /* eslint-disable solid/reactivity */
  const editGroup = createFormGroup({
    name: createFormControl(props.server.name),
    description: createFormControl(props.server.description || ""),
    icon: createFormControl<string | File[] | null>(
      props.server.animatedIconURL,
    ),
    banner: createFormControl<string | File[] | null>(props.server.bannerURL),
  });

  /* eslint-enable solid/reactivity */

  // update fields (if they are not dirty) ourselves:
  createEffect(
    on(
      () => props.server.name,
      (name) =>
        !editGroup.controls.name.isDirty &&
        editGroup.controls.name.setValue(name),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.description,
      (description) =>
        !editGroup.controls.description.isDirty &&
        editGroup.controls.description.setValue(description ?? ""),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.animatedIconURL,
      (icon) =>
        !editGroup.controls.icon.isDirty &&
        editGroup.controls.icon.setValue(icon ?? null),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.bannerURL,
      (banner) =>
        !editGroup.controls.banner.isDirty &&
        editGroup.controls.banner.setValue(banner ?? null),
      { defer: true },
    ),
  );

  createEffect(() =>
    props.onDraft?.({
      name: editGroup.controls.name.value,
      description: editGroup.controls.description.value,
      icon: editGroup.controls.icon.value,
      banner: editGroup.controls.banner.value,
    }),
  );

  function onReset() {
    editGroup.controls.name.setValue(props.server.name);
    editGroup.controls.description.setValue(props.server.description || "");
    editGroup.controls.icon.setValue(props.server.animatedIconURL ?? null);
    editGroup.controls.banner.setValue(props.server.bannerURL ?? null);
  }

  async function onSubmit() {
    const changes: Parameters<Server["edit"]>[0] = { remove: [] };

    if (editGroup.controls.name.isDirty) {
      changes.name = editGroup.controls.name.value.trim();
    }

    if (editGroup.controls.description.isDirty) {
      const description = editGroup.controls.description.value.trim();

      if (description) {
        changes.description = description;
      } else {
        changes.remove!.push("Description");
      }
    }

    if (editGroup.controls.icon.isDirty) {
      if (!editGroup.controls.icon.value) {
        changes.remove!.push("Icon");
      } else if (Array.isArray(editGroup.controls.icon.value)) {
        changes.icon = await client().uploadFile(
          "icons",
          editGroup.controls.icon.value[0],
          instance.mediaUrl,
        );
      }
    }

    if (editGroup.controls.banner.isDirty) {
      if (!editGroup.controls.banner.value) {
        changes.remove!.push("Banner");
      } else if (Array.isArray(editGroup.controls.banner.value)) {
        changes.banner = await client().uploadFile(
          "banners",
          editGroup.controls.banner.value[0],
          instance.mediaUrl,
        );
      }
    }

    await props.server.edit(changes);
  }

  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string>();

  async function save() {
    if (saving() || !editGroup.isDirty) return;
    setError(undefined);
    setSaving(true);
    try {
      await onSubmit();
      for (const control of Object.values(editGroup.controls))
        control.markDirty(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    onReset();
    for (const control of Object.values(editGroup.controls))
      control.markDirty(false);
    setError(undefined);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Column gap="xl">
        <SettingsSection>
          {/* two rows: the picture beside the name, the banner beside the
              description, each centred on its field (owner, 2026-12-08) */}
          <ProfileGrid>
            <MediaCell data-testid="server-icon-cell">
              <Form2.FileInput
                control={editGroup.controls.icon}
                accept="image/*"
                label={t`Change server icon`}
                removeCorner
                removeLabel={t`Remove server icon`}
                imageJustify={false}
                imageHeight={96}
                hideMaxSize
                maxSize={instance.limits().file_upload_size_limits["icons"]}
                process={cropProcess({
                  ratio: 1,
                  ratioLabel: t`Square`,
                  openModal,
                  circularMask: true,
                  allowModeToggle: false,
                  dialogTitle: t`Crop server icon`,
                })}
              />
              <Caption>
                <PictureCaption
                  text={t`512 × 512 px · up to ${humanFileSize(
                    instance.limits().file_upload_size_limits["icons"],
                  )}`}
                />
              </Caption>
            </MediaCell>
            <FieldCell>
              <Form2.TextField
                minlength={1}
                maxlength={32}
                counter
                name="name"
                control={editGroup.controls.name}
                label={t`Server name`}
              />
            </FieldCell>
            <MediaCell data-testid="server-banner-cell">
              <Form2.FileInput
                control={editGroup.controls.banner}
                accept="image/*"
                label={t`Change server banner`}
                removeCorner
                removeLabel={t`Remove server banner`}
                imageAspect="16/9"
                imageRounded={false}
                imageJustify={false}
                imageHeight={72}
                hideMaxSize
                maxSize={instance.limits().file_upload_size_limits["banners"]}
                process={cropProcess({
                  ratio: 16 / 9,
                  ratioLabel: t`Banner`,
                  openModal,
                  allowModeToggle: false,
                  dialogTitle: t`Crop server banner`,
                  // sharp on large screens, small enough to load fast
                  maxWidth: 2560,
                  outputType: "image/webp",
                  outputQuality: 0.92,
                })}
              />
              <Caption>
                <strong>
                  <Trans>Server banner</Trans>
                </strong>
                <PictureCaption
                  text={t`1920 × 1080 px · up to ${humanFileSize(
                    instance.limits().file_upload_size_limits["banners"],
                  )}`}
                />
              </Caption>
            </MediaCell>
            <FieldCell>
              <Form2.TextField
                autosize
                min-rows={3}
                maxlength={1024}
                counter
                name="description"
                control={editGroup.controls.description}
                label={t`Description`}
                placeholder={t`This server is about...`}
              />
            </FieldCell>
          </ProfileGrid>
        </SettingsSection>

        <SaveSlot
          show={editGroup.isDirty}
          saving={saving()}
          error={error()}
          onReset={reset}
        />
      </Column>
    </form>
  );
}

/** A picture's size line, on one line */
function PictureCaption(props: { text: string }) {
  return <span style={{ display: "block" }}>{props.text}</span>;
}

/**
 * The profile box: a column of pictures and a column of fields, one row
 * each (picture and name, banner and description), each picture centred
 * on its field's box. One column on narrow screens.
 */
const ProfileGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "164px minmax(0, 1fr)",
    // each picture lines up with its box, not with the label above it
    // (owner, 2026-12-12): a field's label and gap take 28px, the name box
    // is 44px high, the description box 84px
    alignItems: "start",
    columnGap: "24px",
    rowGap: "28px",
    padding: "16px",
    // the 96px picture centred on the name box (28 + 22 - 48); its caption
    // hangs into the gap below instead of making the name's row taller
    // (2 + 96 + 8 + 16 = 122, the name field is 72; the caption is one
    // line in the 164px column)
    "& > [data-testid='server-icon-cell']": {
      paddingTop: "2px",
      marginBottom: "-50px",
    },
    // the 72px banner centred on the description box (28 + 42 - 36)
    "& > [data-testid='server-banner-cell']": { paddingTop: "34px" },
    "@media (max-width: 600px)": {
      gridTemplateColumns: "minmax(0, 1fr)",
      rowGap: "16px",
      "& > [data-testid='server-icon-cell'], & > [data-testid='server-banner-cell']":
        { paddingTop: 0, marginBottom: 0 },
    },
  },
});

const MediaCell = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
  },
});

const FieldCell = styled("div", { base: { minWidth: 0 } });

const Caption = styled("div", {
  base: {
    textAlign: "center",
    whiteSpace: "nowrap",
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
    "& strong": {
      display: "block",
      fontSize: "13px",
      lineHeight: "18px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
  },
});

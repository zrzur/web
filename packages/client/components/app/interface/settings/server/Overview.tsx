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
import {
  type BannerPreset,
  BANNER_PRESETS,
  presetFile,
  presetUrl,
} from "./bannerPresets";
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

  /** A ready-made banner, drawn and put in as the server's new banner */
  async function pickPreset(preset: BannerPreset) {
    const file = await presetFile(preset).catch(() => undefined);
    if (!file) return;
    const control = editGroup.controls.banner;
    control.setErrors(null);
    control.setValue([file]);
    control.markDirty(true);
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
          {/* who the server is: the icon beside the name (the same height
              as the name's label and box), the description under them;
              then the banner on its own, at the box's full width (owner,
              2026-12-12) */}
          <ProfileBox>
            <IdentityRow>
              <IconCell data-testid="server-icon-cell">
                <Form2.FileInput
                  control={editGroup.controls.icon}
                  accept="image/*"
                  label={t`Change server icon`}
                  removeCorner
                  removeLabel={t`Remove server icon`}
                  imageJustify={false}
                  imageHeight={ICON_SIZE}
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
              </IconCell>
              <NameCell>
                <Form2.TextField
                  minlength={1}
                  maxlength={32}
                  counter
                  name="name"
                  control={editGroup.controls.name}
                  label={t`Server name`}
                />
              </NameCell>
            </IdentityRow>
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
            <BannerBlock data-testid="server-banner-cell">
              <BannerHead>
                <MediaLabel>
                  <Trans>Server banner</Trans>
                </MediaLabel>
                <MediaHint>
                  {t`1920 × 1080 px · up to ${humanFileSize(
                    instance.limits().file_upload_size_limits["banners"],
                  )}`}
                </MediaHint>
              </BannerHead>
              <Form2.FileInput
                control={editGroup.controls.banner}
                accept="image/*"
                label={t`Change server banner`}
                removeCorner
                removeLabel={t`Remove server banner`}
                imageAspect="16/9"
                imageRounded={false}
                imageJustify={false}
                imageHeight={BANNER_HEIGHT}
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
              {/* ready-made banners: one press puts it in, as a picture of
                  their own would (owner, 2026-12-12) */}
              <PresetLabel>
                <Trans>Or pick one of ours</Trans>
              </PresetLabel>
              <PresetGrid>
                <For each={BANNER_PRESETS}>
                  {(preset, index) => (
                    <PresetButton
                      type="button"
                      aria-label={t`Use banner ${index() + 1}`}
                      style={{ "background-color": preset.colour }}
                      onClick={() => void pickPreset(preset)}
                    >
                      <img src={presetUrl(preset)} alt="" />
                    </PresetButton>
                  )}
                </For>
              </PresetGrid>
            </BannerBlock>
          </ProfileBox>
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

/** The icon: as high as the name field beside it (20px label, 8px gap,
 * 44px box) */
const ICON_SIZE = 72;

/** The profile box: the server's icon and name, its description, then
 * its banner on its own */
const ProfileBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    padding: "16px",
  },
});

const IdentityRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    gap: "16px",
  },
});

/** The icon centred on the name's box (72px circle, 44px box): it hangs
 * 14px below the row, into the gap before the description */
const IconCell = styled("div", {
  base: { flexShrink: 0, marginBottom: "-14px" },
});

/** The banner picture: 16:9, small enough not to fill the box */
const BANNER_HEIGHT = 112;

const PresetLabel = styled("span", {
  base: {
    marginTop: "4px",
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
  },
});

const PresetGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    gap: "8px",
  },
});

const PresetButton = styled("button", {
  base: {
    display: "block",
    padding: 0,
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "6px",
    overflow: "hidden",
    aspectRatio: "16 / 9",
    cursor: "pointer",
    "& img": {
      display: "block",
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
    _hover: { borderColor: "var(--z-fg-muted)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const NameCell = styled("div", { base: { flex: 1, minWidth: 0 } });

/** The banner on its own: a line above, its name and size on one row,
 * the picture at the full width */
const BannerBlock = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    paddingTop: "20px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const BannerHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "12px",
  },
});

/** As a text field's label, so the four read as one form */
const MediaLabel = styled("span", {
  base: {
    fontSize: "13px",
    fontWeight: 600,
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const MediaHint = styled("span", {
  base: {
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
    whiteSpace: "nowrap",
    fontVariantNumeric: "tabular-nums",
  },
});

import { For, Show, createResource, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { useInstance } from "@revolt/instance";
import { TextWithEmoji } from "@revolt/markdown";
import {
  Button,
  Column,
  IconButton,
  SettingsSection,
  TextField,
} from "@revolt/ui";
import {
  type StickerProblem,
  STICKER_ACCEPT,
  STICKER_DEFAULT_BYTES,
  STICKER_MAX_SIDE,
  prepareStickerFile,
  stickerNameFromFile,
} from "@revolt/ui/components/features/messaging/stickers/stickerFile";
import {
  createSticker,
  deleteSticker,
  stickerUrl,
  stickersOf,
} from "@revolt/ui/components/features/messaging/stickers/stickerStore";
import { Icon } from "@revolt/ui/icons/Icon";

import { isOneEmoji } from "../soundboard/soundFile";

/**
 * Sticker settings: upload a picture with a name, a description and an
 * emoji, see the server's stickers, remove one. Laid out like the soundboard
 * page next to it.
 */
export function StickerList(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const describeError = useError();

  const entry = () => stickersOf(client(), props.server);
  const [loaded] = createResource(entry, (list) => list.load());
  const stickers = () => [...entry().stickers.values()];
  const limit = () => entry().limit();
  const isFull = () => !!limit() && stickers().length >= limit();
  const maxBytes = () =>
    instance.limits().file_upload_size_limits["stickers"] ??
    STICKER_DEFAULT_BYTES;
  const maxKb = () => Math.round(maxBytes() / 1000);

  const [file, setFile] = createSignal<File>();
  const [preview, setPreview] = createSignal<string>();
  const [name, setName] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [emoji, setEmoji] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  let input: HTMLInputElement | undefined;

  // the picked picture is shown from memory until it is uploaded
  function showPreview(picked?: File) {
    const old = preview();
    if (old) URL.revokeObjectURL(old);
    setPreview(picked ? URL.createObjectURL(picked) : undefined);
  }
  onCleanup(() => showPreview(undefined));

  const problemText = (problem: StickerProblem) => {
    switch (problem) {
      case "type":
        return t`Pick a PNG, APNG, GIF or WebP picture.`;
      case "size":
        return t`This picture is too big. Stickers can be up to ${maxKb()} KB.`;
      case "animated_too_big":
        return t`This moving picture is larger than ${STICKER_MAX_SIDE} × ${STICKER_MAX_SIDE} pixels. Make it smaller first, so it keeps moving.`;
      default:
        return t`This file can't be read as a picture.`;
    }
  };

  async function pick(picked?: File) {
    setError(undefined);
    setFile(undefined);
    showPreview(undefined);
    if (!picked) return;
    const prepared = await prepareStickerFile(picked, maxBytes());
    if ("problem" in prepared) {
      setError(problemText(prepared.problem));
      return;
    }
    setFile(prepared.file);
    showPreview(prepared.file);
    if (!name()) setName(stickerNameFromFile(picked.name));
  }

  // one emoji, as a character (custom server emoji are not offered here)
  const emojiValid = () => !emoji().trim() || isOneEmoji(emoji().trim());
  const nameValid = () => name().trim().length >= 2;
  const canAdd = () =>
    emojiValid() && nameValid() && !!file() && !busy() && !isFull();

  async function add() {
    if (!canAdd()) return;
    setBusy(true);
    setError(undefined);
    try {
      const id = await client().uploadFile(
        "stickers",
        file()!,
        instance.mediaUrl,
      );
      const sticker = await createSticker(client(), props.server, id, {
        name: name().trim(),
        ...(description().trim() ? { description: description().trim() } : {}),
        ...(emoji().trim() ? { emoji: emoji().trim() } : {}),
      });
      entry().stickers.set(sticker._id, sticker);
      setFile(undefined);
      showPreview(undefined);
      setName("");
      setDescription("");
      setEmoji("");
      if (input) input.value = "";
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  // removing asks once more, on the tile itself
  const [confirming, setConfirming] = createSignal<string>();
  async function remove(id: string) {
    setConfirming(undefined);
    setError(undefined);
    try {
      await deleteSticker(client(), props.server, id);
      entry().stickers.delete(id);
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <Column gap="xl">
      <SettingsSection
        title={<Trans>Add a sticker</Trans>}
        description={
          <Show
            when={limit()}
            fallback={
              <Trans>
                Pictures members send on their own, larger than emoji.
              </Trans>
            }
          >
            <Trans>
              {Math.max(0, limit() - stickers().length)} of {limit()} stickers
              left.
            </Trans>
          </Show>
        }
      >
        <form
          style={{ display: "contents" }}
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <Upload>
            {/* the picture square picks the file itself (owner, 2026-12-11:
                no separate button) */}
            <PickedTile
              type="button"
              disabled={isFull() || busy()}
              data-picked={!!preview()}
              aria-label={file() ? t`Choose another` : t`Choose a picture`}
              title={file() ? t`Choose another` : t`Choose a picture`}
              onClick={() => input?.click()}
            >
              <Show
                when={preview()}
                fallback={
                  <>
                    <Icon name="upload-simple" size={24} />
                    <span>
                      <Trans>Choose a picture</Trans>
                    </span>
                  </>
                }
              >
                <img src={preview()} alt="" />
              </Show>
            </PickedTile>
            <input
              ref={input}
              type="file"
              hidden
              accept={STICKER_ACCEPT}
              data-sticker-file
              onChange={(event) => void pick(event.currentTarget.files?.[0])}
            />
            <NameField>
              <TextField
                label={t`Name`}
                name="sticker-name"
                value={name()}
                maxlength={30}
                counter
                onInput={(event) => setName(event.currentTarget.value)}
              />
            </NameField>
            <EmojiField>
              <TextField
                label={t`Emoji (optional)`}
                name="sticker-emoji"
                value={emoji()}
                maxlength={8}
                onInput={(event) => setEmoji(event.currentTarget.value)}
              />
            </EmojiField>
            <DescriptionField>
              <TextField
                label={t`Description (optional)`}
                name="sticker-description"
                value={description()}
                maxlength={100}
                counter
                onInput={(event) => setDescription(event.currentTarget.value)}
              />
            </DescriptionField>
            <Button type="submit" size="xl" isDisabled={!canAdd()}>
              <Show when={busy()} fallback={<Trans>Add sticker</Trans>}>
                <Trans>Uploading…</Trans>
              </Show>
            </Button>
            <Hint role={error() ? "alert" : undefined} data-error={!!error()}>
              <Show
                when={error()}
                fallback={
                  <Show
                    when={isFull()}
                    fallback={
                      <Show
                        when={emojiValid()}
                        fallback={<Trans>Use a single emoji.</Trans>}
                      >
                        <Trans>
                          A PNG, APNG, GIF or WebP picture of up to {maxKb()} KB
                          and {STICKER_MAX_SIDE} × {STICKER_MAX_SIDE} pixels,
                          then a name of at least 2 characters.
                        </Trans>
                      </Show>
                    }
                  >
                    <Trans>
                      All sticker slots are used. Remove a sticker, or add Wings
                      to the server for more.
                    </Trans>
                  </Show>
                }
              >
                {error()}
              </Show>
            </Hint>
          </Upload>
        </form>
      </SettingsSection>

      <SettingsSection title={<Trans>Stickers</Trans>}>
        <Show
          when={!loaded.loading}
          fallback={
            <Empty>
              <Trans>Loading…</Trans>
            </Empty>
          }
        >
          <Show
            when={stickers().length}
            fallback={
              <Empty data-stickers-empty>
                <Trans>No stickers yet.</Trans>
              </Empty>
            }
          >
            <Grid>
              <For each={stickers()}>
                {(sticker) => (
                  <Tile data-sticker-tile={sticker._id}>
                    <img
                      src={stickerUrl(instance.mediaUrl, sticker._id)}
                      alt={sticker.description ?? sticker.name}
                      loading="lazy"
                      width={96}
                      height={96}
                    />
                    <TileName title={sticker.name}>
                      <Show when={sticker.emoji}>
                        <TextWithEmoji content={sticker.emoji!} />{" "}
                      </Show>
                      {sticker.name}
                    </TileName>
                    <Show
                      when={confirming() === sticker._id}
                      fallback={
                        <IconButton
                          size="xs"
                          variant="toolbar"
                          aria-label={t`Remove ${sticker.name}`}
                          data-remove-sticker={sticker._id}
                          onPress={() => setConfirming(sticker._id)}
                        >
                          <Icon name="trash" size={18} />
                        </IconButton>
                      }
                    >
                      <Confirm>
                        <Button
                          size="sm"
                          variant="_error"
                          data-confirm-remove={sticker._id}
                          onPress={() => remove(sticker._id)}
                        >
                          <Trans>Remove</Trans>
                        </Button>
                        <Button
                          size="sm"
                          variant="text"
                          onPress={() => setConfirming(undefined)}
                        >
                          <Trans>Cancel</Trans>
                        </Button>
                      </Confirm>
                    </Show>
                  </Tile>
                )}
              </For>
            </Grid>
          </Show>
        </Show>
      </SettingsSection>
    </Column>
  );
}

/**
 * [tile] [Name ..............] [Emoji]
 * [tile] [Description ...............]
 * [hint ...................] [Add sticker]
 * The tile is the picker. Phones: one column.
 */
const Upload = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "136px minmax(0, 1fr) 160px",
    gridTemplateAreas: '"tile name emoji" "tile desc desc" "hint hint add"',
    alignItems: "end",
    columnGap: "16px",
    rowGap: "12px",
    padding: "16px 20px",
    "& > button[type=submit]": { gridArea: "add", alignSelf: "center" },
    _phone: {
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateAreas: '"tile" "name" "emoji" "desc" "add" "hint"',
      padding: "16px",
      "& > button[type=submit]": { width: "100%", minHeight: "44px" },
    },
  },
});

const PickedTile = styled("button", {
  base: {
    all: "unset",
    boxSizing: "border-box",
    gridArea: "tile",
    alignSelf: "stretch",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    minHeight: "120px",
    padding: "8px",
    borderRadius: "10px",
    border: "1px dashed var(--z-border-strong, var(--z-border-subtle))",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-muted)",
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 600,
    textAlign: "center",
    cursor: "pointer",
    overflow: "hidden",
    transition: "border-color 0.12s, color 0.12s",
    _hover: { borderColor: "var(--z-accent)", color: "var(--z-fg-primary)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _disabled: { cursor: "not-allowed", opacity: 0.5 },
    "&[data-picked='true']": { padding: 0, borderStyle: "solid" },
    "& img": { width: "100%", height: "100%", objectFit: "contain" },
    _phone: { minHeight: "140px" },
  },
});

const NameField = styled("div", { base: { minWidth: 0, gridArea: "name" } });
const EmojiField = styled("div", { base: { minWidth: 0, gridArea: "emoji" } });
const DescriptionField = styled("div", {
  base: { minWidth: 0, gridArea: "desc" },
});

const Hint = styled("p", {
  base: {
    gridArea: "hint",
    alignSelf: "center",
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
    "&[data-error='true']": { color: "var(--z-danger)" },
  },
});

const Empty = styled("p", {
  base: {
    margin: 0,
    padding: "16px 20px",
    fontSize: "14px",
    color: "var(--z-fg-muted)",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))",
    gap: "12px",
    padding: "16px 20px",
    _phone: { padding: "16px", gridTemplateColumns: "repeat(2, 1fr)" },
  },
});

const Tile = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "12px 8px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    "& img": { width: "96px", height: "96px", objectFit: "contain" },
    // phones: 44 px targets
    _phone: { "& button": { minWidth: "44px", minHeight: "44px" } },
  },
});

const TileName = styled("span", {
  base: {
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
  },
});

const Confirm = styled("div", {
  base: {
    display: "flex",
    gap: "6px",
    flexWrap: "wrap",
    justifyContent: "center",
  },
});

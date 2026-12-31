import { Show, createSignal } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { useClient } from "@revolt/client";
import { saveData } from "@revolt/common/lib/saveData";
import { useInstance } from "@revolt/instance";
import { Icon } from "@revolt/ui/icons/Icon";
import type { MessageSticker } from "@zrzur/sdk/solid";
import { saveStickerFromMessage, stickerUrl } from "@zrzur/sdk/solid/stickers";
import { styled } from "styled-system/jsx";

import { ownStickers } from "./stickerStore";

/**
 * A sticker in a message, at most 160 px. A moving sticker shows as a still
 * while motion is turned down or data is being saved (a click plays it); a
 * sticker the server removed shows its name instead.
 */
export function MessageStickerView(props: {
  sticker: MessageSticker;
  /** The message, for keeping its sticker among your own */
  messageId?: string;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  // keep it among your own (owner, 2026-12-12): "idle", then "saved"
  // (or "failed" with the reason) for a moment
  const [saving, setSaving] = createSignal<
    "idle" | "busy" | "saved" | "failed"
  >("idle");
  const [why, setWhy] = createSignal<string>();
  async function save() {
    if (!props.messageId || saving() === "busy") return;
    setSaving("busy");
    try {
      const kept = await saveStickerFromMessage(client(), props.messageId);
      const own = ownStickers(client());
      own.stickers.set(kept._id, kept);
      setSaving("saved");
    } catch (error) {
      const type = (error as { type?: string })?.type;
      setWhy(
        type === "TooManyStickers"
          ? t`All your sticker places are used.`
          : t`Couldn't save this sticker.`,
      );
      setSaving("failed");
    }
    setTimeout(() => setSaving("idle"), 2500);
  }
  const [failed, setFailed] = createSignal(false);
  const [play, setPlay] = createSignal(false);
  const reduceMotion = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")
    .matches;
  const still = () =>
    !!props.sticker.animated && (reduceMotion || saveData()) && !play();
  const src = () =>
    stickerUrl(
      instance.mediaUrl,
      props.sticker._id,
      still() ? "still" : "full",
    );

  return (
    <Show
      when={!failed()}
      fallback={
        <Removed data-sticker-removed>
          {t`Sticker: ${props.sticker.name}`}
        </Removed>
      }
    >
      <Frame>
        <Picture
          src={src()}
          alt={t`Sticker: ${props.sticker.name}`}
          title={props.sticker.name}
          width={160}
          height={160}
          loading="lazy"
          decoding="async"
          draggable={false}
          data-message-sticker={props.sticker._id}
          data-still={still() || undefined}
          onError={() => setFailed(true)}
          onClick={() => still() && setPlay(true)}
        />
        <Show when={props.messageId}>
          <SaveButton
            type="button"
            data-sticker-save
            data-state={saving()}
            aria-label={t`Save sticker`}
            title={
              saving() === "saved"
                ? t`Saved to your stickers`
                : saving() === "failed"
                  ? why()
                  : t`Save sticker`
            }
            onClick={() => void save()}
          >
            <Icon
              name={saving() === "saved" ? "check" : "bookmark-simple"}
              size={16}
            />
            <span>{saving() === "saved" ? t`Saved` : t`Save`}</span>
          </SaveButton>
        </Show>
      </Frame>
    </Show>
  );
}

/** The sticker, with its save button showing on hover or focus */
const Frame = styled("span", {
  base: {
    position: "relative",
    display: "block",
    width: "fit-content",
    "&:hover > button, & > button:focus-visible, & > button[data-state='saved'], & > button[data-state='failed']":
      { opacity: 1 },
  },
});

const SaveButton = styled("button", {
  base: {
    position: "absolute",
    // inside the sticker's lower corner: it fits a narrow chat too
    bottom: "6px",
    insetInlineEnd: "6px",
    backdropFilter: "blur(6px)",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "30px",
    paddingInline: "10px 12px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "10px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.3)",
    cursor: "pointer",
    opacity: 0,
    transition: "opacity 120ms ease, background-color 120ms ease",
    "--z-icon-color": "currentColor",
    _hover: {
      background: "var(--z-accent, #e0195f)",
      borderColor: "var(--z-accent, #e0195f)",
      color: "#fff",
    },
    "&[data-state='saved']": {
      color: "var(--z-status-success, #3ba55c)",
      background: "var(--z-bg-raised)",
      borderColor: "var(--z-border-subtle)",
    },
    "&[data-state='failed']": { color: "var(--z-danger, #e5484d)" },
    "@media (hover: none)": { opacity: 1 },
    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
  },
});

const Picture = styled("img", {
  base: {
    display: "block",
    width: "160px",
    height: "160px",
    objectFit: "contain",
    marginBlock: "4px",
    "&[data-still]": { cursor: "pointer" },
  },
});

const Removed = styled("span", {
  base: {
    display: "block",
    width: "fit-content",
    maxWidth: "100%",
    marginBlock: "4px",
    padding: "6px 10px",
    borderRadius: "8px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    fontStyle: "italic",
  },
});

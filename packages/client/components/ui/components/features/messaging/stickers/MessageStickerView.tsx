import { Show, createSignal } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { saveData } from "@revolt/common/lib/saveData";
import { useInstance } from "@revolt/instance";
import type { MessageSticker } from "@zrzur/sdk/solid";
import { stickerUrl } from "@zrzur/sdk/solid/stickers";
import { styled } from "styled-system/jsx";

/**
 * A sticker in a message, at most 160 px. A moving sticker shows as a still
 * while motion is turned down or data is being saved (a click plays it); a
 * sticker the server removed shows its name instead.
 */
export function MessageStickerView(props: { sticker: MessageSticker }) {
  const { t } = useLingui();
  const instance = useInstance();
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
    </Show>
  );
}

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

import { Show, createSignal } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useDevice } from "@revolt/common";
import { useVoice } from "@revolt/rtc";
import { Icon } from "@revolt/ui/icons/Icon";

/** Closed for this visit: it is not shown again until the page reloads */
const [closed, setClosed] = createSignal(false);

/**
 * Sharing the screen from an iPhone or iPad browser: it stops as soon as
 * the person leaves the browser. iOS pauses every web page in the
 * background, in any browser (all of them run on Safari's engine there),
 * and the capture and the call's connection go with it. No page can keep
 * it going; it looked like a bug of Zrzur (owner, 2026-11-29: "it stops
 * when I leave Chrome on my iPhone").
 */
export function IosShareNote() {
  const { t } = useLingui();
  const voice = useVoice();
  const { isIOSTouch } = useDevice();

  return (
    <Show when={isIOSTouch && voice.screenshare() && !closed()}>
      <Note role="status" data-ios-share-note>
        <Icon name="info" size={18} />
        <span>
          {t`On iPhone and iPad, sharing stops as soon as you leave the browser: Apple pauses web pages in the background. Keep Zrzur open while you share.`}
        </span>
        <button
          type="button"
          aria-label={t`Close`}
          data-ios-share-note-close
          onClick={() => setClosed(true)}
        >
          <Icon name="x" size={16} />
        </button>
      </Note>
    </Show>
  );
}

const Note = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    margin: "0 16px 8px",
    padding: "10px 8px 10px 12px",
    borderRadius: "var(--z-radius, 10px)",
    background:
      "color-mix(in srgb, var(--z-status-warning) 12%, var(--z-bg-raised))",
    border:
      "1px solid color-mix(in srgb, var(--z-status-warning) 30%, transparent)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    lineHeight: "18px",
    "--z-icon-color": "var(--z-status-warning)",
    "& > span": { flex: 1, minWidth: 0 },
    "& button": {
      all: "unset",
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      marginTop: "-5px",
      borderRadius: "999px",
      cursor: "pointer",
      "--z-icon-color": "var(--z-fg-secondary)",
    },
    "& button:focus-visible": { outline: "2px solid var(--z-focus)" },
  },
});

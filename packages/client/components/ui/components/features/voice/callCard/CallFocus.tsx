import { useLingui } from "@lingui/solid/macro";
import { createResizeObserver } from "@solid-primitives/resize-observer";
import { Show } from "solid-js";
import { TrackLoop } from "solid-livekit-components";
import { styled } from "styled-system/jsx";

import { useVoice } from "@revolt/rtc";
import { Icon } from "@revolt/ui/icons/Icon";

import { ParticipantTile } from "./ParticipantTile";

/**
 * The focus of a call, the same in every call view (a server voice room, a
 * stage, a direct message or group call): a click on a tile shows it large,
 * the others move to a strip under it, and one button among the call's
 * own buttons hides or shows them.
 * The focus itself is kept by the call (rtc/state.tsx: focusId).
 */

/**
 * The size of the call area, for the focused tile to keep its picture's
 * shape inside it (ParticipantTile: --vc-w, --vc-h). Call inside onMount.
 */
export function watchCallSize(
  element: HTMLElement | undefined,
  onSize?: (size: { width: number; height: number }) => void,
) {
  if (!element) return;
  createResizeObserver(element, ({ width, height }, el) => {
    if (el === element) {
      element.style.setProperty("--vc-w", `${width}px`);
      element.style.setProperty("--vc-h", `${height}px`);
      onSize?.({ width, height });
    }
  });
}

/** The focused tile, large */
export function FocusedParticipant() {
  const voice = useVoice();

  return (
    <Show when={voice.focusTrack()}>
      <TrackLoop tracks={() => [voice.focusTrack()!]}>
        {() => (
          <FocusBox data-call-focus>
            <ParticipantTile focus />
          </FocusBox>
        )}
      </TrackLoop>
    </Show>
  );
}

/**
 * Hides the people under a large tile and brings them back: right above
 * them, with how many they are, as in the desktop app. Not over the
 * picture: a round button there covered the shared screen (2026-12-06).
 */
export function OthersToggle(props: { count: number }) {
  const voice = useVoice();
  const { t } = useLingui();

  return (
    <Show when={voice.focusId() && props.count}>
      <Others
        type="button"
        aria-pressed={voice.showBar()}
        data-call-others-toggle
        onClick={() => voice.toggleShowBar()}
      >
        <Icon name="users" size={16} />
        {voice.showBar() ? t`Hide others` : t`Show others`}
        <span>{props.count}</span>
        <Icon name={voice.showBar() ? "caret-down" : "caret-up"} size={14} />
      </Others>
    </Show>
  );
}

const Others = styled("button", {
  base: {
    alignSelf: "center",
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "28px",
    padding: "0 10px",
    border: "none",
    borderRadius: "8px",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    fontFamily: "inherit",
    fontSize: "12px",
    fontWeight: 600,
    cursor: "pointer",
    "& span:not(.z-icon)": { color: "var(--z-fg-muted)" },
    _hover: {
      background: "var(--z-nav-hover)",
      color: "var(--z-fg-primary)",
    },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    // a phone's strip is swiped, it has no such button
    _phone: { display: "none" },
  },
});

const FocusBox = styled("div", {
  base: {
    height: 0,
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    margin: "0 auto",
    // a wide picture never runs out of the call (a direct message call)
    maxWidth: "100%",
    minWidth: 0,
  },
});

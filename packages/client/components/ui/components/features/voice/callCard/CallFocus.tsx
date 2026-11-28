import { useLingui } from "@lingui/solid/macro";
import { createResizeObserver } from "@solid-primitives/resize-observer";
import { Show } from "solid-js";
import { TrackLoop } from "solid-livekit-components";
import { styled } from "styled-system/jsx";

import { useVoice } from "@revolt/rtc";
import { IconButton } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ParticipantTile } from "./ParticipantTile";

/**
 * The focus of a call, the same in every call view (a server voice room, a
 * stage, a direct message or group call): a click on a tile shows it large,
 * the others move to a strip under it, and one button hides or shows them.
 * The focus itself is kept by the call (rtc/state.tsx: focusId).
 */

/**
 * The size of the call area, for the focused tile to keep its picture's
 * shape inside it (ParticipantTile: --vc-w, --vc-h). Call inside onMount.
 */
export function watchCallSize(element: HTMLElement | undefined) {
  if (!element) return;
  createResizeObserver(element, ({ width, height }, el) => {
    if (el === element) {
      element.style.setProperty("--vc-w", `${width}px`);
      element.style.setProperty("--vc-h", `${height}px`);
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

/** Hide or show the strip of the others under the focused tile */
export function OthersToggle() {
  const voice = useVoice();
  const { t } = useLingui();

  return (
    <Show when={voice.focusId()}>
      <ShowBarButtonHolder>
        <div style={{ "margin-bottom": "10px" }}>
          <IconButton
            size="xs"
            variant={"tonal"}
            aria-label={voice.showBar() ? t`Hide others` : t`Show others`}
            onPress={() => voice.toggleShowBar()}
            use:floating={{
              tooltip: {
                placement: "top",
                content: voice.showBar() ? t`Hide others` : t`Show others`,
              },
            }}
          >
            <Show
              when={voice.showBar()}
              fallback={<Symbol>keyboard_arrow_up</Symbol>}
            >
              <Symbol>keyboard_arrow_down</Symbol>
            </Show>
          </IconButton>
        </div>
      </ShowBarButtonHolder>
    </Show>
  );
}

const ShowBarButtonHolder = styled("div", {
  base: {
    height: 0,
    alignSelf: "center",
    overflow: "visible",
    display: "flex",
    flexDirection: "column-reverse",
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

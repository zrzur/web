import { createEffect, createSignal, on, onCleanup, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";
import { css } from "styled-system/css";

import {
  Settings,
  SettingsConfigurations,
} from "@revolt/app/interface/settings";
import { useState } from "@revolt/state";
import { DialogProps } from "@revolt/ui";
import { SlideDrawer } from "@revolt/ui/components/navigation/SlideDrawer";
import { useStillMotion } from "@revolt/ui/motion";

import { backCloses } from "@revolt/common/lib/backCloses";
import { Modals } from "../types";

/**
 * Modal to display server information
 */
export function SettingsModal(
  props: DialogProps & Modals & { type: "settings" },
) {
  const { setDiagDrawer } = useState();
  // the in-app Animations setting and Reduce motion (it zoomed anyway)
  const still = useStillMotion();
  // phones: Back closes the settings; it used to leave the page under them
  backCloses(
    () => !!props.show,
    () => props.onClose(),
  );
  // eslint-disable-next-line solid/reactivity
  const config = SettingsConfigurations[props.config];

  //Drawer slider for mobile
  let rootRef, sDrawer: SlideDrawer | undefined;
  const [contRef, setContRef] = createSignal<HTMLDivElement>();
  createEffect(
    on(contRef, (cont) => {
      if (!cont || sDrawer) return;
      sDrawer = new SlideDrawer(
        cont,
        rootRef!,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        Boolean(props.initialPage || (props.context as any)?.page),
      );
      setDiagDrawer(sDrawer);
    }),
  );
  onCleanup(() => {
    sDrawer?.delete();
    setDiagDrawer((sDrawer = undefined));
  });

  return (
    <Portal mount={document.getElementById("floating")!}>
      <div class={settingsLayer}>
        <Presence>
          <Show when={props?.show}>
            <Motion.div
              ref={rootRef}
              class={settingsOverlay}
              initial={still() ? { opacity: 0 } : { opacity: 0, scale: 1.1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={still() ? { opacity: 0 } : { opacity: 0, scale: 1.1 }}
              transition={{
                duration: still() ? 0 : 0.3,
                easing: [0.17, 0.67, 0.58, 0.98],
              }}
            >
              <Settings
                initialPage={props.initialPage}
                onClose={props.onClose}
                modalId={props.modalId}
                render={config.render}
                title={config.title}
                resolve={config.resolve}
                list={config.list}
                context={props.context}
                contentRef={setContRef}
              />
            </Motion.div>
          </Show>
        </Presence>
      </div>
    </Portal>
  );
}

// below the title bar, which stays in reach: on the desktop app its
// minimise, maximise and close buttons were hidden under the settings
const settingsLayer = css({
  zIndex: 100,
  position: "fixed",
  insetInlineStart: 0,
  width: "100%",
  top: "var(--z-settings-top)",
  // what is seen, not the screen with the browser's bar hidden: with 100vh
  // the end of the settings lay under the bottom edge on phones and could
  // not be reached (owner, 2026-11-18)
  height: "calc(100dvh - var(--z-settings-top))",
  // the opening zoom stays inside, clear of the title bar
  overflow: "hidden",
  pointerEvents: "none",
  "--z-settings-top":
    "calc(var(--z-titlebar-height, 32px) + var(--z-safe-top))",

  _phone: {
    "--z-settings-top": "0px",
  },
});

const settingsOverlay =
  "settings_overlay " +
  css({
    display: "flex",
    height: "100%",
    pointerEvents: "all",
    color: "var(--z-fg-primary)",
    // same frame as the main app: sidebar sits on the frame colour, the page
    // is a panel with a rounded top-start corner below a small top gap
    background: "var(--z-bg-frame)",
    paddingTop: "var(--z-settings-frame-gap)",
    // settings cover the whole screen, outside #root: keep clear of the
    // status bar / notch and, in landscape, of the side cut-outs
    // (physical sides on purpose: the cut-outs do not mirror in Arabic)
    paddingLeft: "var(--z-safe-left)",
    paddingRight: "var(--z-safe-right)",
    // the title bar is above the layer (settingsLayer)
    "--z-settings-frame-gap": "0px",

    _phone: {
      "--z-settings-frame-gap": "var(--z-safe-top)",
    },
  });

import {
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import Panzoom, { PanzoomObject } from "@panzoom/panzoom";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Column, Dialog, DialogProps, IconButton, Text } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { useStillMotion } from "@revolt/ui/motion";

import { MessageContextMenu } from "@revolt/app";
import { Modals } from "../types";

export function ImageViewerModal(
  props: DialogProps & Modals & { type: "image_viewer" },
) {
  const [ref, setRef] = createSignal<HTMLElement>();
  const still = useStillMotion();

  let panzoom: PanzoomObject;
  const isMac = /Mac/.test(navigator.platform);

  function onPointerDown(e: PointerEvent) {
    // a right click, or a Ctrl+click on a Mac, opens the menu: no dragging
    if (e.button === 2 || (e.ctrlKey && isMac)) return;
    panzoom.handleDown(e);
  }

  function onMouseWheel(event: WheelEvent) {
    panzoom.zoom(panzoom.getScale() - event.deltaY / 1000);
  }

  createEffect(
    on(
      () => ref(),
      (ref) => {
        if (ref) {
          const zoom = Panzoom(ref, {
            minScale: 0.1,
            maxScale: 5,
            noBind: true,
          });

          panzoom = zoom;

          ref.addEventListener("pointerdown", onPointerDown);
          document.addEventListener("pointermove", panzoom.handleMove);
          document.addEventListener("pointerup", panzoom.handleUp);
          document.addEventListener("pointerleave", panzoom.handleUp);
          document.addEventListener("pointercancel", panzoom.handleUp);
          document.addEventListener("wheel", onMouseWheel);

          onCleanup(() => {
            ref.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("pointercancel", panzoom.handleUp);
            document.removeEventListener("pointermove", panzoom.handleMove);
            document.removeEventListener("pointerup", panzoom.handleUp);
            document.removeEventListener("pointerleave", panzoom.handleUp);
            document.removeEventListener("wheel", onMouseWheel);
          });
        }
      },
    ),
  );

  return (
    <Portal mount={document.getElementById("floating")!}>
      <Dialog.Scrim
        dark
        padding={false}
        overflow={false}
        show={props.show}
        onClick={props.onClose}
      >
        <Presence>
          <Show when={props?.show}>
            <Motion.div
              class={css({
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",

                minHeight: 0,
                width: "100%",
                height: "100%",

                // full screen, outside #root: the zoom bar stays clear of
                // the status bar / notch and the home bar
                paddingTop: "var(--z-safe-top)",
                paddingBottom: "var(--z-safe-bottom)",
                paddingLeft: "calc(20px + var(--z-safe-left))",
                paddingRight: "calc(20px + var(--z-safe-right))",
              })}
              initial={still() ? false : { opacity: 0, scale: 1.1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={still() ? { opacity: 0 } : { opacity: 0, scale: 1.1 }}
              transition={{
                duration: still() ? 0 : 0.3,
                easing: [0.17, 0.67, 0.58, 0.98],
              }}
            >
              <Relative>
                <Bar>
                  <Switch fallback={<div />}>
                    <Match when={props.file}>
                      <Card onClick={(e) => e.stopPropagation()}>
                        <Column>
                          <Text class="title">{props.file!.filename}</Text>
                          <Text class="label">
                            {props.file!.humanReadableSize}
                          </Text>
                        </Column>
                      </Card>
                    </Match>
                  </Switch>
                  <Card onClick={(e) => e.stopPropagation()}>
                    <IconButton onPress={() => panzoom?.zoomOut()}>
                      <Symbol>zoom_out</Symbol>
                    </IconButton>
                    <IconButton onPress={() => panzoom?.zoomIn()}>
                      <Symbol>zoom_in</Symbol>
                    </IconButton>
                    <Show when={props.file}>
                      <a
                        target="_blank"
                        href={props.file?.originalUrl}
                        download={props.file?.filename}
                      >
                        <IconButton>
                          <Symbol>download</Symbol>
                        </IconButton>
                      </a>
                    </Show>
                    <Show when={props.embed || props.gif}>
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={props.embed?.url || props.gif?.url}
                      >
                        <IconButton>
                          <Symbol>open_in_new</Symbol>
                        </IconButton>
                      </a>
                    </Show>
                    <IconButton onPress={props.onClose}>
                      <Symbol>close</Symbol>
                    </IconButton>
                  </Card>
                </Bar>
              </Relative>
              <Switch>
                <Match when={props.file}>
                  <img
                    class={Image()}
                    use:floating={{
                      contextMenu: () => (
                        <MessageContextMenu file={props.file} />
                      ),
                    }}
                    ref={setRef}
                    style={{
                      "aspect-ratio": `${(props.file!.metadata as { width: number }).width}/${(props.file!.metadata as { height: number }).height}`,
                    }}
                    src={props.file!.originalUrl}
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  />
                </Match>
                <Match when={props.embed}>
                  <img
                    class={Image()}
                    ref={setRef}
                    use:floating={{
                      contextMenu: () => (
                        <MessageContextMenu file={props.embed} />
                      ),
                    }}
                    style={{
                      "aspect-ratio": `${props.embed!.width}/${props.embed!.height}`,
                    }}
                    src={props.embed!.proxiedURL}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Match>
                <Match when={props.gif}>
                  <video
                    class={Video()}
                    ref={setRef}
                    use:floating={{
                      contextMenu: () => (
                        <MessageContextMenu file={props.gif} />
                      ),
                    }}
                    playsinline
                    loop
                    muted
                    autoplay
                    style={{
                      "aspect-ratio": `${props.gif!.width}/${props.gif!.height}`,
                    }}
                    src={props.gif!.proxiedURL}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Match>
              </Switch>
              <div />
            </Motion.div>
          </Show>
        </Presence>
      </Dialog.Scrim>
    </Portal>
  );
}

const Image = cva({
  base: {
    minHeight: 0,
    alignSelf: "center",
    display: "block",
    flexShrink: 0,
    width: "auto",
    height: "auto",
    maxWidth: "100%",
    maxHeight: "calc(100dvh - 144px)",
    objectFit: "contain",
    objectPosition: "center",

    background: "rgba(0, 0, 0, 0.6)",
    // the corners of every other box in the app, and a soft lift off the
    // dimmed page (owner, 2026-12-06: the pictures too)
    borderRadius: "var(--z-radius, 10px)",
    boxShadow: "0 24px 64px rgb(0 0 0 / 0.5)",
  },
});

const Video = cva({
  base: {
    minHeight: 0,
    alignSelf: "center",
    display: "block",
    flexShrink: 0,
    width: "auto",
    height: "auto",
    maxWidth: "100%",
    maxHeight: "calc(100dvh - 144px)",
    objectFit: "contain",
    objectPosition: "center",

    background: "rgba(0, 0, 0, 0.6)",
    // the corners of every other box in the app, and a soft lift off the
    // dimmed page (owner, 2026-12-06: the pictures too)
    borderRadius: "var(--z-radius, 10px)",
    boxShadow: "0 24px 64px rgb(0 0 0 / 0.5)",
  },
});

const Relative = styled("div", {
  base: {
    position: "relative",
  },
});

const Bar = styled("div", {
  base: {
    width: "100%",
    position: "absolute",

    height: "120px",
    flexShrink: 0,

    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
});

const Card = styled("div", {
  base: {
    zIndex: 999,
    display: "flex",
    gap: "var(--gap-md)",
    padding: "var(--gap-md)",
    borderRadius: "var(--borderRadius-lg)",
    background: "var(--md-sys-color-surface)",
    color: "var(--md-sys-color-on-surface)",
  },
});

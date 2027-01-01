/** A picture of your own, from the copy kept in this browser */
import { Show, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { css } from "styled-system/css";

import { useState } from "@revolt/state";
import { updatePart } from "@revolt/state/stores/screenLayoutLogic";
import {
  PICTURE_TYPES,
  keepPicture,
  readPicture,
} from "@revolt/state/stores/screenPictures";

import { Empty } from "../looks";

import type { WidgetProps } from "./shared";

// the picture part whose last choice could not be read
const [failed, setFailed] = createSignal<string>();

/** Choose the picture of a part from this device */
export function usePicturePicker() {
  const state = useState();
  return (part: string) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = PICTURE_TYPES;
    input.onchange = async () => {
      const chosen = input.files?.[0];
      if (!chosen) return;
      const file = await keepPicture(part, chosen);
      setFailed(file ? undefined : part);
      if (file)
        state.screenLayout.setParts(
          updatePart(state.screenLayout.parts, part, { file }),
        );
    };
    input.click();
  };
}

export function Picture(props: WidgetProps) {
  const choose = usePicturePicker();
  const [url, setUrl] = createSignal<string>();
  // the copy is gone (the browser's storage was cleared)
  const [lost, setLost] = createSignal(false);
  createEffect(
    on(
      () => props.part.file,
      (file) => {
        setLost(false);
        setUrl(undefined);
        if (!file) return;
        let made: string | undefined;
        let over = false;
        void readPicture(file).then((blob) => {
          if (over) return;
          if (!blob) return setLost(true);
          made = URL.createObjectURL(blob);
          setUrl(made);
        });
        onCleanup(() => {
          over = true;
          if (made) URL.revokeObjectURL(made);
        });
      },
    ),
  );
  return (
    <Show
      when={props.part.file && !lost()}
      fallback={
        <Empty
          action={<Trans>Choose a picture</Trans>}
          onAction={() => choose(props.part.id)}
        >
          <Show
            when={lost() || failed() === props.part.id}
            fallback={<Trans>A picture of your own.</Trans>}
          >
            <Trans>This picture could not be opened.</Trans>
          </Show>
        </Empty>
      }
    >
      <div class={frame}>
        <Show when={url()}>
          <img
            src={url()}
            alt=""
            draggable={false}
            onError={() => setLost(true)}
          />
        </Show>
      </div>
    </Show>
  );
}

const frame = css({
  minWidth: 0,
  minHeight: 0,
  "& img": {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
});

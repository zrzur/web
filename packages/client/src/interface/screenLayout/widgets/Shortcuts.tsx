/** The places you go to most, one click away */
import { For, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { css } from "styled-system/css";

import { arranging } from "@revolt/app/interface/screenArranging";

import { PlacePicture, usePlaceFace } from "../PlaceFace";
import { Cut, Empty, News } from "../looks";
import { useGoTo } from "../useGoTo";

import type { WidgetProps } from "./shared";

export function Shortcuts(props: WidgetProps & { onChoose: () => void }) {
  const faceOf = usePlaceFace();
  const goTo = useGoTo();
  // low boxes: a line of pictures with the name beside; else the name under
  const low = () => props.height < 92;
  return (
    <Show
      when={props.part.items?.length}
      fallback={
        <Empty
          action={<Trans>Choose shortcuts</Trans>}
          onAction={() => props.onChoose()}
        >
          <Trans>The places you go to most, one click away.</Trans>
        </Empty>
      }
    >
      <div
        class={grid}
        data-low={low() ? "" : undefined}
        // arranging: the end belongs to the part's own two buttons
        data-room={arranging() && props.height < 120 ? "" : undefined}
        use:scrollable={{ direction: "y", showOnHover: true }}
      >
        <For each={props.part.items}>
          {(path) => {
            const face = () => faceOf(path);
            const name = () => face().label.name;
            const full = () =>
              face().label.serverName
                ? `${name()} · ${face().label.serverName}`
                : name();
            return (
              <button
                type="button"
                class={tile}
                onClick={() => goTo(path)}
                use:floating={{
                  tooltip: { placement: "top", content: full() },
                }}
              >
                <span class={picture}>
                  <PlacePicture face={face()} size={low() ? 28 : 40} />
                  <Show when={!low()}>
                    <span class={badge}>
                      <News mentions={face().mentions} unread={face().unread} />
                    </span>
                  </Show>
                </span>
                <Cut>
                  <bdi>{name()}</bdi>
                </Cut>
                <Show when={low()}>
                  <News mentions={face().mentions} unread={face().unread} />
                </Show>
              </button>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

const grid = css({
  minWidth: 0,
  minHeight: 0,
  padding: "8px",
  display: "flex",
  flexWrap: "wrap",
  gap: "4px",
  alignItems: "center",
  alignContent: "safe center",
  justifyContent: "center",
  "&[data-room]": { paddingInlineEnd: "80px" },
});

const tile = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: "4px",
  width: "84px",
  height: "74px",
  padding: "6px 4px 0",
  borderRadius: "var(--z-radius-sm, 8px)",
  fontSize: "12px",
  lineHeight: "16px",
  color: "var(--z-fg-secondary)",
  "& > span:nth-child(2)": { maxWidth: "100%" },
  "[data-low] > &": {
    flexDirection: "row",
    gap: "8px",
    width: "auto",
    maxWidth: "190px",
    height: "44px",
    padding: "0 8px",
  },
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _active: { background: "var(--z-nav-selected)" },
  _focusVisible: {
    outline: "2px solid var(--z-focus, var(--z-accent))",
    outlineOffset: "-2px",
  },
});

const picture = css({ position: "relative", flexShrink: 0 });
const badge = css({
  position: "absolute",
  top: "-4px",
  insetInlineEnd: "-6px",
  display: "flex",
});

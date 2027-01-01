/** The bar over the parts while Zrzur is arranged by hand */
import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useArrangementName } from "@revolt/app/interface/screenArrangementName";
import {
  canUndo,
  forgetPast,
  stopArranging,
  undo,
} from "@revolt/app/interface/screenArranging";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useState } from "@revolt/state";
import { ARRANGEMENTS, fresh } from "@revolt/state/stores/screenLayoutLogic";
import { Button } from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { MenuHead, useLayoutSettings } from "./PartBar";
import type { Board } from "./board";
import { iconButton } from "./looks";

export function ArrangeBar(props: { board: Board; onAdd: () => void }) {
  const { t } = useLingui();
  const state = useState();
  const nameOf = useArrangementName();
  const settings = useLayoutSettings();
  const width = () => props.board.size().w;

  const more = () => (
    <ContextMenu>
      <MenuHead>
        <Trans>Ready arrangement</Trans>
      </MenuHead>
      <For each={ARRANGEMENTS}>
        {(id) => (
          <ContextMenuButton
            selected={state.screenLayout.arrangement === id}
            onClick={() => {
              state.screenLayout.pick(id);
              forgetPast();
            }}
          >
            {nameOf(id)}
          </ContextMenuButton>
        )}
      </For>
      <ContextMenuDivider />
      <ContextMenuButton
        icon={<Icon name="arrow-counter-clockwise" size={18} />}
        onClick={() =>
          props.board.commit(fresh(state.screenLayout.arrangement))
        }
      >
        <Trans>Start this one again</Trans>
      </ContextMenuButton>
      <ContextMenuButton
        icon={<Icon name="sliders-horizontal" size={18} />}
        onClick={settings}
      >
        <Trans>Screen layout settings</Trans>
      </ContextMenuButton>
    </ContextMenu>
  );

  const button = (
    icon: IconName,
    label: string,
    press: () => void,
    off?: () => boolean,
  ) => (
    <Button
      variant="tonal"
      size="md"
      isDisabled={off?.()}
      aria-label={label}
      onPress={press}
    >
      <Icon name={icon} size={18} />
      <Show when={width() >= 620}>{label}</Show>
    </Button>
  );

  return (
    <Top data-arrange-bar>
      <Words>
        <strong>
          <Trans>Arrange Zrzur</Trans>
        </strong>
        <Show when={width() >= 860}>
          <span>
            <Trans>Drag a part to move it, drag the lines to resize.</Trans>
          </span>
        </Show>
      </Words>
      {button(
        "arrow-u-up-left",
        t`Undo`,
        () => undo(state),
        () => !canUndo(),
      )}
      {button("plus", t`Add`, () => props.onAdd())}
      <button
        type="button"
        class={cx(iconButton, moreButton)}
        use:floating={{
          tooltip: { placement: "bottom", content: t`More` },
          contextMenu: more,
          contextMenuHandler: "click",
          contextMenuPlacement: "bottom-start",
        }}
      >
        <Icon name="dots-three" size={20} />
      </button>
      <Button size="md" onPress={() => stopArranging(state)}>
        <Trans>Done</Trans>
      </Button>
    </Top>
  );
}

const Top = styled("div", {
  base: {
    flexShrink: 0,
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "70px",
    padding: "0 16px 6px",
  },
});

const Words = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    "& > *": {
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "& strong": {
      fontSize: "16px",
      lineHeight: "22px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
    },
    "& span": {
      fontSize: "12px",
      lineHeight: "16px",
      color: "var(--z-fg-muted)",
    },
  },
});

const moreButton = css({ width: "36px", height: "36px" });

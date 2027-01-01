/** A part's bar: a grip, what it shows, a menu to change it, fold, more */
import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useTabs } from "@revolt/app/interface/desktop/tabs/TabsContext";
import { useFeature } from "@revolt/app/interface/features";
import {
  startArranging,
  stopArranging,
} from "@revolt/app/interface/screenArranging";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { openInWindow } from "@revolt/common/lib/sideWindow";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import {
  BAR,
  fold,
  remove,
  rowsOf,
  split,
  step,
} from "@revolt/state/stores/screenGrid";
import {
  type Part,
  type PartKind,
  MAX_PARTS,
  MAX_ROWS,
  setKind,
} from "@revolt/state/stores/screenLayoutLogic";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import type { Board } from "./board";
import { Cut, iconButton } from "./looks";
import { usePartName } from "./partName";

/** The name over a group of a menu */
export const MenuHead = styled("div", {
  base: {
    padding: "8px 10px 4px",
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 700,
    color: "var(--z-fg-muted)",
  },
});

const glyph = (name: IconName) => <Icon name={name} size={18} />;

/** Opens the settings page of the screen layout */
export function useLayoutSettings() {
  const { openModal } = useModals();
  const state = useState();
  return () => {
    stopArranging(state);
    openModal({
      type: "settings",
      config: "user",
      context: { page: "screen-layout" },
    });
  };
}

export function PartBar(props: {
  part: Part;
  board: Board;
  /** its box now, in words, while a line beside it is dragged */
  measure?: string;
  narrow: boolean;
}) {
  const { t } = useLingui();
  const nameOf = usePartName();
  const name = () => nameOf(props.part);
  const tabs = useTabs();
  const state = useState();
  const settings = useLayoutSettings();
  const videoTab = useFeature("advanced:video_tab");
  const ownWindow = useFeature("advanced:own_window");
  const parts = () => props.board.parts();
  const show = (kind: PartKind, path?: string) => {
    props.board.setPicking(undefined);
    props.board.commit(setKind(parts(), props.part.id, kind, path));
  };
  const item = (kind: PartKind, icon: IconName, text: string) => (
    <ContextMenuButton
      icon={glyph(icon)}
      selected={props.part.kind === kind}
      onClick={() => show(kind)}
    >
      {text}
    </ContextMenuButton>
  );

  const shows = () => (
    <ContextMenu>
      <MenuHead>
        <Trans>Location</Trans>
      </MenuHead>
      {item("here", "compass", t`Where I am (main page)`)}
      <ContextMenuButton
        icon={glyph("at")}
        selected={
          props.part.kind === "place" && !props.part.path?.startsWith("/video")
        }
        onClick={() => props.board.setPicking(props.part.id)}
      >
        <Trans>A place of its own: channel or chat</Trans>
      </ContextMenuButton>
      <MenuHead>
        <Trans>Call</Trans>
      </MenuHead>
      {item("call", "users", t`People and buttons`)}
      {item("stage", "monitor", t`Screen share`)}
      {item("callchat", "chat-centered-text", t`Call chat`)}
      <MenuHead>
        <Trans>Server and mine</Trans>
      </MenuHead>
      {item("channels", "list", t`Channel list`)}
      {item("chips", "dots-three", t`Channels in one line`)}
      {item("members", "users-three", t`Members`)}
      {item("mentions", "at", t`Mentions`)}
      <Show when={videoTab()}>
        <MenuHead>
          <Trans>Watch</Trans>
        </MenuHead>
        <ContextMenuButton
          icon={glyph("play")}
          selected={!!props.part.path?.startsWith("/video")}
          onClick={() => show("place", "/video")}
        >
          <Trans>Video (YouTube and more)</Trans>
        </ContextMenuButton>
      </Show>
    </ContextMenu>
  );

  const more = () => {
    const rows = rowsOf(parts());
    const row = rows.findIndex((entry) =>
      entry.cells.some((part) => part.id === props.part.id),
    );
    const shared = (rows[row]?.cells.length ?? 1) > 1;
    const width = props.board.size().w;
    const place = () =>
      props.part.kind === "place" ? props.part.path : undefined;
    return (
      <ContextMenu>
        {/* a place of its own as a tab, while tabs are on */}
        <Show when={tabs?.enabled() && place()}>
          <ContextMenuButton
            icon={glyph("plus")}
            onClick={() => tabs?.openPath(place()!)}
          >
            <Trans>Open in a new tab</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={ownWindow() && place()}>
          <ContextMenuButton
            icon={glyph("app-window")}
            onClick={() => openInWindow(place()!)}
          >
            <Trans>Open in a new window</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={(tabs?.enabled() || ownWindow()) && place()}>
          <ContextMenuDivider />
        </Show>
        <ArrangeItem />
        <Show when={parts().length < MAX_PARTS && rows.length < MAX_ROWS}>
          <ContextMenuButton
            icon={glyph("arrows-out-line-vertical")}
            onClick={() => props.board.commit(split(parts(), props.part.id))}
          >
            <Trans>Split the part</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={row > 0 || shared}>
          <ContextMenuButton
            icon={glyph("caret-up")}
            onClick={() =>
              props.board.commit(step(parts(), props.part.id, "up", width))
            }
          >
            <Trans>Move up</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={row < rows.length - 1 || shared}>
          <ContextMenuButton
            icon={glyph("caret-down")}
            onClick={() =>
              props.board.commit(step(parts(), props.part.id, "down", width))
            }
          >
            <Trans>Move down</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.part.kind !== "here"}>
          <RemoveItem part={props.part} board={props.board} />
        </Show>
        {/* the saved setups: switch with one click (proposal 0040) */}
        <Show when={state.screenLayout.setups.length}>
          <ContextMenuDivider />
          <For each={state.screenLayout.setups}>
            {(setup) => (
              <ContextMenuButton
                icon={glyph("squares-four")}
                onClick={() => state.screenLayout.useSetup(setup.id)}
              >
                <bdi>{setup.name}</bdi>
              </ContextMenuButton>
            )}
          </For>
        </Show>
        <ContextMenuDivider />
        {/* one click back to the app as it always was (the parts stay saved) */}
        <ContextMenuButton
          icon={glyph("monitor")}
          onClick={() => {
            stopArranging(state);
            state.screenLayout.setMode("off");
          }}
        >
          <Trans>Use wide</Trans>
        </ContextMenuButton>
        <ContextMenuButton
          icon={glyph("sliders-horizontal")}
          onClick={settings}
        >
          <Trans>Screen layout settings</Trans>
        </ContextMenuButton>
      </ContextMenu>
    );
  };

  const foldLabel = () =>
    props.part.folded ? t`Unfold this part` : t`Fold this part`;
  const showsLabel = () => t`Change what this part shows: ${name().name}`;

  return (
    <Bar data-part-bar>
      <span
        class={grip}
        onPointerDown={(event) => props.board.press(props.part.id, event)}
        use:floating={{
          tooltip: {
            placement: "bottom",
            content: t`Drag the part to move it`,
          },
        }}
      >
        <Icon name="dots-six-vertical" size={14} />
      </span>
      <Icon name={name().icon} size={15} />
      <Cut class={barName}>
        <bdi>{name().name}</bdi>
        <Show when={name().sub}>
          <small>
            <bdi>{name().sub}</bdi>
          </small>
        </Show>
      </Cut>
      <span style={{ flex: 1 }} />
      <Show when={props.measure}>
        <span class={measure} dir="ltr">
          {props.measure}
        </span>
      </Show>
      <span class={tools}>
        <button
          type="button"
          class={showsButton}
          data-narrow={props.narrow ? "" : undefined}
          aria-label={showsLabel()}
          // under its button (a menu button, not a right-click): from the
          // keyboard it opened where the mouse last was, in a corner
          use:floating={{
            tooltip: { placement: "bottom", content: showsLabel() },
            contextMenu: shows,
            contextMenuHandler: "click",
            contextMenuPlacement: "bottom-start",
          }}
        >
          <Show when={!props.narrow}>
            <Trans>Shows</Trans>
          </Show>
          <Icon name="caret-down" size={12} />
        </button>
        <button
          type="button"
          class={iconButton}
          aria-expanded={!props.part.folded}
          onClick={() => props.board.commit(fold(parts(), props.part.id))}
          use:floating={{
            tooltip: { placement: "bottom", content: foldLabel() },
          }}
        >
          <Icon
            name={props.part.folded ? "caret-down" : "caret-up"}
            size={15}
          />
        </button>
        <button
          type="button"
          class={iconButton}
          use:floating={{
            tooltip: { placement: "bottom", content: t`More` },
            contextMenu: more,
            contextMenuHandler: "click",
            contextMenuPlacement: "bottom-start",
          }}
        >
          <Icon name="dots-three" size={16} />
        </button>
      </span>
    </Bar>
  );
}

function ArrangeItem() {
  const state = useState();
  return (
    <ContextMenuButton
      icon={glyph("squares-four")}
      onClick={() => startArranging(state)}
    >
      <Trans>Arrange Zrzur</Trans>
    </ContextMenuButton>
  );
}

function RemoveItem(props: { part: Part; board: Board }) {
  return (
    <ContextMenuButton
      destructive
      icon={glyph("trash")}
      onClick={() =>
        props.board.commit(remove(props.board.parts(), props.part.id))
      }
    >
      <Trans>Remove the part</Trans>
    </ContextMenuButton>
  );
}

/** The right-click menu of a part without a bar (a widget, the chips) */
export function WidgetMenu(props: { part: Part; board: Board }) {
  const change = () => props.board.changeContent(props.part);
  return (
    <ContextMenu>
      <Show when={props.part.kind === "picture"}>
        <ContextMenuButton icon={glyph("pencil-simple")} onClick={change}>
          <Trans>Choose a picture</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={props.part.kind === "shortcuts"}>
        <ContextMenuButton icon={glyph("pencil-simple")} onClick={change}>
          <Trans>Choose shortcuts</Trans>
        </ContextMenuButton>
      </Show>
      <ArrangeItem />
      <ContextMenuDivider />
      <RemoveItem part={props.part} board={props.board} />
    </ContextMenu>
  );
}

export const Bar = styled("div", {
  base: {
    height: `${BAR}px`,
    flexShrink: 0,
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    paddingInline: "4px",
    overflow: "hidden",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    background: "var(--z-bg-raised)",
    borderBottom: "1px solid var(--z-border-subtle)",
    "[data-folded='true'] > &": { borderBottomWidth: 0 },
  },
});

const grip = css({
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  width: "18px",
  height: "24px",
  cursor: "grab",
  touchAction: "none",
  opacity: 0.6,
  transition: "opacity var(--z-motion-fast, 120ms)",
  "[data-part-bar]:hover &": { opacity: 1 },
});

const barName = css({
  fontSize: "13px",
  fontWeight: 600,
  color: "var(--z-fg-primary)",
  "& small": {
    marginInlineStart: "7px",
    fontSize: "12px",
    fontWeight: 400,
    color: "var(--z-fg-muted)",
  },
});

const measure = css({
  flexShrink: 0,
  fontSize: "12px",
  fontVariantNumeric: "tabular-nums",
});

const tools = css({
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  gap: "2px",
  opacity: 0.6,
  transition: "opacity var(--z-motion-fast, 120ms)",
  "[data-part-bar]:hover &": { opacity: 1 },
  _focusWithin: { opacity: 1 },
});

const showsButton = cx(
  iconButton,
  css({
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    gap: "4px",
    width: "auto",
    height: "22px",
    paddingInline: "8px",
    marginInlineEnd: "2px",
    border: "1px solid var(--z-border-strong)",
    fontSize: "12px",
    "&[data-narrow]": { paddingInline: "4px" },
  }),
);

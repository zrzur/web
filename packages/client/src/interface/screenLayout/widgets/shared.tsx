import {
  type JSX,
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import type { Part } from "@revolt/state/stores/screenLayoutLogic";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { columnsIn, seenRows } from "./logic";

/** What every widget is given; its box in its own pixels */
export type WidgetProps = { part: Part; width: number; height: number };

export const WidgetBox = styled("div", {
  base: {
    minHeight: 0,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
});

const head = css({
  all: "unset",
  boxSizing: "border-box",
  position: "relative",
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  gap: "7px",
  height: "32px",
  paddingInline: "12px",
  fontSize: "12px",
  fontWeight: 700,
  color: "var(--z-fg-muted)",
  "& > span": {
    minWidth: 0,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  "& > b": { fontVariantNumeric: "tabular-nums", fontWeight: 600 },
});
const headOpens = css({
  cursor: "pointer",
  _hover: { color: "var(--z-fg-primary)" },
  _focusVisible: {
    outline: "2px solid var(--z-focus, var(--z-accent))",
    outlineOffset: "-2px",
    borderRadius: "var(--z-radius-sm, 6px)",
  },
});

/** The name over a widget, with how many there are */
export function Heading(props: {
  icon: IconName;
  count?: number;
  onOpen?: () => void;
  children: JSX.Element;
}) {
  const inner = () => (
    <>
      <Icon name={props.icon} size={14} />
      <span>{props.children}</span>
      <Show when={props.count}>
        <b>{props.count}</b>
      </Show>
    </>
  );
  return (
    <Show when={props.onOpen} fallback={<div class={head}>{inner()}</div>}>
      <button
        type="button"
        class={cx(head, headOpens)}
        onClick={() => props.onOpen!()}
      >
        {inner()}
      </button>
    </Show>
  );
}

/** Nothing to show, in one line */
export const Quiet = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "grid",
    placeItems: "center",
    padding: "0 16px 10px",
    overflow: "hidden",
    textAlign: "center",
    fontSize: "13px",
    color: "var(--z-fg-muted)",
  },
});

export const scroller = css({
  flex: 1,
  minHeight: 0,
  paddingInline: "6px",
  paddingBottom: "8px",
});

/**
 * A long list in columns: only the rows that are seen are drawn. Rows are
 * all `row` high, each column at least `least` wide.
 */
export function GridList<T>(props: {
  items: T[];
  width: number;
  least: number;
  row: number;
  children: (item: T) => JSX.Element;
}) {
  let box!: HTMLDivElement;
  const [view, setView] = createSignal({ top: 0, height: 600 });
  const look = () => setView({ top: box.scrollTop, height: box.clientHeight });
  onMount(() => {
    look();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(look);
    observer.observe(box);
    onCleanup(() => observer.disconnect());
  });
  const columns = () => columnsIn(props.width, props.least);
  const seen = createMemo(() =>
    seenRows(
      props.items.length,
      columns(),
      props.row,
      view().top,
      view().height,
    ),
  );
  return (
    <div
      ref={box}
      class={scroller}
      onScroll={look}
      use:scrollable={{ direction: "y", showOnHover: true }}
    >
      <div style={{ height: `${seen().whole}px` }}>
        <div
          style={{
            display: "grid",
            "grid-template-columns": `repeat(${columns()}, minmax(0, 1fr))`,
            "grid-auto-rows": `${props.row}px`,
            "column-gap": "4px",
            "align-items": "start",
            transform: `translateY(${seen().before}px)`,
          }}
        >
          <For each={props.items.slice(seen().first, seen().last)}>
            {props.children}
          </For>
        </div>
      </div>
    </div>
  );
}

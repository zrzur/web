/** Looks the parts of the tall arrangement share */
import { type JSX, Show } from "solid-js";

import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

const EmptyBox = styled("div", {
  base: {
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "12px 16px",
    overflow: "hidden",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    textAlign: "center",
  },
});

export const linkButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  color: "var(--z-accent-text, var(--z-accent))",
  fontWeight: 600,
  fontSize: "13px",
  _hover: { textDecoration: "underline" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

/** One line of text, and what to do about it */
export function Empty(props: {
  children: JSX.Element;
  action?: JSX.Element;
  onAction?: () => void;
}) {
  return (
    <EmptyBox data-part-empty>
      <span>{props.children}</span>
      <Show when={props.action}>
        <button
          type="button"
          class={linkButton}
          onClick={() => props.onAction?.()}
        >
          {props.action}
        </button>
      </Show>
    </EmptyBox>
  );
}

/** The quiet icon button of a bar */
export const iconButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
  flexShrink: 0,
  width: "24px",
  height: "24px",
  borderRadius: "var(--z-radius-sm, 6px)",
  color: "var(--z-fg-muted)",
  "--z-icon-color": "currentColor",
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _active: { background: "var(--z-nav-selected)" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

/** A row that opens something: a friend, a conversation, a room, an event */
export const rowClass = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  gap: "10px",
  width: "100%",
  minWidth: 0,
  paddingInline: "8px",
  borderRadius: "var(--z-radius-sm, 8px)",
  color: "var(--z-fg-secondary)",
  fontSize: "14px",
  _hover: { background: "var(--z-nav-hover, var(--z-hover))" },
  _active: { background: "var(--z-nav-selected)" },
  "&[aria-current], &[aria-pressed='true']": {
    background: "var(--z-nav-selected)",
    color: "var(--z-fg-primary)",
  },
  _focusVisible: {
    outline: "2px solid var(--z-focus, var(--z-accent))",
    outlineOffset: "-2px",
  },
  _disabled: { opacity: 0.4, cursor: "default", background: "transparent" },
});

/** One line, cut at its end */
export const Cut = styled("span", {
  base: {
    minWidth: 0,
    display: "block",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  variants: { grow: { true: { flex: 1 } } },
});

const Pill = styled("span", {
  base: {
    flexShrink: 0,
    boxSizing: "border-box",
    minWidth: "18px",
    height: "18px",
    paddingInline: "5px",
    borderRadius: "9px",
    background: "var(--z-mention-badge, var(--z-danger))",
    color: "var(--z-on-mention-badge, #fff)",
    fontSize: "11px",
    lineHeight: "18px",
    fontWeight: 700,
    textAlign: "center",
    fontVariantNumeric: "tabular-nums",
  },
});

const Dot = styled("span", {
  base: {
    flexShrink: 0,
    width: "7px",
    height: "7px",
    borderRadius: "50%",
    background: "var(--z-fg-primary)",
  },
});

/** Mentions as a number, else a dot for what is unread */
export function News(props: { mentions?: number; unread?: boolean }) {
  return (
    <Show
      when={props.mentions}
      fallback={
        <Show when={props.unread}>
          <Dot data-unread />
        </Show>
      }
    >
      <Pill data-mentions>{props.mentions! > 99 ? "99+" : props.mentions}</Pill>
    </Show>
  );
}

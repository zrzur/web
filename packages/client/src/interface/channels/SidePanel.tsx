import { JSX, Show } from "solid-js";

import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

/**
 * One panel for everything that opens beside a conversation on desktop: the
 * voice room's chat, a thread, pinned messages, the list of threads and
 * search results (owner, 2026-12-07: "everything that opens on the right is
 * the same", the members list stays as it is). A card of its own from the
 * top of the window, the dark gap of the split between it and the
 * conversation, and one header: icon, title, extra buttons, close.
 *
 * [(icon) Title              (extra) (x)]
 * [ body ...                            ]
 */
export function SidePanel(
  props: {
    icon: string;
    title: string;
    /** what the close button says to a screen reader */
    closeLabel: string;
    onClose: () => void;
    /** buttons before the close button */
    actions?: JSX.Element;
    children: JSX.Element;
  } & Omit<JSX.HTMLAttributes<HTMLElement>, "title" | "children">,
) {
  // the rest (data-*, aria-*) goes on the panel itself
  const rest = () => {
    const {
      icon: _i,
      title: _t,
      closeLabel: _c,
      onClose: _o,
      actions: _a,
      children: _ch,
      ...others
    } = props;
    return others;
  };

  return (
    <SidePanelBox aria-label={props.title} {...rest()}>
      <SidePanelTop>
        <Icon name={props.icon as never} size={20} />
        <SidePanelTitle dir="auto" title={props.title}>
          {props.title}
        </SidePanelTitle>
        <Show when={props.actions}>{props.actions}</Show>
        <SidePanelButton
          type="button"
          aria-label={props.closeLabel}
          title={props.closeLabel}
          onClick={() => props.onClose()}
        >
          <Icon name="x" size={18} />
        </SidePanelButton>
      </SidePanelTop>
      <SidePanelBody>{props.children}</SidePanelBody>
    </SidePanelBox>
  );
}

/** The card: rounded only where it meets the conversation, no outline */
export const SidePanelBox = styled("section", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    width: "var(--z-wide-sidebar, min(380px, 100%))",
    background: "var(--z-bg-shell)",
    borderStartStartRadius: "var(--z-radius-lg, 12px)",
    borderEndStartRadius: "var(--z-radius-lg, 12px)",
    overflow: "hidden",
  },
});

/** The header row, level with the conversation's header beside it */
export const SidePanelTop = styled("div", {
  base: {
    flex: "none",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "var(--z-header-height, 56px)",
    boxSizing: "border-box",
    paddingInline: "16px 8px",
    borderBottom: "1px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > svg": { flex: "none" },
  },
});

export const SidePanelTitle = styled("h2", {
  base: {
    flex: 1,
    minWidth: 0,
    margin: 0,
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textAlign: "start",
  },
});

export const SidePanelButton = styled("button", {
  base: {
    flex: "none",
    width: "36px",
    height: "36px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    color: "var(--z-fg-secondary)",
    background: "transparent",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** What the panel shows, scrolling on its own under the header */
const SidePanelBody = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    overflowX: "hidden",
  },
});

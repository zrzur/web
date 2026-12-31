import { JSX, Show, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Zrzur Shield: "Message requests" at the top of the conversations, closed
 * until opened. Conversations someone who isn't a friend started wait here
 * until they are accepted (or answered); nothing is shown when there are none.
 */
export function MessageRequestsGroup(props: {
  count: number;
  children: JSX.Element;
}) {
  const [open, setOpen] = createSignal(false);

  return (
    <Show when={props.count > 0}>
      <Group data-message-requests>
        <Toggle
          type="button"
          aria-expanded={open()}
          onClick={() => setOpen(!open())}
        >
          <Icon name="shield-check" size={16} />
          <Label>
            <Trans>Message requests</Trans>
          </Label>
          <Count>{props.count}</Count>
          <Icon name={open() ? "caret-up" : "caret-down"} size={16} />
        </Toggle>
        <Show when={open()}>
          <Explainer>
            <Trans>
              Zrzur Shield keeps first messages from people who aren't your
              friends here until you accept them.
            </Trans>
          </Explainer>
          <div role="list">{props.children}</div>
        </Show>
      </Group>
    </Show>
  );
}

const Group = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    marginBlockEnd: "8px",
    // the same inset as the conversations around it
    "& > button": { marginInline: "8px", width: "calc(100% - 16px)" },
  },
});

const Toggle = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    width: "100%",
    minHeight: "36px",
    padding: "6px 8px",
    boxSizing: "border-box",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-soft)",
    borderRadius: "8px",
    "&:hover": { background: "var(--z-hover)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
    // phones: a 44 px tap target
    _phone: { minHeight: "44px" },
  },
});

const Label = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    textAlign: "start",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Count = styled("span", {
  base: {
    minWidth: "20px",
    padding: "0 6px",
    borderRadius: "999px",
    fontSize: "12px",
    lineHeight: "20px",
    textAlign: "center",
    color: "var(--z-on-mention-badge, #FFFFFF)",
    background: "var(--z-mention-badge, var(--z-accent-fill))",
  },
});

const Explainer = styled("p", {
  base: {
    margin: "0 16px 4px",
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-secondary)",
  },
});

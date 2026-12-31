import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

// Its own file: every message list draws it, the poll itself loads when needed.
/** The mark beside the time of a message that is a poll */
export function PollLabel() {
  return (
    <Label>
      <Icon name="poll" size={12} />
      <Trans context="message label">Poll</Trans>
    </Label>
  );
}

const Label = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    flexShrink: 0,
    height: "16px",
    paddingInline: "5px",
    borderRadius: "4px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-secondary)",
    fontSize: "11px",
    lineHeight: "11px",
    fontWeight: 700,
  },
});

import { JSX, Show, splitProps } from "solid-js";

import { styled } from "styled-system/jsx";

import { type IconName, Icon } from "@revolt/ui/icons/Icon";

/** Each state's plain mark */
const ICON: Record<string, IconName> = {
  Pending: "hourglass",
  Accepted: "check",
  Refused: "x",
  Withdrawn: "arrow-u-up-left",
};

/**
 * Where an application stands: the same small square tag as the
 * tournaments' states (owner, 2026-12-08: the outlined pills with a dot sat
 * higher than the text and did not match), a faint neutral fill, the
 * state's mark in its colour and the words in the text colour, centred in
 * its row.
 */
export function StatusChip(
  props: { "data-status": string; children: JSX.Element } & Omit<
    JSX.HTMLAttributes<HTMLSpanElement>,
    "children"
  >,
) {
  const [local, rest] = splitProps(props, ["children"]);
  return (
    <Chip {...rest}>
      <Show when={ICON[props["data-status"]]}>
        {(name) => <Icon name={name()} size={14} />}
      </Show>
      {local.children}
    </Chip>
  );
}

const Chip = styled("span", {
  base: {
    flex: "none",
    display: "inline-flex",
    alignItems: "center",
    // centred in a row, at the start in a column
    alignSelf: "flex-start",
    marginBlock: "auto",
    gap: "6px",
    height: "24px",
    boxSizing: "border-box",
    paddingInline: "8px 9px",
    borderRadius: "var(--z-radius-sm, 8px)",
    border: "none",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "16px",
    whiteSpace: "nowrap",
    cursor: "default",
    userSelect: "none",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-secondary)",
    "--chip-mark": "var(--z-fg-muted)",
    "--z-icon-color": "var(--chip-mark)",
    "& svg": { flex: "none" },
    "&[data-status=Pending]": {
      color: "var(--z-fg-primary)",
      "--chip-mark": "var(--z-warning)",
    },
    "&[data-status=Accepted]": {
      color: "var(--z-fg-primary)",
      "--chip-mark": "var(--z-status-success, var(--z-status-success))",
    },
    "&[data-status=Refused]": {
      color: "var(--z-fg-primary)",
      "--chip-mark": "var(--z-danger)",
    },
    "&[data-status=Withdrawn]": { color: "var(--z-fg-muted)" },
  },
});

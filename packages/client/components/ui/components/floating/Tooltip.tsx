import { JSX, splitProps } from "solid-js";

import { styled } from "styled-system/jsx";

import { typography } from "../design";

/**
 * Base element for the tooltip
 */
export const TooltipBase = styled("div", {
  base: {
    ...typography.raw({
      class: "label",
      size: "small",
    }),

    // compact tooltip on the shared popover surface, the site's own colour
    // (owner, 2026-11-29: the glass did not match the site)
    maxWidth: "260px",
    // the same corners as the status bubble, with room round the words
    padding: "6px 10px",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: 500,
    lineHeight: "20px",
    color: "var(--z-fg-primary, white)",
    background: "var(--z-float-sheen, none), var(--z-popover-bg)",
    border: "1px solid var(--z-popover-border)",
    boxShadow: "var(--z-popover-lift)",
    pointerEvents: "none",

    // a badge's box alone is glass (owner, 2026-12-06: "only the small box
    // that opens on a badge"); every other tooltip keeps the site colour
    "&:has([data-badge-tip])": {
      background:
        "linear-gradient(180deg, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.03)), color-mix(in srgb, var(--z-popover-bg) 62%, transparent)",
      border: "1px solid rgb(255 255 255 / 0.14)",
      backdropFilter: "blur(16px) saturate(150%)",
      boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.08), var(--z-popover-lift)",
    },
  },
});

type Props = {
  /**
   * Tooltip trigger area
   */
  children: JSX.Element;
} & (JSX.Directives["floating"] & object)["tooltip"];

/**
 * Tooltip component
 */
export function Tooltip(props: Props) {
  const [local, remote] = splitProps(props, ["children"]);

  return <div use:floating={{ tooltip: remote }}>{local.children}</div>;
}

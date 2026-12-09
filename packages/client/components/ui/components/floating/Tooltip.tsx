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
    borderRadius: "var(--z-radius, 10px)",
    fontSize: "13px",
    fontWeight: 500,
    lineHeight: "20px",
    color: "var(--z-fg-primary, white)",
    background: "var(--z-float-sheen, none), var(--z-popover-bg)",
    border: "1px solid var(--z-popover-border)",
    boxShadow: "var(--z-popover-lift)",
    pointerEvents: "none",

    // a badge's box is the profile's dark glass, the same as the status
    // bubble beside it (ProfileBanner); every other tooltip keeps the site
    // colour (owner, 2026-12-06: "like its siblings in the profile")
    "&:has([data-badge-tip])": {
      border: "1px solid rgb(255 255 255 / 18%)",
      background: "color-mix(in srgb, #000 42%, transparent)",
      backdropFilter: "blur(12px) saturate(1.4)",
      boxShadow: "none",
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

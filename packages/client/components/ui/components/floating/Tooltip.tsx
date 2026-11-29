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

    // compact tooltip in dark glass, as the status on a profile: what is
    // behind shows through, frosted (owner, 2026-11-29). Dark enough that
    // its light text reads over anything, in a light theme too, so the
    // colours inside it are its own, not the theme's
    maxWidth: "260px",
    // the same corners as the status bubble, with room round the words
    padding: "6px 10px",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: 500,
    lineHeight: "20px",
    "--z-fg-primary": "#ffffff",
    "--z-fg-secondary": "rgb(255 255 255 / 78%)",
    "--z-fg-muted": "rgb(255 255 255 / 66%)",
    "--z-icon-color": "currentColor",
    color: "#ffffff",
    background: "color-mix(in srgb, #0b0c12 72%, transparent)",
    backdropFilter: "blur(14px) saturate(1.4)",
    WebkitBackdropFilter: "blur(14px) saturate(1.4)",
    border: "1px solid rgb(255 255 255 / 14%)",
    boxShadow: "var(--z-popover-lift)",
    pointerEvents: "none",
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

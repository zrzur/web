import { JSX } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

/**
 * The one Report button of the app (Discover, a server's page, designs,
 * the gallery): a flag and a word, quiet until pointed at, then red on a
 * soft red ground, as the Report rows in menus are red (owner, 2026-12-06:
 * "make the report button better, everywhere")
 */
export function ReportButton(props: {
  onClick: () => void;
  /** the words; "Report" when left out */
  children?: JSX.Element;
  /** hooks the pages and their tests look for */
  "data-report"?: boolean;
  "data-design-report"?: boolean;
}) {
  return (
    <Base
      type="button"
      data-report={props["data-report"]}
      data-design-report={props["data-design-report"]}
      onClick={() => props.onClick()}
    >
      <Icon name="flag" size={16} />
      <span>{props.children ?? <Trans>Report</Trans>}</span>
    </Base>
  );
}

const Base = styled("button", {
  base: {
    // doubled class: pages that style every button inside them (a footer,
    // an action row) do not override the one Report button
    "&&": {
      display: "inline-flex",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: "8px",
      minHeight: "32px",
      paddingInline: "10px",
      // a hairline frame: its edge lines up with the tags and boxes beside
      // it, and it reads as a button before it is pointed at
      border:
        "1px solid color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
      borderRadius: "8px",
      background: "transparent",
      color: "var(--z-fg-muted)",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      lineHeight: "20px",
      whiteSpace: "nowrap",
      cursor: "pointer",
      "--z-icon-color": "currentColor",
      transition:
        "background-color var(--z-motion-fast, 120ms) ease, color var(--z-motion-fast, 120ms) ease",
      _motionReduce: { transition: "none" },
      _hover: {
        color: "var(--z-danger)",
        borderColor: "color-mix(in srgb, var(--z-danger) 35%, transparent)",
        background: "color-mix(in srgb, var(--z-danger) 10%, transparent)",
      },
      _active: {
        background: "color-mix(in srgb, var(--z-danger) 16%, transparent)",
      },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
      "@media (pointer: coarse)": { minHeight: "44px" },
    },
  },
});

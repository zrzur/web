import type { JSX } from "solid-js";
import { Show, splitProps } from "solid-js";

import { styled } from "styled-system/jsx";

type Props = {
  children?: JSX.Element;
  checked?: boolean;
  disabled?: boolean;
  indeterminate?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
  onChange?: (event: { currentTarget: { checked: boolean } }) => void;
};

/**
 * A square box with a check, for picking many designs in the studio list.
 * It lives here and not in @revolt/ui, so it stays out of the app shell the
 * service worker installs (scripts/precacheShell.mjs).
 */
export function PickBox(props: Props) {
  const [local, rest] = splitProps(props, [
    "children",
    "checked",
    "indeterminate",
    "disabled",
    "onChange",
  ]);

  return (
    <Root data-disabled={!!local.disabled}>
      <HiddenInput
        type="checkbox"
        checked={local.checked}
        disabled={local.disabled}
        {...rest}
        onChange={(e) =>
          local.onChange?.({
            currentTarget: { checked: e.currentTarget.checked },
          })
        }
      />
      <Square
        aria-hidden="true"
        data-state={local.checked ? "on" : local.indeterminate ? "some" : "off"}
      >
        <Show when={local.checked || local.indeterminate}>
          <svg viewBox="0 0 16 16" width="14" height="14">
            <path
              d={local.checked ? "M3.5 8.5 6.5 11.5 12.5 4.5" : "M4 8h8"}
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </Show>
      </Square>
      <Show when={local.children}>
        <Label>{local.children}</Label>
      </Show>
    </Root>
  );
}

const Root = styled("label", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    cursor: "pointer",
    userSelect: "none",
    position: "relative",
    color: "var(--z-fg-primary)",
    "&:has(input:focus-visible)": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "4px",
      borderRadius: "4px",
    },
    "@media (max-width: 600px)": {
      minWidth: "44px",
      minHeight: "44px",
    },
    "&[data-disabled='true']": {
      opacity: 0.45,
      cursor: "not-allowed",
    },
  },
});

const HiddenInput = styled("input", {
  base: {
    position: "absolute",
    opacity: 0,
    width: "1px",
    height: "1px",
    margin: 0,
    pointerEvents: "none",
  },
});

/** The square box: empty, checked, or a dash for "some of them" */
const Square = styled("span", {
  base: {
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    width: "20px",
    height: "20px",
    borderRadius: "6px",
    border:
      "1.5px solid color-mix(in srgb, var(--z-fg-primary) 38%, transparent)",
    background: "var(--z-field-bg, var(--z-bg-input, #0A0B12))",
    color: "var(--z-on-accent, #FFFFFF)",
    transition: "background-color 0.12s ease, border-color 0.12s ease",
    "label:hover > &": {
      borderColor: "color-mix(in srgb, var(--z-fg-primary) 62%, transparent)",
    },
    "&[data-state='on'], &[data-state='some']": {
      background: "var(--z-accent-fill, var(--z-accent, #E0195F))",
      borderColor: "transparent",
    },
    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
  },
});

const Label = styled("span", {
  base: {
    fontSize: "14px",
    lineHeight: "18px",
  },
});

import { type JSX, Show, createUniqueId, splitProps } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

/**
 * A whole number with − and + beside it, in the app's look: the browser's
 * own number box (white spin arrows, a different look on every system) is
 * never shown. Typing works too; arrow keys, Page Up/Down, Home and End
 * step like a native spin button. The value is `undefined` while the field
 * is empty.
 */
export function NumberStepper(props: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Shown above the field (also its accessible name) */
  label?: JSX.Element;
  /** Accessible name when there is no visible label */
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  disabled?: boolean;
  /** Bigger figures, for a score */
  size?: "md" | "lg";
  "data-testid"?: string;
  /** Test id of the − and + buttons: `<id>-less`, `<id>-more` */
  id?: string;
  onBlur?: () => void;
}) {
  const { t } = useLingui();
  const [local] = splitProps(props, ["value", "min", "max", "step"]);
  const id = createUniqueId();
  const step = () => local.step ?? 1;
  const clamp = (n: number) =>
    Math.min(local.max ?? Infinity, Math.max(local.min ?? -Infinity, n));
  const set = (n: number | undefined) =>
    props.onChange(n === undefined ? undefined : clamp(Math.round(n)));
  const by = (delta: number) =>
    set(
      (local.value ?? local.min ?? 0) + (local.value === undefined ? 0 : delta),
    );
  const atMin = () =>
    local.min !== undefined && (local.value ?? local.min) <= local.min;
  const atMax = () =>
    local.max !== undefined && (local.value ?? -Infinity) >= local.max;

  function keys(event: KeyboardEvent) {
    const jump = Math.max(step() * 10, 1);
    const moves: Record<string, () => void> = {
      ArrowUp: () => by(step()),
      ArrowDown: () => by(-step()),
      PageUp: () => by(jump),
      PageDown: () => by(-jump),
      Home: () => local.min !== undefined && set(local.min),
      End: () => local.max !== undefined && set(local.max),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  }

  function typed(text: string) {
    // Arabic-Indic and Persian digits count as digits
    const latin = text
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[^\d-]/g, "");
    if (latin === "" || latin === "-") return props.onChange(undefined);
    const n = Number(latin);
    // typing is not clamped (like a native number field): the form says
    // what is wrong with the value instead of changing it under the cursor
    if (Number.isFinite(n)) props.onChange(Math.round(n));
  }

  return (
    <Wrap data-size={props.size ?? "md"}>
      <Show when={props.label}>
        <Label data-field-label for={id}>
          {props.label}
        </Label>
      </Show>
      <Box
        data-invalid={props["aria-invalid"] ? "" : undefined}
        data-disabled={props.disabled ? "" : undefined}
      >
        <Step
          type="button"
          tabIndex={-1}
          aria-label={t({ message: "Decrease", context: "number stepper" })}
          disabled={props.disabled || atMin()}
          data-testid={props.id ? `${props.id}-less` : undefined}
          onClick={() => by(-step())}
        >
          <Icon name="minus" size={16} />
        </Step>
        <input
          id={id}
          type="text"
          inputmode="numeric"
          autocomplete="off"
          role="spinbutton"
          aria-valuenow={local.value}
          aria-valuemin={local.min}
          aria-valuemax={local.max}
          aria-label={props["aria-label"]}
          aria-invalid={props["aria-invalid"]}
          disabled={props.disabled}
          data-testid={props["data-testid"]}
          value={local.value ?? ""}
          onInput={(event) => typed(event.currentTarget.value)}
          onChange={(event) => {
            // show what was kept (a stray character)
            event.currentTarget.value =
              local.value === undefined ? "" : String(local.value);
          }}
          onKeyDown={keys}
          onBlur={() => props.onBlur?.()}
        />
        <Step
          type="button"
          tabIndex={-1}
          aria-label={t({ message: "Increase", context: "number stepper" })}
          disabled={props.disabled || atMax()}
          data-testid={props.id ? `${props.id}-more` : undefined}
          onClick={() => by(step())}
        >
          <Icon name="plus" size={16} />
        </Step>
      </Box>
    </Wrap>
  );
}

const Wrap = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
  },
});

const Label = styled("label", {
  base: {
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Box = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    minHeight: "var(--z-control-xl, 44px)",
    borderRadius: "var(--z-shape-field, var(--z-radius))",
    border: "1px solid var(--z-field-border, var(--z-border-strong))",
    background: "var(--z-field-bg, var(--z-bg-input))",
    transition:
      "border-color var(--z-motion-fast, 120ms) var(--z-ease-standard, ease)",
    "&:focus-within": {
      borderColor: "var(--z-accent)",
      boxShadow: "var(--z-field-focus-shadow, none)",
    },
    "&[data-invalid]": { borderColor: "var(--z-danger)" },
    "&[data-disabled]": { opacity: 0.55 },
    "& input": {
      minWidth: 0,
      width: "100%",
      height: "100%",
      border: 0,
      outline: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 600,
      textAlign: "center",
      fontVariantNumeric: "tabular-nums",
    },
    "[data-size=lg] &": {
      minHeight: "56px",
      "& input": { fontSize: "24px", fontWeight: 700 },
    },
  },
});

/**
 * − and +: two equal small tiles inset in the field, the same at both ends
 * (owner, 2026-12-07: a bare minus at one end and a dark slab at the other
 * on hover looked broken)
 */
const Step = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    marginInline: "6px",
    border: 0,
    borderRadius: "var(--z-shape-control, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    color: "var(--z-fg-secondary)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    transition:
      "background var(--z-motion-fast, 120ms) var(--z-ease-standard, ease), color var(--z-motion-fast, 120ms) var(--z-ease-standard, ease)",
    _hover: {
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-fg-primary) 11%, transparent)",
    },
    _active: {
      background: "color-mix(in srgb, var(--z-fg-primary) 15%, transparent)",
    },
    _disabled: {
      opacity: 0.4,
      cursor: "default",
      color: "var(--z-fg-secondary)",
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    },
    "[data-size=lg] &": { width: "40px", height: "40px", marginInline: "8px" },
  },
});

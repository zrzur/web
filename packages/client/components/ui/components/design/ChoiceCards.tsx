import { For, JSX, Show } from "solid-js";

import { styled } from "styled-system/jsx";

type Choice<T extends string> = {
  value: T;
  label: JSX.Element;
  /** a second, quieter line (a price, a short note) */
  detail?: JSX.Element;
  icon?: JSX.Element;
};

/**
 * A few choices as cards side by side, each the app's box (radiogroup).
 *
 * For a choice that matters in a window: a gift's length with its price,
 * where an event takes place. Each card is a box like every other box, the
 * chosen one has the accent rim and a filled mark (owner, 2026-12-06: the
 * segmented pill mixed two tones inside the box and looked out of place).
 */
export function ChoiceCards<T extends string>(props: {
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  let group!: HTMLDivElement;

  function move(delta: number) {
    const index = props.options.findIndex((o) => o.value === props.value);
    const next =
      props.options[
        (index + delta + props.options.length) % props.options.length
      ];
    props.onChange(next.value);
    queueMicrotask(() =>
      (group.querySelector("[aria-checked='true']") as HTMLElement)?.focus(),
    );
  }

  return (
    <Group
      ref={group}
      role="radiogroup"
      aria-label={props["aria-label"]}
      aria-labelledby={props["aria-labelledby"]}
      style={{ "--choices": props.options.length }}
      onKeyDown={(e) => {
        const rtl = getComputedStyle(group).direction === "rtl";
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          move(rtl && e.key === "ArrowRight" ? -1 : 1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          move(rtl && e.key === "ArrowLeft" ? 1 : -1);
        }
      }}
    >
      <For each={props.options}>
        {(option) => (
          <Card
            type="button"
            role="radio"
            aria-checked={option.value === props.value}
            tabIndex={option.value === props.value ? 0 : -1}
            onClick={() => props.onChange(option.value)}
          >
            <Mark aria-hidden="true" />
            <Show when={option.icon}>
              <Glyph aria-hidden="true" data-glyph>
                {option.icon}
              </Glyph>
            </Show>
            <Label>{option.label}</Label>
            <Show when={option.detail}>
              <Detail>{option.detail}</Detail>
            </Show>
          </Card>
        )}
      </For>
    </Group>
  );
}

const Group = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(var(--choices, 3), minmax(0, 1fr))",
    gap: "8px",
    width: "100%",
    "@media (max-width: 420px)": {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
});

const Card = styled("button", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "2px",
    minWidth: 0,
    minHeight: "64px",
    padding: "12px",
    paddingInlineEnd: "36px",
    border: "var(--z-box-border)",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    transition:
      "border-color var(--z-motion-fast, 120ms) ease, background-color var(--z-motion-fast, 120ms) ease",
    _motionReduce: { transition: "none" },
    // with an icon on top the mark sits beside the icon: the words get the
    // whole width
    "&:has(> [data-glyph])": { paddingInlineEnd: "12px" },

    "&:hover": {
      background: "color-mix(in srgb, var(--z-fg-primary) 3%, var(--z-box-solid))",
    },
    "&[aria-checked=true]": {
      borderColor: "var(--z-accent)",
      background: "color-mix(in srgb, var(--z-accent) 7%, var(--z-box-solid))",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** a radio mark at the card's top end: a ring, filled when chosen */
const Mark = styled("span", {
  base: {
    position: "absolute",
    insetBlockStart: "12px",
    insetInlineEnd: "12px",
    width: "16px",
    height: "16px",
    borderRadius: "50%",
    border:
      "1.5px solid color-mix(in srgb, var(--z-fg-primary) 28%, transparent)",
    boxSizing: "border-box",
    "[aria-checked=true] > &": {
      border: "5px solid var(--z-accent)",
      background: "var(--z-on-accent, #fff)",
    },
  },
});

const Glyph = styled("span", {
  base: {
    display: "flex",
    marginBlockEnd: "6px",
    "--z-icon-color": "var(--z-fg-secondary)",
    "[aria-checked=true] > &": { "--z-icon-color": "var(--z-accent)" },
  },
});

/** a long name (German, say) takes a second line rather than being cut */
const Label = styled("span", {
  base: {
    maxWidth: "100%",
    fontSize: "14px",
    fontWeight: 600,
    lineHeight: "20px",
    overflowWrap: "anywhere",
  },
});

const Detail = styled("span", {
  base: {
    maxWidth: "100%",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    lineHeight: "18px",
    fontVariantNumeric: "tabular-nums",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

import { type JSX, For, Show } from "solid-js";

import { styled } from "styled-system/jsx";

/*
 * What every creation card is made of, with the measures of the desktop app
 * (`ui/modals/event_parts.rs`): the line of steps and the choices.
 */

/** More steps than this have no room for a word over each */
const NAMED_STEPS = 4;

/**
 * The steps along the top: a bar and a word each, the current one in the
 * accent. A step already reached can be pressed to go back to it.
 */
export function StepsLine(props: {
  steps: string[];
  /** the current step, from 0 */
  now: number;
  /** the furthest step reached */
  reached: number;
  onStep: (step: number) => void;
}) {
  const named = () => props.steps.length <= NAMED_STEPS;
  return (
    <Line data-steps>
      <Bars>
        <For each={props.steps}>
          {(word, index) => (
            <Bar
              type="button"
              aria-label={word}
              aria-current={index() === props.now ? "step" : undefined}
              title={named() ? undefined : word}
              disabled={index() === props.now || index() > props.reached}
              data-reached={index() <= props.reached ? "" : undefined}
              onClick={() => props.onStep(index())}
            >
              <i />
              <Show when={named()}>
                <span>{word}</span>
              </Show>
            </Bar>
          )}
        </For>
      </Bars>
      <Show when={!named()}>
        <Where>
          <b>{props.steps[props.now]}</b>
          <span>{`${props.now + 1}/${props.steps.length}`}</span>
        </Where>
      </Show>
    </Line>
  );
}

/** One thing to choose */
export interface StepChoice<Value extends string> {
  value: Value;
  label: string;
  /** what it means, in one line */
  detail: string;
  icon: JSX.Element;
  /** what this choice needs, right under it once it is chosen */
  below?: JSX.Element;
}

/**
 * Boxes under each other: the sign, the name over its line, the ring at the
 * row's end; the chosen one wears the accent border.
 */
export function StepChoices<Value extends string>(props: {
  "aria-label": string;
  value: Value | undefined;
  options: StepChoice<Value>[];
  onChange: (value: Value) => void;
}) {
  let list!: HTMLDivElement;

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step =
      event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const count = props.options.length;
    const next = (index + step + count) % count;
    props.onChange(props.options[next].value);
    list.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  }

  return (
    <Choices ref={list} role="radiogroup" aria-label={props["aria-label"]}>
      <For each={props.options}>
        {(option, index) => {
          const on = () => props.value === option.value;
          return (
            <>
              <Choice
                type="button"
                role="radio"
                aria-checked={on()}
                data-value={option.value}
                tabIndex={
                  on() || (props.value === undefined && index() === 0) ? 0 : -1
                }
                onClick={() => props.onChange(option.value)}
                onKeyDown={(event) => onKeyDown(event, index())}
              >
                {option.icon}
                <Words>
                  <strong>{option.label}</strong>
                  <small>{option.detail}</small>
                </Words>
                <Ring aria-hidden="true" />
              </Choice>
              <Show when={on()}>{option.below}</Show>
            </>
          );
        }}
      </For>
    </Choices>
  );
}

const Line = styled("div", {
  base: { width: "100%", marginBlockEnd: "20px" },
});

const Bars = styled("div", { base: { display: "flex", gap: "8px" } });

const Bar = styled("button", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: 0,
    paddingBlockEnd: "8px",
    border: 0,
    background: "none",
    textAlign: "start",
    fontSize: "12px",
    lineHeight: "18px",
    fontWeight: 500,
    color: "var(--z-fg-muted)",

    "& i": {
      width: "100%",
      height: "4px",
      borderRadius: "999px",
      background: "var(--z-fg-muted)",
      opacity: 0.35,
      transition: "background-color 120ms, opacity 120ms",
    },
    "&[data-reached] i": { opacity: 0.7 },
    "& span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "&[aria-current] i": { background: "var(--z-accent)", opacity: 1 },
    "&[aria-current]": { color: "var(--z-accent-text, var(--z-accent))" },
    "&:not(:disabled)": { cursor: "pointer" },
    "&:not(:disabled):hover": { color: "var(--z-fg-primary)" },
    "&:not(:disabled):hover i": { background: "var(--z-fg-primary)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus, var(--z-accent))",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
  },
});

const Where = styled("div", {
  base: {
    display: "flex",
    justifyContent: "space-between",
    gap: "8px",
    fontSize: "12px",
    lineHeight: "18px",
    fontWeight: 500,
    color: "var(--z-fg-muted)",
    "& b": {
      fontWeight: 500,
      color: "var(--z-accent-text, var(--z-accent))",
    },
    "& span": { fontVariantNumeric: "tabular-nums" },
  },
});

const Choices = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Choice = styled("button", {
  base: {
    width: "100%",
    minHeight: "64px",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    paddingInline: "14px",
    paddingBlock: "10px",
    borderRadius: "var(--z-shape-inner, 10px)",
    border: "1px solid var(--z-field-border)",
    background: "var(--z-field-bg)",
    textAlign: "start",
    color: "var(--z-fg-secondary)",
    cursor: "pointer",
    transition: "border-color 120ms",

    "& svg, & [data-icon]": { flexShrink: 0 },
    "&:hover": {
      borderColor: "var(--z-field-border-hover, var(--z-fg-muted))",
    },
    "&[aria-checked=true]": { borderColor: "var(--z-accent)" },
    "&[aria-checked=true] > i": {
      borderWidth: "6px",
      borderColor: "var(--z-accent)",
    },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus, var(--z-accent))",
      outlineOffset: "2px",
    },
  },
});

const Words = styled("span", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong": {
      fontSize: "15px",
      lineHeight: "20px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    "& small": { fontSize: "13px", lineHeight: "18px" },
  },
});

const Ring = styled("i", {
  base: {
    flexShrink: 0,
    boxSizing: "border-box",
    width: "20px",
    height: "20px",
    borderRadius: "50%",
    border: "1.5px solid var(--z-fg-muted)",
    transition: "border-width 120ms, border-color 120ms",
  },
});

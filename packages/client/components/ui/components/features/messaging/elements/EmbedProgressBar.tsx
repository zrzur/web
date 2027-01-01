import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { interfaceDirection } from "@revolt/i18n/bidi";

import {
  type LiveProgress,
  type TextBar,
  clock,
  progressAt,
  segmentsFromStart,
} from "./progressBar";

/**
 * Design C (proposal 0050): 14 rounded segments 6 px high and 3 px apart,
 * filled in the card's colour (else the accent), unfilled in a surface tone
 * of the theme; 12 px tabular times 8 px from the bar. Laid out in the
 * interface's direction: in Arabic the current time is on the right and
 * the fill grows from the right.
 */

const Row = styled("div", {
  base: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: "8px",
    width: "100%",
    minWidth: 0,
    paddingBlock: "2px",
  },
});

const Segments = styled("div", {
  base: {
    flex: "1 1 auto",
    display: "grid",
    gridTemplateColumns: "repeat(14, minmax(0, 1fr))",
    gap: "3px",
    alignItems: "center",
    // their full width where there is room, smaller in a small room (the
    // total time was cut off in the chat beside a call)
    width: "235px",
    minWidth: "84px",
  },
});

const Segment = styled("span", {
  base: {
    display: "block",
    height: "6px",
    borderRadius: "3px",
    // a real surface of the theme, a step above the card
    background: "var(--z-slate-2, var(--z-border-strong))",
    "&[data-on]": {
      background: "var(--bar-fill, var(--z-accent))",
    },
    "&[data-on][data-paused]": { opacity: 0.5 },
  },
});

const Time = styled("span", {
  base: {
    flex: "none",
    fontSize: "12px",
    lineHeight: "16px",
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-secondary)",
    "&[data-paused]": { color: "var(--z-fg-muted)" },
  },
});

/** One bar, still or live */
function Bar(props: {
  ratio: number;
  times?: [string, string];
  paused?: boolean;
  /** the card's colour (its stripe) */
  colour?: string;
  /** milliseconds, for screen readers */
  elapsedMs?: number;
  durationMs?: number;
  ref?: (el: HTMLDivElement) => void;
}) {
  const { t } = useLingui();
  const segments = createMemo(() => segmentsFromStart(props.ratio));
  const label = () => {
    if (!props.times) return undefined;
    const [elapsed, total] = props.times;
    return props.paused
      ? t({
          message: `${elapsed} of ${total}, paused`,
          context: "progress bar",
        })
      : t({ message: `${elapsed} of ${total}`, context: "progress bar" });
  };

  return (
    <Row
      ref={props.ref}
      dir={interfaceDirection()}
      data-embed-progress
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={
        props.durationMs ? Math.round(props.durationMs / 1000) : 100
      }
      aria-valuenow={
        props.elapsedMs !== undefined
          ? Math.round(props.elapsedMs / 1000)
          : Math.round(props.ratio * 100)
      }
      aria-valuetext={label()}
      style={props.colour ? { "--bar-fill": props.colour } : undefined}
    >
      <Show when={props.times}>
        <Time dir="ltr" data-paused={props.paused ? "" : undefined}>
          {props.times![0]}
        </Time>
      </Show>
      <Segments aria-hidden="true">
        <For each={segments()}>
          {(on) => (
            <Segment
              data-on={on ? "" : undefined}
              data-paused={props.paused ? "" : undefined}
            />
          )}
        </For>
      </Segments>
      <Show when={props.times}>
        <Time dir="ltr">{props.times![1]}</Time>
      </Show>
    </Row>
  );
}

/** A bar a bot wrote as text, drawn as design C */
export function TextProgressBar(props: { bar: TextBar; colour?: string }) {
  return (
    <Bar
      ratio={props.bar.ratio}
      times={props.bar.times}
      colour={props.colour}
    />
  );
}

// ----------------------------------------------------- one shared ticker

/** The time every live bar draws at; moves once a second while needed */
const [now, setNow] = createSignal(Date.now());
/** Live bars on screen that still move */
const moving = new Set<symbol>();
let timer: ReturnType<typeof setTimeout> | undefined;

const hidden = () => typeof document !== "undefined" && document.hidden;

function schedule() {
  if (timer !== undefined || moving.size === 0 || hidden()) return;
  timer = setTimeout(
    () => {
      timer = undefined;
      setNow(Date.now());
      schedule();
    },
    1000 - (Date.now() % 1000) + 5,
  );
}

function stopWhenIdle() {
  if (timer !== undefined && (moving.size === 0 || hidden())) {
    clearTimeout(timer);
    timer = undefined;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (hidden()) stopWhenIdle();
    else if (moving.size) {
      setNow(Date.now());
      schedule();
    }
  });
}

/**
 * A live bar (the embed's `progress`): it moves by itself, redrawn once a
 * second while it is on screen and the tab is shown, never off screen, and
 * stops at its end or while paused.
 */
export function LiveProgressBar(props: {
  progress: LiveProgress;
  colour?: string;
}) {
  const id = Symbol("progress");
  const [visible, setVisible] = createSignal(
    typeof IntersectionObserver === "undefined",
  );
  let observer: IntersectionObserver | undefined;
  // the shared time may be old when no bar moved for a while
  setNow(Date.now());

  const ref = (el: HTMLDivElement) => {
    if (typeof IntersectionObserver === "undefined") return;
    observer = new IntersectionObserver((entries) => {
      const shown = entries.some((entry) => entry.isIntersecting);
      // coming back on screen: draw where it stands now, not where it left
      if (shown && !visible()) setNow(Date.now());
      setVisible(shown);
    });
    observer.observe(el);
  };

  const at = createMemo(() => progressAt(props.progress, now()));

  createEffect(() => {
    const running = !at().paused && !at().ended;
    if (visible() && running) {
      moving.add(id);
      schedule();
    } else {
      moving.delete(id);
      stopWhenIdle();
    }
  });

  onCleanup(() => {
    observer?.disconnect();
    moving.delete(id);
    stopWhenIdle();
  });

  return (
    <Bar
      ref={ref}
      ratio={at().ratio}
      times={[clock(at().elapsedMs), clock(at().durationMs)]}
      paused={at().paused}
      colour={props.colour}
      elapsedMs={at().elapsedMs}
      durationMs={at().durationMs}
    />
  );
}

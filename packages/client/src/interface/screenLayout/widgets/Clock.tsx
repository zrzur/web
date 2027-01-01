/** The time and the date; it wakes once a minute, and only while drawn */
import { createSignal, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { timeLocale } from "@revolt/i18n";
import { hour12From } from "@revolt/ui/components/design/dateTime";

import { clockSizes, longDay, toNextMinute } from "./logic";
import type { WidgetProps } from "./shared";

export function Clock(props: WidgetProps) {
  const { i18n } = useLingui();
  const [now, setNow] = createSignal(new Date());
  onMount(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setNow(new Date());
      timer = setTimeout(wake, toNextMinute(Date.now()));
    };
    wake();
    // a browser holds the timers of a hidden page back: right at once again
    const back = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      wake();
    };
    document.addEventListener("visibilitychange", back);
    onCleanup(() => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    });
  });
  const sizes = () => clockSizes(props.width, props.height);
  const time = () => {
    const hours = now().getHours();
    const minutes = String(now().getMinutes()).padStart(2, "0");
    return hour12From(timeLocale()[1].formats?.LT)
      ? `${hours % 12 || 12}:${minutes}`
      : `${String(hours).padStart(2, "0")}:${minutes}`;
  };
  return (
    <Face data-beside={sizes().beside ? "" : undefined} data-clock>
      <time
        dir="ltr"
        datetime={now().toISOString()}
        style={{ "font-size": `${sizes().digits}px` }}
      >
        {time()}
      </time>
      <span style={{ "font-size": `${sizes().small}px` }}>
        {longDay(now(), i18n().locale || "en")}
      </span>
    </Face>
  );
}

const Face = styled("div", {
  base: {
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingInline: "12px",
    overflow: "hidden",
    whiteSpace: "nowrap",
    color: "var(--z-fg-secondary)",
    "&[data-beside]": { flexDirection: "row", gap: "18px" },
    "& time": {
      fontWeight: 700,
      lineHeight: 1.1,
      color: "var(--z-fg-primary)",
      fontVariantNumeric: "tabular-nums",
    },
    "& span": {
      minWidth: 0,
      maxWidth: "100%",
      lineHeight: 1.3,
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
  },
});

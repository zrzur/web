/** What the widgets reckon, with no drawing in it (the desktop app's widgets.rs) */
import type { API } from "@zrzur/sdk/solid";

type ServerEvent = API.ServerEvent;

/** How long the clock sleeps: until just after the next full minute (ms) */
export const toNextMinute = (now: number) =>
  60_000 - (((now % 60_000) + 60_000) % 60_000) + 20;

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/** The sizes of the time and the date, and whether they stand side by side */
export function clockSizes(w: number, h: number) {
  const beside = h < 112 && w >= 300;
  const digits = clamp(
    beside ? Math.min(h * 0.56, w * 0.17) : Math.min(h * 0.44, w * 0.3),
    26,
    132,
  );
  return { digits, small: clamp(digits * 0.3, 13, 24), beside };
}

/** "Thursday 1 January", as each language writes it */
export function longDay(now: Date, locale: string): string {
  const text = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    numberingSystem: "latn",
  }).format(now);
  // these two read without the comma
  return /^(ar|ru|en)/.test(locale) ? text.replace(/[,،]/g, "") : text;
}

/** How many columns of at least `least` fit */
export const columnsIn = (width: number, least: number) =>
  Math.max(1, Math.floor(width / least));

/** Events asked for again after this long (ms) */
export const EVENTS_EVERY = 600_000;

/** What is still ahead or happening, soonest first, twenty at most */
export function ahead<
  T extends Pick<ServerEvent, "status" | "starts_at" | "ends_at">,
>(events: T[], now: number): T[] {
  const start = (event: T) => Date.parse(event.starts_at);
  const end = (event: T) =>
    event.ends_at ? Date.parse(event.ends_at) : start(event) + 3_600_000;
  return events
    .filter(
      (event) =>
        event.status === "Active" ||
        (event.status === "Scheduled" && end(event) > now),
    )
    .sort((a, b) => start(a) - start(b))
    .slice(0, 20);
}

/** The part of a long list that is seen, with one row more on each side */
export function seenRows(
  count: number,
  columns: number,
  row: number,
  top: number,
  height: number,
) {
  const rows = Math.ceil(count / columns);
  const first = clamp(Math.floor(top / row) - 1, 0, Math.max(rows - 1, 0));
  const last = clamp(Math.ceil((top + height) / row) + 1, first, rows);
  return {
    first: first * columns,
    last: Math.min(last * columns, count),
    before: first * row,
    whole: rows * row,
  };
}

/** One thing in your calendar, whatever it is */
export type CalendarItem = {
  id: string;
  kind: "event" | "tournament" | "personal";
  title: string;
  /** ISO 8601 */
  starts_at: string;
  /** ISO 8601, when known */
  ends_at?: string;
  server?: string;
  href: string;
  /** What you are in it (Going, Maybe, Registered, Checked in…) */
  state?: "going" | "maybe" | "registered" | "checked-in" | "added";
  /** Happening right now */
  live?: boolean;
};

/**
 * The things of yours in a span, soonest first: from the start of today
 * (a running one stays) to the span's end.
 */
export function itemsIn(
  items: CalendarItem[],
  from: Date,
  to: Date,
): CalendarItem[] {
  const start = from.getTime();
  const end = to.getTime();
  return items
    .filter((item) => {
      const at = Date.parse(item.starts_at);
      if (Number.isNaN(at)) return false;
      const until = item.ends_at ? Date.parse(item.ends_at) : at;
      return at < end && (at >= start || until >= start || item.live);
    })
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

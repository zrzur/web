import { For, Show, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { API } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { timeLocale } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Segmented } from "@revolt/ui";
import { hour12From } from "@revolt/ui/components/design/dateTime";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  addDays,
  dayKey,
  startOfDay,
  weekOf,
  weekStartsOn,
} from "../events/calendarDays";
import { eventPath } from "../events/EventCard";
import { eventsEnabled } from "../events/EventsLink";
import { settled } from "../events/settled";
import { tournamentsAvailable } from "../tournaments/serverSettings";
import {
  type ParticipantStatus,
  type TournamentStatus,
  stampMs,
  tournamentApi,
  tournamentHref,
} from "../tournaments/tournamentApi";
import { type CalendarItem, itemsIn } from "./calendarItems";

type Span = "week" | "month";

/** Tournaments still to come or under way */
const OPEN: TournamentStatus[] = ["Registration", "CheckIn", "Running"];
/** Entries no longer playing */
const OUT: ParticipantStatus[] = ["Withdrawn", "Eliminated", "Disqualified"];

/**
 * "Your calendar" at the top of Home (owner, 2026-12-08: "the calendar is
 * for everything"): the events you answered Going or Maybe to and the
 * tournaments you joined or added, for this week or this month, with the
 * week's days above them. Shows whenever this node has events or
 * tournaments, also when nothing is planned.
 */
export function HomeCalendar() {
  const { t, i18n } = useLingui();
  const client = useClient();
  const state = useState();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const locale = () => i18n().locale ?? "en";
  const [span, setSpan] = createSignal<Span>("week");

  const today = startOfDay(new Date());
  const week = () => weekOf(today, weekStartsOn(locale()));
  const weekEnd = () => addDays(week()[6], 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  /** The far end of what is asked for: the month, or the week past it */
  const until = () =>
    new Date(Math.max(weekEnd().getTime(), monthEnd.getTime()));

  const eventsOn = () => eventsEnabled(client());
  const tournamentsOn = () => tournamentsAvailable(client());

  const [answered] = createResource(
    () => (eventsOn() ? "go" : undefined),
    async () =>
      (
        await client().serverEvents.fetchMine({
          answer: "Any",
          from: today.toISOString(),
          to: until().toISOString(),
          limit: 200,
        })
      ).events.map((event) => event._id),
  );
  const [entries] = createResource(
    () => (tournamentsOn() ? "go" : undefined),
    async () => (await tournamentApi(client()).profile("@me")).entries,
  );

  const events = (): CalendarItem[] =>
    (settled(answered) ?? [])
      .map((id) => client().serverEvents.get(id))
      .filter(
        (event): event is API.ServerEvent =>
          !!event &&
          (event.status === "Scheduled" || event.status === "Active") &&
          !!client().servers.get(event.server),
      )
      .flatMap((event) => {
        const answer = client().serverEvents.answerOf(event._id)?.answer;
        if (!answer || answer === "NotGoing") return [];
        return [
          {
            id: event._id,
            kind: "event" as const,
            title: event.title,
            starts_at: event.starts_at,
            ends_at: event.ends_at ?? undefined,
            server: event.server,
            href: eventPath(event.server, event._id),
            state: answer === "Maybe" ? ("maybe" as const) : ("going" as const),
            live: event.status === "Active",
          },
        ];
      });

  const tournaments = (): CalendarItem[] => {
    const byId = new Map<string, CalendarItem>();
    for (const entry of settled(entries) ?? []) {
      const at = stampMs(entry.starts_at);
      if (!entry.server || Number.isNaN(at)) continue;
      if (!entry.status || !OPEN.includes(entry.status)) continue;
      if (entry.result && OUT.includes(entry.result)) continue;
      byId.set(entry.tournament, {
        id: entry.tournament,
        kind: "tournament",
        title: entry.name,
        starts_at: new Date(at).toISOString(),
        server: entry.server,
        href: tournamentHref(client(), entry.server, entry.tournament),
        state: entry.result === "CheckedIn" ? "checked-in" : "registered",
        live: entry.status === "Running",
      });
    }
    // the ones you put in your calendar without joining
    for (const item of state.calendar.tournaments()) {
      if (byId.has(item.id)) continue;
      byId.set(item.id, {
        id: item.id,
        kind: "tournament",
        title: item.name,
        starts_at: item.starts_at,
        server: item.server,
        href: tournamentHref(client(), item.server, item.id),
        state: "added",
      });
    }
    return [...byId.values()];
  };

  /** What you put in yourself */
  const personal = (): CalendarItem[] =>
    state.calendar.entries().map((entry) => ({
      id: entry.id,
      kind: "personal",
      title: entry.title,
      starts_at: entry.starts_at,
      ends_at: entry.ends_at,
      href: "",
    }));

  const all = createMemo(() => [...events(), ...tournaments(), ...personal()]);
  const inWeek = () => itemsIn(all(), today, weekEnd());
  const inMonth = () => itemsIn(all(), today, monthEnd);
  const shown = () => (span() === "week" ? inWeek() : inMonth());
  const busyDays = createMemo(
    () => new Set(inWeek().map((item) => dayKey(new Date(item.starts_at)))),
  );
  const loading = () =>
    (eventsOn() && answered.loading) || (tournamentsOn() && entries.loading);

  const dayName = (date: Date) =>
    new Intl.DateTimeFormat(locale(), { weekday: "short" }).format(date);
  const dayNumber = (date: Date) =>
    new Intl.DateTimeFormat(locale(), {
      numberingSystem: "latn",
      day: "numeric",
    }).format(date);
  const monthShort = (date: Date) =>
    new Intl.DateTimeFormat(locale(), { month: "short" }).format(date);
  const when = (iso: string) => {
    const at = new Date(iso);
    const time = new Intl.DateTimeFormat(locale(), {
      numberingSystem: "latn",
      hour: "numeric",
      minute: "2-digit",
      hour12: hour12From(timeLocale()[1].formats?.LT),
    }).format(at);
    const day = startOfDay(at).getTime();
    if (day === today.getTime()) return t`Today, ${time}`;
    if (day === addDays(today, 1).getTime()) return t`Tomorrow, ${time}`;
    // within the coming week the day's name is enough; later, the date too
    const soon = day < addDays(today, 7).getTime();
    const date = new Intl.DateTimeFormat(locale(), {
      numberingSystem: "latn",
      ...(soon
        ? { weekday: "long" }
        : { weekday: "short", day: "numeric", month: "short" }),
    }).format(at);
    return `${date}, ${time}`;
  };
  const stateLabel = (item: CalendarItem) => {
    if (item.live) return t({ message: "Now", context: "scheduled events" });
    switch (item.state) {
      case "going":
        return t({ message: "Going", context: "event answer" });
      case "maybe":
        return t({ message: "Maybe", context: "event answer" });
      case "registered":
        return t({ message: "Registered", context: "tournament entry" });
      case "checked-in":
        return t({ message: "Checked in", context: "tournament entry" });
      case "added":
        return t`In your calendar`;
    }
  };
  const open = (click: MouseEvent, href: string) => {
    if (
      click.button !== 0 ||
      click.metaKey ||
      click.ctrlKey ||
      click.shiftKey ||
      click.altKey
    )
      return;
    click.preventDefault();
    navigate(href);
  };

  return (
    <>
      <Card data-testid="home-calendar" aria-labelledby="home-calendar-title">
        <Head>
          <h2 id="home-calendar-title">
            <Icon name="calendar" size={18} />
            <Trans>Your calendar</Trans>
          </h2>
          <AddButton
            type="button"
            data-testid="home-calendar-add"
            onClick={() => openModal({ type: "calendar_entry" })}
          >
            <Icon name="plus" size={16} />
            <Trans>Add</Trans>
          </AddButton>
          <Segmented<Span>
            aria-label={t`Which span`}
            value={span()}
            onChange={setSpan}
            options={[
              {
                value: "week",
                label: t`This week (${inWeek().length})`,
              },
              {
                value: "month",
                label: t`This month (${inMonth().length})`,
              },
            ]}
          />
        </Head>

        <Days aria-hidden="true">
          <For each={week()}>
            {(date) => (
              <Day
                data-today={dayKey(date) === dayKey(today) || undefined}
                data-busy={busyDays().has(dayKey(date)) || undefined}
                data-past={date < today || undefined}
              >
                <span>{dayName(date)}</span>
                <strong>{dayNumber(date)}</strong>
                <i />
              </Day>
            )}
          </For>
        </Days>

        <Show
          when={shown().length}
          fallback={
            <Empty data-testid="home-calendar-empty">
              <Show
                when={!loading()}
                fallback={<Trans>Loading your calendar…</Trans>}
              >
                <strong>
                  <Show
                    when={span() === "week"}
                    fallback={<Trans>Nothing planned this month.</Trans>}
                  >
                    <Trans>Nothing planned this week.</Trans>
                  </Show>
                </strong>
                <span>
                  <Trans>
                    Events you answer, tournaments you join and anything you add
                    yourself show up here.
                  </Trans>
                </span>
              </Show>
            </Empty>
          }
        >
          <List>
            <For each={shown()}>
              {(item) => (
                <Row
                  href={item.href || undefined}
                  role={item.kind === "personal" ? "button" : undefined}
                  tabIndex={item.kind === "personal" ? 0 : undefined}
                  onClick={(click) => {
                    if (item.kind === "personal") {
                      click.preventDefault();
                      openModal({ type: "calendar_entry", id: item.id });
                      return;
                    }
                    open(click, item.href);
                  }}
                  onKeyDown={(key) => {
                    if (
                      item.kind === "personal" &&
                      (key.key === "Enter" || key.key === " ")
                    ) {
                      key.preventDefault();
                      openModal({ type: "calendar_entry", id: item.id });
                    }
                  }}
                  data-kind={item.kind}
                  data-testid="home-calendar-item"
                >
                  <DateChip>
                    <strong>{dayNumber(new Date(item.starts_at))}</strong>
                    <span>{monthShort(new Date(item.starts_at))}</span>
                  </DateChip>
                  <Text>
                    <strong dir="auto">{item.title}</strong>
                    <span>
                      <Icon
                        name={
                          item.kind === "event"
                            ? "calendar"
                            : item.kind === "personal"
                              ? "note-pencil"
                              : "trophy"
                        }
                        size={14}
                      />
                      <Show
                        when={item.kind !== "personal"}
                        fallback={<Trans>Your own</Trans>}
                      >
                        <Show
                          when={item.kind === "event"}
                          fallback={<Trans>Tournament</Trans>}
                        >
                          <Trans>Event</Trans>
                        </Show>
                      </Show>
                      <Show when={client().servers.get(item.server ?? "")}>
                        {(server) => (
                          <>
                            <Dot>·</Dot>
                            <bdi>{server().name}</bdi>
                          </>
                        )}
                      </Show>
                      <Dot>·</Dot>
                      <span>{when(item.starts_at)}</span>
                    </span>
                  </Text>
                  <Show when={stateLabel(item)}>
                    <Pill data-live={item.live || undefined}>
                      {stateLabel(item)}
                    </Pill>
                  </Show>
                </Row>
              )}
            </For>
          </List>
        </Show>

        <Show when={eventsOn()}>
          <Foot>
            <a
              href="/events?view=calendar"
              onClick={(click) => open(click, "/events?view=calendar")}
            >
              <Trans>Open the full calendar</Trans>
            </a>
          </Foot>
        </Show>
      </Card>
    </>
  );
}

const Card = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-shape-card, calc(var(--z-radius, 10px) + 4px))",
    border: "1px solid var(--z-card-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-card-lift)",
  },
});

/** Add something of your own: a quiet button beside the title */
const AddButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "32px",
    paddingInline: "10px 12px",
    marginInlineEnd: "auto",
    borderRadius: "999px",
    border:
      "1px solid var(--z-btn-surface-border, var(--z-box-border-color, transparent))",
    background: "var(--z-btn-surface-bg, var(--z-field-bg))",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
    "--z-icon-color": "var(--z-accent)",
    _hover: { background: "var(--z-btn-surface-hover, var(--z-nav-hover))" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "8px 12px",
    "& h2": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      margin: 0,
      fontSize: "15px",
      lineHeight: "24px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
  },
});

const Days = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
    gap: "6px",
  },
});

const Day = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "2px",
    paddingBlock: "8px 6px",
    borderRadius: "12px",
    background: "var(--z-nav-hover)",
    "& span": {
      fontSize: "11px",
      lineHeight: "14px",
      color: "var(--z-fg-muted)",
    },
    "& strong": {
      fontSize: "16px",
      lineHeight: "20px",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      color: "var(--z-fg-primary)",
    },
    "& i": {
      width: "5px",
      height: "5px",
      borderRadius: "50%",
      background: "transparent",
    },
    "&[data-busy] i": { background: "var(--z-accent)" },
    "&[data-past]": { opacity: 0.55 },
    "&[data-today]": {
      background: "var(--z-accent)",
      "& span, & strong": { color: "var(--z-on-accent, #fff)" },
      "& i": { background: "transparent" },
      "&[data-busy] i": { background: "var(--z-on-accent, #fff)" },
    },
  },
});

const List = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "4px" },
});

const Row = styled("a", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "56px",
    paddingInline: "8px 12px",
    paddingBlock: "6px",
    borderRadius: "12px",
    color: "inherit",
    textDecoration: "none",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "1px",
    },
  },
});

const DateChip = styled("div", {
  base: {
    flex: "0 0 44px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    paddingBlock: "4px",
    borderRadius: "10px",
    background: "var(--z-nav-hover)",
    "& strong": {
      fontSize: "16px",
      lineHeight: "20px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
      color: "var(--z-fg-primary)",
    },
    "& span": {
      fontSize: "11px",
      lineHeight: "14px",
      color: "var(--z-fg-muted)",
    },
  },
});

const Text = styled("div", {
  base: {
    flex: "1 1 auto",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& > strong": {
      fontSize: "14px",
      lineHeight: "20px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textAlign: "start",
    },
    "& > span": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      lineHeight: "16px",
      color: "var(--z-fg-muted)",
      overflow: "hidden",
      whiteSpace: "nowrap",
    },
  },
});

const Dot = styled("span", { base: { opacity: 0.6 } });

const Pill = styled("span", {
  base: {
    flex: "0 0 auto",
    paddingInline: "10px",
    lineHeight: "22px",
    borderRadius: "11px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-accent-text, var(--z-accent))",
    background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    "&[data-live]": {
      color: "var(--z-on-accent, #fff)",
      background: "var(--z-accent)",
    },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    paddingBlock: "8px",
    textAlign: "center",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
    "& strong": { color: "var(--z-fg-primary)", fontWeight: 600 },
  },
});

const Foot = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    "& a": {
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--z-accent-text, var(--z-accent))",
      textDecoration: "none",
      _hover: { textDecoration: "underline" },
    },
  },
});

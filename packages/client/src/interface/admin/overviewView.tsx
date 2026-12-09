import {
  type JSX,
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { i18n } from "@lingui/core";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import {
  type SectionProps,
  Status,
  Tabs,
  can,
  num,
  useLoad,
  useStaff,
} from "./kit";
import { Ago, Box, Table, TableBox } from "./page";
import { ErrorLine } from "./parts";
import type { MonthCount, ServiceCheck, ServicesHealth } from "./staffApi";

/*
 * The overview and the services page (owner, 2026-12-03): every number of
 * the platform at a glance, month against month, and whether each service
 * and voice server answers right now.
 */

type Metric = "users" | "servers" | "messages" | "bots";

/** Short month name in the panel's language: "Nov" */
function monthName(start: number, long = false) {
  return new Intl.DateTimeFormat(i18n.locale || "en", {
    month: long ? "long" : "short",
    timeZone: "UTC",
  }).format(new Date(start * 1000));
}

/** Change from `before` to `after` as a whole percent; none when before is 0 */
export function change(after: number, before: number): number | undefined {
  if (!before) return undefined;
  return Math.round(((after - before) / before) * 100);
}

/** Bytes as "21.4 GB" */
export function bytes(value: number | null | undefined): string {
  if (value == null) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = value;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(i18n.locale || "en", { maximumFractionDigits: i >= 3 ? 1 : 0 }).format(v)} ${units[i]}`;
}

/** The overview: what waits is above it (Admin.tsx); here the numbers */
export function OverviewSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [stats] = useLoad(
    props,
    () => true,
    () => props.api.stats(),
  );
  const analytics = () => can(props, "platform.analytics.read");
  const operations = () => can(props, "platform.operations.read");
  const [months] = useLoad(
    props,
    () => analytics() || false,
    () => staff.monthly(12),
  );
  const [health] = useLoad(
    props,
    () => operations() || false,
    () => staff.services(),
  );

  // the last full month against the one before it
  const pair = createMemo(() => {
    const list = months.latest ?? [];
    if (list.length < 3) return undefined;
    return {
      now: list[list.length - 1],
      last: list[list.length - 2],
      before: list[list.length - 3],
    };
  });

  const monthTile = (metric: Metric, label: string, icon: IconName) => (
    <Show when={pair()}>
      {(p) => (
        <Kpi data-testid={`admin-kpi-${metric}`}>
          <header>
            <Icon name={icon} size={16} />
            <span>{label}</span>
            <em>{monthName(p().last.start, true)}</em>
          </header>
          <strong>{num(p().last[metric])}</strong>
          <Delta value={change(p().last[metric], p().before[metric])}>
            <Trans>vs {monthName(p().before.start, true)}</Trans>
          </Delta>
          <small>
            <Trans>
              {monthName(p().now.start, true)} so far: {num(p().now[metric])}
            </Trans>
          </small>
        </Kpi>
      )}
    </Show>
  );

  return (
    <Overview data-testid="admin-overview">
      <Show when={stats.error}>
        <ErrorLine>
          <Trans>The numbers could not be loaded.</Trans>
        </ErrorLine>
      </Show>
      <Show when={stats.latest}>
        {(s) => (
          <KpiRow>
            <Kpi>
              <header>
                <Icon name="users" size={16} />
                <span>
                  <Trans>Accounts</Trans>
                </span>
              </header>
              <strong>{num(s().users.total)}</strong>
              <small>
                <Trans>+{num(s().users.last_30d)} in 30 days</Trans>
              </small>
            </Kpi>
            <Kpi>
              <header>
                <Icon name="globe" size={16} />
                <span>
                  <Trans>Servers</Trans>
                </span>
              </header>
              <strong>{num(s().servers.total)}</strong>
              <small>
                <Trans>+{num(s().servers.last_30d)} in 30 days</Trans>
              </small>
            </Kpi>
            <Show when={s().bots_total != null}>
              <Kpi>
                <header>
                  <Icon name="robot" size={16} />
                  <span>
                    <Trans>Bots</Trans>
                  </span>
                </header>
                <strong>{num(s().bots_total!)}</strong>
              </Kpi>
            </Show>
            <Kpi>
              <header>
                <Icon name="hash" size={16} />
                <span>
                  <Trans>Channels</Trans>
                </span>
              </header>
              <strong>{num(s().channels_total)}</strong>
            </Kpi>
            <Kpi>
              <header>
                <Icon name="chat-circle" size={16} />
                <span>
                  <Trans>Messages in 24 hours</Trans>
                </span>
              </header>
              <strong>{num(s().messages_last_24h)}</strong>
              <small>
                <Trans>{num(s().messages_last_hour)} in the last hour</Trans>
              </small>
            </Kpi>
            <Show when={s().open_reports != null}>
              <Kpi>
                <header>
                  <Icon name="flag" size={16} />
                  <span>
                    <Trans>Open reports</Trans>
                  </span>
                </header>
                <strong>{num(s().open_reports!)}</strong>
              </Kpi>
            </Show>
          </KpiRow>
        )}
      </Show>

      <Show when={stats.latest}>
        {(s) => (
          <Now data-testid="admin-now">
            <div>
              <span class="dot" />
              <strong>
                {s().online_users != null ? num(s().online_users!) : "—"}
              </strong>
              <span>
                <Trans>online now</Trans>
              </span>
            </div>
            <Show when={s().voice_rooms}>
              {(v) => (
                <div>
                  <Icon name="waveform" size={16} />
                  <strong>{num(v().participants)}</strong>
                  <span>
                    <Trans>in voice, in {num(v().rooms)} rooms</Trans>
                  </span>
                </div>
              )}
            </Show>
            <Show when={operations() && health.latest}>
              {(h) => <ServicesLine health={h()} go={props.go} />}
            </Show>
          </Now>
        )}
      </Show>

      <Show when={analytics()}>
        <KpiRow>
          {monthTile("users", t`New accounts`, "user-plus")}
          {monthTile("servers", t`New servers`, "plus-circle")}
          {monthTile("messages", t`Messages`, "chat-circle")}
          {monthTile("bots", t`New bots`, "robot")}
        </KpiRow>
        <TrendBox {...props} months={months.latest} />
      </Show>
    </Overview>
  );
}

/** "↑ 12 % vs October" in green, red when it fell */
function Delta(props: { value: number | undefined; children: JSX.Element }) {
  return (
    <DeltaLine
      data-tone={
        props.value === undefined ? "flat" : props.value >= 0 ? "up" : "down"
      }
    >
      <Show when={props.value !== undefined} fallback="—">
        <Icon name={props.value! >= 0 ? "caret-up" : "caret-down"} size={14} />
        <b dir="ltr">{Math.abs(props.value!)}%</b>
      </Show>
      <span>{props.children}</span>
    </DeltaLine>
  );
}

/** One line on the overview: all services up, or which are down */
function ServicesLine(props: {
  health: ServicesHealth;
  go?: (to: string) => void;
}) {
  const down = () => props.health.services.filter((s) => !s.ok);
  return (
    <button
      type="button"
      class="services"
      data-tone={down().length ? "bad" : "good"}
      data-testid="admin-services-line"
      onClick={() => props.go?.("services")}
    >
      <Icon name={down().length ? "warning" : "check-circle"} size={16} />
      <Show
        when={down().length}
        fallback={
          <span>
            <Trans>
              All {props.health.services.length} services are running
            </Trans>
          </span>
        }
      >
        <span>
          <Trans>
            {down().length} of {props.health.services.length} services not
            answering:{" "}
            {down()
              .map((s) => s.name)
              .join(", ")}
          </Trans>
        </span>
      </Show>
      <Icon name="caret-right" size={14} />
    </button>
  );
}

/** One chart: a metric by month (12) or by day (30), switchable */
function TrendBox(props: SectionProps & { months: MonthCount[] | undefined }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [metric, setMetric] = createSignal<Metric>("users");
  const [range, setRange] = createSignal<"months" | "days">("months");
  const [days] = useLoad(
    props,
    () => (range() === "days" && metric() !== "bots" ? metric() : false),
    (m) => staff.daily(m as "users" | "servers" | "messages", 30),
  );
  const bars = createMemo(() =>
    range() === "months"
      ? (props.months ?? []).map((m) => ({
          key: m.month,
          label: monthName(m.start),
          long: `${monthName(m.start, true)} ${m.month.slice(0, 4)}`,
          value: m[metric()],
        }))
      : (days.latest ?? []).map((d) => ({
          key: d.day,
          label: d.day.slice(8),
          long: new Intl.DateTimeFormat(i18n.locale || "en", {
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          }).format(new Date(d.start)),
          value: d.count,
        })),
  );
  const [hover, setHover] = createSignal<number>();
  // the last bar is the month or day still going on
  const isLast = () => (hover() ?? bars().length - 1) === bars().length - 1;
  const max = () => Math.max(1, ...bars().map((b) => b.value));
  const shown = () => {
    const list = bars();
    const i = hover() ?? list.length - 1;
    return list[i];
  };
  const metrics = () => [
    { id: "users" as const, label: t`New accounts` },
    { id: "servers" as const, label: t`New servers` },
    { id: "messages" as const, label: t`Messages` },
    ...(range() === "months"
      ? [{ id: "bots" as const, label: t`New bots` }]
      : []),
  ];
  return (
    <Box
      testid="admin-trend"
      title={<Trans>How Zrzur grows</Trans>}
      aside={
        <Tabs
          value={range()}
          onChange={(r) => {
            setRange(r);
            if (r === "days" && metric() === "bots") setMetric("users");
          }}
          tabs={[
            { id: "months", label: t`12 months` },
            { id: "days", label: t`30 days` },
          ]}
        />
      }
    >
      <Tabs value={metric()} onChange={setMetric} tabs={metrics()} />
      <Trend>
        <div class="readout">
          <Show when={shown()} fallback={<span>—</span>}>
            {(b) => (
              <>
                <strong>{num(b().value)}</strong>
                <span>{b().long}</span>
                <Show when={isLast()}>
                  <span>
                    <Trans>(so far)</Trans>
                  </span>
                </Show>
              </>
            )}
          </Show>
        </div>
        <div class="bars" dir="ltr" onMouseLeave={() => setHover(undefined)}>
          <For each={bars()}>
            {(b, i) => (
              <div
                class="bar"
                data-active={hover() === i() ? "" : undefined}
                onMouseEnter={() => setHover(i())}
                title={`${b.long}: ${num(b.value)}`}
              >
                <i
                  style={{ height: `${Math.max(2, (b.value / max()) * 100)}%` }}
                />
                <span>{b.label}</span>
              </div>
            )}
          </For>
        </div>
      </Trend>
    </Box>
  );
}

// ---- services ----

const KIND_ICON: Record<ServiceCheck["kind"], IconName> = {
  database: "archive",
  redis: "lightning",
  events: "share-network",
  files: "file",
  proxy: "link",
  voice: "waveform",
};

/** Services: each service and voice server, the machine, the API routes */
export function ServicesSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [checks, refreshChecks] = useLoad(
    props,
    () => true,
    () => staff.services(),
  );
  const [metrics, refreshMetrics] = useLoad(
    props,
    () => true,
    () => staff.metrics(),
  );
  const [checking, setChecking] = createSignal(false);
  const check = async () => {
    setChecking(true);
    refreshChecks();
    refreshMetrics();
    // the button shows the check running for at least a moment
    await new Promise((r) => setTimeout(r, 600));
    setChecking(false);
  };
  // while the page is open it checks again every 30 seconds
  const timer = setInterval(() => refreshChecks(), 30_000);
  onCleanup(() => clearInterval(timer));

  const voice = () =>
    (checks.latest?.services ?? []).filter((s) => s.kind === "voice");
  const core = () =>
    (checks.latest?.services ?? []).filter((s) => s.kind !== "voice");
  const down = () =>
    (checks.latest?.services ?? []).filter((s) => !s.ok).length;

  const [sort, setSort] = createSignal<"requests" | "errors" | "slow">(
    "requests",
  );
  const routes = createMemo(() => {
    const list = [...(metrics.latest?.routes ?? [])];
    if (sort() === "errors")
      list.sort(
        (a, b) =>
          b.server_errors - a.server_errors ||
          b.client_errors - a.client_errors,
      );
    if (sort() === "slow") list.sort((a, b) => b.average_ms - a.average_ms);
    return list.slice(0, 50);
  });

  return (
    <Overview data-testid="admin-services">
      <Summary
        data-tone={checks.latest ? (down() ? "bad" : "good") : undefined}
      >
        <Icon name={down() ? "warning" : "check-circle"} size={22} />
        <div>
          <strong>
            <Show when={checks.latest} fallback={<Trans>Checking…</Trans>}>
              <Show
                when={down()}
                fallback={<Trans>Everything is running</Trans>}
              >
                <Trans>{down()} not answering</Trans>
              </Show>
            </Show>
          </strong>
          <Show when={checks.latest}>
            {(h) => (
              <small>
                <Trans>
                  Checked <Ago ms={h().generated_at} />. Version{" "}
                  {h().api.version}
                </Trans>
              </small>
            )}
          </Show>
        </div>
        <button
          type="button"
          data-primary
          data-testid="admin-check-now"
          disabled={checking()}
          onClick={() => void check()}
        >
          <Icon name="arrows-clockwise" size={16} />
          <Show when={checking()} fallback={<Trans>Check now</Trans>}>
            <Trans>Checking…</Trans>
          </Show>
        </button>
      </Summary>
      <Show when={checks.error}>
        <ErrorLine>
          <Trans>The check could not run. Try again in a moment.</Trans>
        </ErrorLine>
      </Show>

      <Show when={checks.latest}>
        <Box title={<Trans>Services</Trans>}>
          <Cards>
            <For each={core()}>{(s) => <ServiceCard service={s} />}</For>
          </Cards>
        </Box>

        <Box
          title={<Trans>Voice servers</Trans>}
          aside={
            <Show when={voice().length}>
              <span>
                <Trans>
                  {voice().filter((v) => v.ok).length} of {voice().length}{" "}
                  running
                </Trans>
              </span>
            </Show>
          }
        >
          <Show
            when={voice().length}
            fallback={
              <p class="muted">
                <Trans>No voice servers are set up.</Trans>
              </p>
            }
          >
            <Cards>
              <For each={voice()}>{(s) => <ServiceCard service={s} />}</For>
            </Cards>
          </Show>
        </Box>
      </Show>

      <Show when={checks.latest?.host}>
        {(host) => (
          <Box title={<Trans>Load on the API machine</Trans>}>
            <Gauges>
              <Gauge
                label={t`Processor`}
                icon="cpu"
                part={host().cpu_percent / 100}
                text=""
                sub={t`${host().cpu_count} cores, load ${host().load_1m.toFixed(2)}`}
              />
              <Gauge
                label={t`Memory`}
                icon="squares-four"
                part={host().memory_used / host().memory_total}
                text={bytes(host().memory_used)}
                sub={t`of ${bytes(host().memory_total)}`}
              />
              <Show when={host().disk_total && host().disk_used != null}>
                <Gauge
                  label={t`Disk`}
                  icon="floppy-disk"
                  part={(host().disk_used ?? 0) / (host().disk_total ?? 1)}
                  text={bytes(host().disk_used ?? 0)}
                  sub={t`of ${bytes(host().disk_total ?? 0)}`}
                />
              </Show>
              <Show when={typeof host().temperature_c === "number"}>
                <Gauge
                  label={t`Temperature`}
                  icon="sun"
                  // 75 °C turns amber, 90 °C red
                  part={(host().temperature_c ?? 0) / 100}
                  value={`${Math.round(host().temperature_c ?? 0)} °C`}
                  text=""
                  sub={
                    (host().temperatures ?? [])
                      .slice()
                      .sort((a, b) => b.celsius - a.celsius)
                      .slice(0, 2)
                      .map((x) => `${x.label} ${Math.round(x.celsius)} °C`)
                      .join(" · ") || t`Hottest sensor`
                  }
                />
              </Show>
            </Gauges>
          </Box>
        )}
      </Show>

      <Show when={checks.latest?.database_stats}>
        {(db) => (
          <Box
            title={<Trans>Database</Trans>}
            aside={
              <span>
                <Trans>
                  {bytes(db().storage_bytes)} on disk, indexes{" "}
                  {bytes(db().index_bytes)}
                </Trans>
              </span>
            }
          >
            <TableBox>
              <Table>
                <thead>
                  <tr>
                    <th>
                      <Trans>Collection</Trans>
                    </th>
                    <th>
                      <Trans>Records</Trans>
                    </th>
                    <th>
                      <Trans>Size</Trans>
                    </th>
                  </tr>
                </thead>
                <tbody data-static>
                  <For
                    each={[...db().collections].sort(
                      (a, b) => b.documents - a.documents,
                    )}
                  >
                    {(c) => (
                      <tr>
                        <td dir="ltr">
                          <span class="main">{c.name}</span>
                        </td>
                        <td>{num(c.documents)}</td>
                        <td>{bytes(c.size_bytes)}</td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </Table>
            </TableBox>
          </Box>
        )}
      </Show>

      <Show when={metrics.latest}>
        {(m) => (
          <Box
            title={<Trans>API requests</Trans>}
            aside={
              <span>
                <Trans>
                  {num(m().requests)} since <Ago ms={m().since} />, server
                  errors {num(m().server_errors)}
                </Trans>
              </span>
            }
          >
            <Tabs
              value={sort()}
              onChange={setSort}
              tabs={[
                { id: "requests", label: t`Most used` },
                { id: "errors", label: t`Most errors` },
                { id: "slow", label: t`Slowest` },
              ]}
            />
            <TableBox>
              <Table>
                <thead>
                  <tr>
                    <th>
                      <Trans>Route</Trans>
                    </th>
                    <th>
                      <Trans>Requests</Trans>
                    </th>
                    <th>
                      <Trans>Refused</Trans>
                    </th>
                    <th>
                      <Trans>Server errors</Trans>
                    </th>
                    <th>
                      <Trans>Average</Trans>
                    </th>
                    <th>
                      <Trans>Slowest</Trans>
                    </th>
                  </tr>
                </thead>
                <tbody data-static>
                  <For each={routes()}>
                    {(r) => (
                      <tr>
                        <td dir="ltr">
                          <code>{r.route}</code>
                        </td>
                        <td>{num(r.requests)}</td>
                        <td>{num(r.client_errors)}</td>
                        <td>
                          <Show when={r.server_errors} fallback="0">
                            <Status tone="bad">{num(r.server_errors)}</Status>
                          </Show>
                        </td>
                        <td dir="ltr">{num(r.average_ms)} ms</td>
                        <td dir="ltr">{num(r.max_ms)} ms</td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </Table>
            </TableBox>
          </Box>
        )}
      </Show>
    </Overview>
  );
}

function ServiceCard(props: { service: ServiceCheck }) {
  const { t } = useLingui();
  const s = () => props.service;
  // the panel's own words for each service; voice servers keep their name
  const name = () =>
    ({
      database: t`Database`,
      redis: t`Online status (Redis)`,
      events: t`Live connection`,
      files: t`Files and pictures`,
      proxy: t`Link previews`,
      voice: s().name,
    })[s().kind] ?? s().name;
  return (
    <Card
      data-ok={s().ok ? "" : undefined}
      data-testid={`admin-service-${s().id}`}
    >
      <header>
        <span class="icon">
          <Icon name={KIND_ICON[s().kind] ?? "pulse"} size={18} />
        </span>
        <strong>{name()}</strong>
        <Status tone={s().ok ? "good" : "bad"}>
          <Show when={s().ok} fallback={<Trans>Down</Trans>}>
            <Trans>Running</Trans>
          </Show>
        </Status>
      </header>
      <dl>
        <dt>
          <Trans>Response</Trans>
        </dt>
        <dd dir="ltr">
          {s().latency_ms != null ? `${s().latency_ms} ms` : "—"}
        </dd>
        <Show when={s().kind === "voice"}>
          <dt>
            <Trans>Rooms now</Trans>
          </dt>
          <dd>{s().rooms != null ? num(s().rooms!) : "—"}</dd>
          <dt>
            <Trans>People now</Trans>
          </dt>
          <dd>{s().participants != null ? num(s().participants!) : "—"}</dd>
        </Show>
      </dl>
      <Show when={s().detail}>
        <small>{s().detail}</small>
      </Show>
    </Card>
  );
}

function Gauge(props: {
  label: string;
  icon: IconName;
  part: number;
  text: string;
  sub: string;
  /** Shown instead of the percentage */
  value?: string;
}) {
  const part = () => Math.min(1, Math.max(0, props.part || 0));
  return (
    <GaugeBox
      data-tone={part() > 0.9 ? "bad" : part() > 0.75 ? "warn" : "good"}
    >
      <header>
        <Icon name={props.icon} size={16} />
        <span>{props.label}</span>
        <b dir="ltr">{props.value ?? `${Math.round(part() * 100)}%`}</b>
      </header>
      <div class="track">
        <i style={{ width: `${part() * 100}%` }} />
      </div>
      <small>
        <Show when={props.text}>
          <span dir="ltr">{props.text}</span>{" "}
        </Show>
        {props.sub}
      </small>
    </GaugeBox>
  );
}

// ---- styles ----

const Overview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minWidth: 0,
    "& .muted": { margin: 0, color: "var(--z-fg-muted)" },
  },
});

const KpiRow = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "12px",
  },
});

const Kpi = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "16px",
    borderRadius: "14px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    "& header": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      color: "var(--z-fg-secondary)",
      fontSize: "13px",
      "--z-icon-color": "var(--z-fg-muted)",
      "& em": {
        marginInlineStart: "auto",
        fontStyle: "normal",
        fontSize: "12px",
        color: "var(--z-fg-muted)",
      },
    },
    "& strong": {
      fontSize: "24px",
      fontWeight: 700,
      lineHeight: 1.1,
      fontVariantNumeric: "tabular-nums",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const DeltaLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    fontSize: "12px",
    color: "var(--z-fg-muted)",
    "& b": { fontWeight: 700 },
    "&[data-tone=up] b, &[data-tone=up]": {
      "--z-icon-color": "var(--z-status-success)",
    },
    "&[data-tone=up] b": { color: "var(--z-status-success)" },
    "&[data-tone=down]": { "--z-icon-color": "var(--z-danger)" },
    "&[data-tone=down] b": { color: "var(--z-danger)" },
  },
});

const Now = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px 24px",
    padding: "12px 16px",
    borderRadius: "14px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    "& > div": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      color: "var(--z-fg-secondary)",
      fontSize: "14px",
    },
    "& strong": {
      color: "var(--z-fg-primary)",
      fontVariantNumeric: "tabular-nums",
    },
    "& .dot": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "var(--z-status-success)",
      boxShadow:
        "0 0 0 3px color-mix(in srgb, var(--z-status-success) 25%, transparent)",
    },
    "& .services": {
      marginInlineStart: "auto",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 10px",
      borderRadius: "10px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      font: "inherit",
      fontSize: "13px",
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
    },
    "& .services[data-tone=good]": {
      "--z-icon-color": "var(--z-status-success)",
    },
    "& .services[data-tone=bad]": {
      "--z-icon-color": "var(--z-danger)",
      color: "var(--z-danger)",
    },
  },
});

const Trend = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& .readout": {
      display: "flex",
      alignItems: "baseline",
      gap: "10px",
      "& strong": { fontSize: "24px", fontVariantNumeric: "tabular-nums" },
      "& span": { color: "var(--z-fg-muted)", fontSize: "13px" },
    },
    "& .bars": {
      display: "flex",
      alignItems: "stretch",
      gap: "4px",
      height: "200px",
    },
    "& .bar": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: "6px",
      cursor: "default",
      "& i": {
        width: "100%",
        maxWidth: "44px",
        borderRadius: "6px 6px 2px 2px",
        background: "color-mix(in srgb, #E8B931 55%, transparent)",
        transition: "background 120ms",
      },
      "& span": {
        fontSize: "11px",
        color: "var(--z-fg-muted)",
        whiteSpace: "nowrap",
      },
    },
    "& .bar:last-child i, & .bar[data-active] i": { background: "#E8B931" },
  },
});

const Summary = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "16px 18px",
    borderRadius: "14px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    "& > div": {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& strong": { fontSize: "16px" },
    "& small": { color: "var(--z-fg-muted)", fontSize: "13px" },
    "&[data-tone=good]": {
      "--z-icon-color": "var(--z-status-success)",
      borderColor:
        "color-mix(in srgb, var(--z-status-success) 40%, var(--z-border-subtle))",
    },
    "&[data-tone=bad]": {
      "--z-icon-color": "var(--z-danger)",
      borderColor:
        "color-mix(in srgb, var(--z-danger) 50%, var(--z-border-subtle))",
    },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "38px",
      padding: "0 16px",
      borderRadius: "10px",
      border: "none",
      fontWeight: 600,
      cursor: "pointer",
      background: "var(--z-btn-primary-bg)",
      color: "var(--z-on-accent)",
      "--z-icon-color": "var(--z-on-accent)",
      _disabled: { opacity: 0.6, cursor: "wait" },
    },
  },
});

const Cards = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
    gap: "10px",
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "14px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    border: "1px solid color-mix(in srgb, var(--z-danger) 50%, transparent)",
    "&[data-ok]": { border: "1px solid var(--z-border-subtle)" },
    "& header": { display: "flex", alignItems: "center", gap: "10px" },
    "& header strong": { flex: 1, minWidth: 0, fontSize: "14px" },
    "& .icon": { display: "grid", placeItems: "center" },
    "& dl": {
      display: "grid",
      gridTemplateColumns: "1fr auto",
      gap: "4px 10px",
      margin: 0,
      fontSize: "13px",
    },
    "& dt": { color: "var(--z-fg-muted)" },
    "& dd": { margin: 0, textAlign: "end", fontVariantNumeric: "tabular-nums" },
    "& small": { color: "var(--z-danger)", fontSize: "12px" },
  },
});

const Gauges = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "16px",
  },
});

const GaugeBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& header": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
    },
    "& header b": { marginInlineStart: "auto", color: "var(--z-fg-primary)" },
    "& .track": {
      height: "8px",
      borderRadius: "4px",
      background: "var(--z-bg-raised)",
      overflow: "hidden",
    },
    "& .track i": {
      display: "block",
      height: "100%",
      borderRadius: "4px",
      background: "var(--z-status-success)",
    },
    "&[data-tone=warn] .track i": { background: "var(--z-status-warning)" },
    "&[data-tone=bad] .track i": { background: "var(--z-danger)" },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

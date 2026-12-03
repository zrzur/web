import {
  For,
  type Resource,
  Show,
  createMemo,
  createResource,
  createSignal,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type LadderRank,
  type PanelAccess,
  type PlatformStats,
  sessionEnded,
} from "./adminApi";
import {
  type SectionProps,
  can,
  num,
  useChange,
  useLoad,
  useStaff,
} from "./kit";
import {
  Actions,
  Card,
  ConfirmChange,
  ErrorLine,
  Field,
  RankPill,
  useRankName,
} from "./parts";

/** Overview: the numbers of the whole platform */
export function OverviewSection(props: SectionProps) {
  const { t } = useLingui();
  const [stats] = createResource(() =>
    props.api.stats().catch((error) => {
      if (sessionEnded(error)) props.onEnded();
      throw error;
    }),
  );
  return (
    <>
      <OverviewTiles stats={stats} />
      <Show when={can(props, "platform.analytics.read")}>
        <Charts>
          <DailyChart {...props} metric="users" title={t`New accounts, last 30 days`} />
          <DailyChart {...props} metric="servers" title={t`New servers, last 30 days`} />
          <DailyChart {...props} metric="messages" title={t`Messages, last 30 days`} />
        </Charts>
      </Show>
    </>
  );
}

/** One number per day for 30 days, as bars; the day and count on hover */
function DailyChart(
  props: SectionProps & { metric: "users" | "servers" | "messages"; title: string },
) {
  const staff = useStaff(props);
  const [days] = useLoad(props, () => props.metric, (m) => staff.daily(m, 30));
  const max = () => Math.max(1, ...(days.latest ?? []).map((d) => d.count));
  // the total is drawn from the same list as the bars, so both always agree
  const total = (list: { count: number }[]) =>
    list.reduce((sum, d) => sum + d.count, 0);
  return (
    <ChartBox data-testid={`admin-chart-${props.metric}`}>
      <header>
        <span>{props.title}</span>
        <strong>
          <Show when={days.latest} fallback="—">
            {(list) => num(total(list()))}
          </Show>
        </strong>
      </header>
      <Show when={days.latest} fallback={<div class="empty" />}>
        {(list) => (
          <svg viewBox={`0 0 ${list().length * 10} 60`} preserveAspectRatio="none" role="img" aria-label={props.title}>
            <For each={list()}>
              {(d, i) => {
                const h = () => Math.max(1, (d.count / max()) * 56);
                return (
                  <rect x={i() * 10 + 1} y={60 - h()} width={8} height={h()} rx={1.5}>
                    <title>
                      {d.day}: {num(d.count)}
                    </title>
                  </rect>
                );
              }}
            </For>
          </svg>
        )}
      </Show>
    </ChartBox>
  );
}

const Charts = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
    gap: "12px",
  },
});

const ChartBox = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "16px",
    borderRadius: "14px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    "& header": {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      gap: "8px",
      "& span": { fontSize: "13px", color: "var(--z-fg-muted)" },
      "& strong": { fontSize: "20px" },
    },
    "& svg": { width: "100%", height: "90px", display: "block" },
    "& rect": { fill: "#E8B931", opacity: 0.85 },
    "& rect:hover": { opacity: 1 },
    "& .empty": { height: "90px" },
  },
});

function OverviewTiles(props: { stats: Resource<PlatformStats> }) {
  const stats = props.stats;
  return (
    <Show
      when={stats()}
      fallback={
        <Show
          when={stats.error}
          fallback={
            <p>
              <Trans>Loading…</Trans>
            </p>
          }
        >
          <ErrorLine>
            <Trans>The numbers could not be loaded.</Trans>
          </ErrorLine>
        </Show>
      }
    >
      {(s) => (
        <Tiles data-testid="admin-overview">
          <Tile>
            <span>
              <Trans>Accounts</Trans>
            </span>
            <strong>{num(s().users.total)}</strong>
            <small>
              <Trans>+{s().users.last_24h} in 24 hours</Trans>
            </small>
          </Tile>
          <Show when={s().online_users != null}>
            <Tile>
              <span>
                <Trans>Online now</Trans>
              </span>
              <strong>{num(s().online_users!)}</strong>
            </Tile>
          </Show>
          <Tile>
            <span>
              <Trans>Servers</Trans>
            </span>
            <strong>{num(s().servers.total)}</strong>
            <small>
              <Trans>+{s().servers.last_24h} in 24 hours</Trans>
            </small>
          </Tile>
          <Tile>
            <span>
              <Trans>Channels</Trans>
            </span>
            <strong>{num(s().channels_total)}</strong>
          </Tile>
          <Tile>
            <span>
              <Trans>Messages in 24 hours</Trans>
            </span>
            <strong>{num(s().messages_last_24h)}</strong>
            <small>
              <Trans>{s().messages_last_hour} in the last hour</Trans>
            </small>
          </Tile>
          <Show when={s().open_reports != null}>
            <Tile>
              <span>
                <Trans>Open reports</Trans>
              </span>
              <strong>{num(s().open_reports!)}</strong>
            </Tile>
          </Show>
        </Tiles>
      )}
    </Show>
  );
}

/** Department keys in the order the ladder shows them */
const DEPARTMENT_ORDER = [
  "all",
  "team",
  "safety",
  "support",
  "designs",
  "developers",
  "discover",
  "community",
  "translation",
  "billing",
];

/** Team: the rank ladder, who holds what, and the changes to it */
export function TeamSection(props: SectionProps & { access: PanelAccess }) {
  const { t } = useLingui();
  const rankName = useRankName();
  const [feed, { refetch }] = createResource(() =>
    props.api.ranks().catch((error) => {
      if (sessionEnded(error)) props.onEnded();
      throw error;
    }),
  );
  const leads = () => props.access.owner || props.access.founder;

  const departmentName = (dept: string) =>
    ({
      all: t`Leadership`,
      team: t`Team`,
      safety: t`Trust & Safety`,
      support: t`Support`,
      designs: t`Designs`,
      developers: t`Developers`,
      discover: t`Discover`,
      community: t`Community`,
      translation: t`Translation`,
      billing: t`Billing`,
    })[dept] ?? dept;

  /** The ladder by department, highest rank first */
  const byDepartment = createMemo(() => {
    const ladder = feed()?.ladder ?? [];
    const groups = new Map<string, LadderRank[]>();
    for (const rank of ladder) {
      const dept = rank.depts[0] ?? "team";
      groups.set(dept, [...(groups.get(dept) ?? []), rank]);
    }
    return [...groups.entries()]
      .sort(
        ([a], [b]) =>
          (DEPARTMENT_ORDER.indexOf(a) + 1 || 99) -
          (DEPARTMENT_ORDER.indexOf(b) + 1 || 99),
      )
      .map(([dept, ranks]) => ({
        dept,
        ranks: [...ranks].sort((a, b) => a.level - b.level),
      }));
  });

  const rankOf = (key: string) => feed()?.ladder.find((r) => r.key === key);

  // give or take a rank
  const [userId, setUserId] = createSignal("");
  const [rankKey, setRankKey] = createSignal("");
  const [give, setGive] = createSignal(true);
  const [reason, setReason] = createSignal("");
  const [confirming, setConfirming] = createSignal<"rank" | "identity">();
  const change = useChange(props);
  const [done, setDone] = createSignal<string>();

  // identity check
  const [idUser, setIdUser] = createSignal("");
  const [idChecked, setIdChecked] = createSignal(true);
  const [idReason, setIdReason] = createSignal("");

  const rankReady = () =>
    userId().trim().length > 0 &&
    !!rankKey() &&
    reason().trim().length > 0 &&
    reason().length <= 500;
  const idReady = () =>
    idUser().trim().length > 0 &&
    idReason().trim().length > 0 &&
    idReason().length <= 500;

  const summary = () => {
    if (confirming() === "identity")
      return idChecked()
        ? t`Mark the identity of ${idUser().trim()} as checked (18+, real person). Reason: ${idReason().trim()}`
        : t`Remove the identity check of ${idUser().trim()}. Reason: ${idReason().trim()}`;
    const rank = rankOf(rankKey());
    const name = rank ? rankName(rank) : rankKey();
    return give()
      ? t`Give the rank ${name} to ${userId().trim()}. Reason: ${reason().trim()}`
      : t`Take the rank ${name} from ${userId().trim()}. Reason: ${reason().trim()}`;
  };

  async function confirm(code: string) {
    const ok =
      confirming() === "identity"
        ? await change.run(code, () =>
            props.api.identityCheck(
              idUser().trim(),
              idChecked(),
              idReason().trim(),
            ),
          )
        : await change.run(code, () =>
            props.api.setRank(
              userId().trim(),
              rankKey(),
              give(),
              reason().trim(),
            ),
          );
    if (ok) {
      setDone(summary());
      setConfirming(undefined);
      setReason("");
      setIdReason("");
      refetch();
    }
  }

  return (
    <>
      <Card>
        <h2>
          <Trans>The rank ladder</Trans>
        </h2>
        <p>
          <Trans>
            Every department has its ranks from trial to head; everyone answers
            to Leadership, the owners and the founder. Open ranks can be applied
            for. Appointed ranks are given by the leads only, to adults whose
            identity was checked. Billing stays the founder's alone.
          </Trans>
        </p>
        <Show when={feed.error}>
          <ErrorLine>
            <Trans>The ladder could not be loaded.</Trans>
          </ErrorLine>
        </Show>
        <For each={byDepartment()}>
          {(group) => (
            <Department>
              <h3>{departmentName(group.dept)}</h3>
              <Ladder>
                <For each={group.ranks}>
                  {(rank) => (
                    <li data-off={rank.assignable ? undefined : ""}>
                      <RankPill rank={rank} />
                      <Tags>
                        <span>
                          {rank.class === "appointed" ? (
                            <Trans>Appointed</Trans>
                          ) : (
                            <Trans>Open to apply</Trans>
                          )}
                        </span>
                        <Show when={rank.adult || rank.class === "appointed"}>
                          <span>18+</span>
                        </Show>
                        <Show when={!rank.assignable}>
                          <span>
                            <Trans>Off</Trans>
                          </span>
                        </Show>
                      </Tags>
                    </li>
                  )}
                </For>
              </Ladder>
            </Department>
          )}
        </For>
      </Card>

      <Card>
        <h2>
          <Trans>Team members</Trans>
        </h2>
        <Show
          when={(feed()?.members.length ?? 0) > 0}
          fallback={
            <p>
              <Trans>No one holds a team rank yet.</Trans>
            </p>
          }
        >
          <Members>
            <For each={feed()!.members}>
              {(member) => (
                <li data-inactive={member.active ? undefined : ""}>
                  <code dir="ltr">{member.user}</code>
                  <Show when={feed()!.owners.includes(member.user)}>
                    <span>
                      <Trans>Owner</Trans>
                    </span>
                  </Show>
                  <For each={member.ranks}>
                    {(key) => (
                      <Show when={rankOf(key)}>
                        {(rank) => <RankPill rank={rank()} />}
                      </Show>
                    )}
                  </For>
                </li>
              )}
            </For>
          </Members>
        </Show>
      </Card>

      <Show when={leads()}>
        <Card>
          <h2>
            <Trans>Give or take a rank</Trans>
          </h2>
          <p>
            <Trans>
              The server checks every rule again: two-factor authentication,
              age, identity and time on the team.
            </Trans>
          </p>
          <Field>
            <span>
              <Trans>User ID</Trans>
            </span>
            <input
              dir="ltr"
              data-testid="admin-rank-user"
              value={userId()}
              onInput={(e) => setUserId(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>Rank</Trans>
            </span>
            <select
              data-testid="admin-rank-key"
              value={rankKey()}
              onChange={(e) => setRankKey(e.currentTarget.value)}
            >
              <option value="">{t`Choose a rank`}</option>
              <For each={byDepartment()}>
                {(group) => (
                  <optgroup label={departmentName(group.dept)}>
                    <For each={group.ranks}>
                      {(rank) => (
                        <option value={rank.key} disabled={!rank.assignable}>
                          {rankName(rank)}
                        </option>
                      )}
                    </For>
                  </optgroup>
                )}
              </For>
            </select>
          </Field>
          <Choice>
            <label>
              <input
                type="radio"
                checked={give()}
                onChange={() => setGive(true)}
              />
              <Trans>Give</Trans>
            </label>
            <label>
              <input
                type="radio"
                checked={!give()}
                onChange={() => setGive(false)}
              />
              <Trans>Take</Trans>
            </label>
          </Choice>
          <Field>
            <span>
              <Trans>Reason (kept in the audit log)</Trans>
            </span>
            <textarea
              maxLength={500}
              rows={2}
              value={reason()}
              onInput={(e) => setReason(e.currentTarget.value)}
            />
          </Field>
          <Actions>
            <button
              type="button"
              data-primary
              data-testid="admin-rank-go"
              disabled={!rankReady()}
              onClick={() => {
                change.setError(undefined);
                setConfirming("rank");
              }}
            >
              <Trans>Continue</Trans>
            </button>
          </Actions>
        </Card>

        <Card>
          <h2>
            <Trans>Identity check</Trans>
          </h2>
          <p>
            <Trans>
              Mark a team member as checked once you have seen they are a real
              adult. Appointed ranks need it. You can't check yourself.
            </Trans>
          </p>
          <Field>
            <span>
              <Trans>User ID</Trans>
            </span>
            <input
              dir="ltr"
              value={idUser()}
              onInput={(e) => setIdUser(e.currentTarget.value)}
            />
          </Field>
          <Choice>
            <label>
              <input
                type="radio"
                checked={idChecked()}
                onChange={() => setIdChecked(true)}
              />
              <Trans>Checked</Trans>
            </label>
            <label>
              <input
                type="radio"
                checked={!idChecked()}
                onChange={() => setIdChecked(false)}
              />
              <Trans>Remove the check</Trans>
            </label>
          </Choice>
          <Field>
            <span>
              <Trans>Reason (kept in the audit log)</Trans>
            </span>
            <textarea
              maxLength={500}
              rows={2}
              value={idReason()}
              onInput={(e) => setIdReason(e.currentTarget.value)}
            />
          </Field>
          <Actions>
            <button
              type="button"
              data-primary
              disabled={!idReady()}
              onClick={() => {
                change.setError(undefined);
                setConfirming("identity");
              }}
            >
              <Trans>Continue</Trans>
            </button>
          </Actions>
        </Card>
      </Show>

      <Show when={done()}>
        <Done role="status">
          <Trans>Done: {done()}</Trans>
        </Done>
      </Show>

      <Show when={confirming()}>
        <ConfirmChange
          title={confirming() === "identity" ? t`Identity check` : t`Team rank`}
          summary={summary()}
          busy={change.busy()}
          error={change.error()}
          onConfirm={(code) => void confirm(code)}
          onCancel={() => setConfirming(undefined)}
        />
      </Show>
    </>
  );
}

/** Settings: who the panel opens for (the owner and the founder only) */
export function GateSection(props: SectionProps) {
  const { t } = useLingui();
  const [gate, { refetch }] = createResource(() =>
    props.api.gate().catch((error) => {
      if (sessionEnded(error)) props.onEnded();
      throw error;
    }),
  );
  const [level, setLevel] = createSignal<number>();
  const [departments, setDepartments] = createSignal<string[]>();
  const [reason, setReason] = createSignal("");
  const [confirming, setConfirming] = createSignal(false);
  const [done, setDone] = createSignal(false);
  const change = useChange(props);

  const currentLevel = () => level() ?? gate()?.open_level ?? 0;
  const currentDepartments = () => departments() ?? gate()?.departments ?? [];

  const levelName = (value: number) =>
    [
      t`Closed: the owners and the founder only`,
      t`Leadership`,
      t`Heads and above`,
      t`Seniors and above`,
      t`Members and above`,
      t`Everyone on the team, trials too`,
    ][value] ?? String(value);

  const summary = () => {
    const depts = currentDepartments();
    return t`Open the panel to: ${levelName(currentLevel())}. Departments: ${
      depts.length ? depts.join(", ") : t`all`
    }. Reason: ${reason().trim()}`;
  };

  async function confirm(code: string) {
    const g = gate();
    if (!g) return;
    const ok = await change.run(code, () =>
      props.api.setGate(
        currentLevel(),
        currentDepartments(),
        g.version,
        reason().trim(),
      ),
    );
    if (ok) {
      setConfirming(false);
      setDone(true);
      setReason("");
      setLevel(undefined);
      setDepartments(undefined);
      refetch();
    }
  }

  return (
    <Show
      when={gate()}
      fallback={
        <Show
          when={gate.error}
          fallback={
            <p>
              <Trans>Loading…</Trans>
            </p>
          }
        >
          <ErrorLine>
            <Trans>The panel settings could not be loaded.</Trans>
          </ErrorLine>
        </Show>
      }
    >
      {(g) => (
        <Card data-testid="admin-gate">
          <h2>
            <Trans>Who may enter the panel</Trans>
          </h2>
          <p>
            <Trans>
              The owners and the founder always may. Opening it to a level lets
              in that rank level and everyone above it; Leadership is never held
              back by the department choice. Closing it signs everyone else out
              at once.
            </Trans>
          </p>
          <Field>
            <span>
              <Trans>Open to</Trans>
            </span>
            <select
              data-testid="admin-gate-level"
              value={String(currentLevel())}
              onChange={(e) => setLevel(Number(e.currentTarget.value))}
            >
              <For each={[0, 1, 2, 3, 4, 5]}>
                {(value) => <option value={value}>{levelName(value)}</option>}
              </For>
            </select>
          </Field>
          <Show when={currentLevel() > 1}>
            <Department>
              <span>
                <Trans>Departments (none chosen means all)</Trans>
              </span>
              <Choice>
                <For each={g().known_departments}>
                  {(dept) => (
                    <label>
                      <input
                        type="checkbox"
                        checked={currentDepartments().includes(dept)}
                        onChange={(e) =>
                          setDepartments(
                            e.currentTarget.checked
                              ? [...currentDepartments(), dept]
                              : currentDepartments().filter((d) => d !== dept),
                          )
                        }
                      />
                      {dept}
                    </label>
                  )}
                </For>
              </Choice>
            </Department>
          </Show>
          <Field>
            <span>
              <Trans>Reason (kept in the audit log)</Trans>
            </span>
            <textarea
              maxLength={500}
              rows={2}
              value={reason()}
              onInput={(e) => setReason(e.currentTarget.value)}
            />
          </Field>
          <Show when={done()}>
            <Done role="status">
              <Trans>Saved.</Trans>
            </Done>
          </Show>
          <Actions>
            <button
              type="button"
              data-primary
              data-testid="admin-gate-go"
              disabled={reason().trim().length === 0 || reason().length > 500}
              onClick={() => {
                change.setError(undefined);
                setDone(false);
                setConfirming(true);
              }}
            >
              <Trans>Continue</Trans>
            </button>
          </Actions>
          <Show when={confirming()}>
            <ConfirmChange
              title={t`Panel access`}
              summary={summary()}
              busy={change.busy()}
              error={change.error()}
              onConfirm={(code) => void confirm(code)}
              onCancel={() => setConfirming(false)}
            />
          </Show>
        </Card>
      )}
    </Show>
  );
}

const Tiles = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
    gap: "12px",
  },
});

const Tile = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "16px",
    borderRadius: "14px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    "& span": { fontSize: "13px", color: "var(--z-fg-secondary)" },
    "& strong": {
      fontSize: "24px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Department = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Ladder = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& li": { display: "flex", alignItems: "center", gap: "10px" },
    "& li[data-off]": { opacity: 0.55 },
  },
});

const Tags = styled("span", {
  base: {
    display: "inline-flex",
    gap: "6px",
    "& span": {
      fontSize: "11px",
      padding: "2px 8px",
      borderRadius: "999px",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-secondary)",
    },
  },
});

const Members = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& li": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "8px",
    },
    "& li[data-inactive]": { opacity: 0.55 },
    "& code": { fontSize: "12px", color: "var(--z-fg-secondary)" },
  },
});

const Choice = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    "& label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      cursor: "pointer",
    },
  },
});

const Done = styled("p", {
  base: { color: "var(--z-success) !important", fontWeight: 600 },
});

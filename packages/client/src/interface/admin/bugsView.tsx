import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import {
  type SectionProps,
  type Tone,
  ActionButton,
  Buttons,
  Filters,
  Loaded,
  Muted,
  Rows,
  Stack,
  Status,
  Tabs,
  Thread,
  can,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { Ago, Box, Columns, CopyId, Facts, Page } from "./page";
import { Field } from "./parts";
import { EntityLink } from "./serverMore";
import {
  type BugAction,
  type BugReport,
  type BugStatus,
  BUG_STATUSES,
} from "./staffApi";

const SEVERITIES = ["low", "medium", "high", "critical"] as const;
const CLOSED: BugStatus[] = ["Fixed", "Duplicate", "NotABug"];

function useBugWords() {
  const { t } = useLingui();
  const status = (value: string) =>
    ({
      Open: t`New`,
      Triaged: t`Triaged`,
      NeedsInfo: t`Needs more information`,
      Confirmed: t`Confirmed`,
      Fixed: t`Fixed`,
      Duplicate: t`Duplicate`,
      NotABug: t`Not a bug`,
    })[value] ?? value;
  const action = (value: BugAction) =>
    ({
      triage: t`Triage`,
      need_info: t`Ask for more information`,
      confirm: t`Confirm`,
      fix: t`Mark as fixed`,
      duplicate: t`Mark as duplicate`,
      not_a_bug: t`Not a bug`,
      reopen: t`Reopen`,
    })[value];
  const severity = (value: string | null | undefined) =>
    value
      ? ((
          {
            low: t`Low`,
            medium: t`Medium`,
            high: t`High`,
            critical: t`Critical`,
          } as Record<string, string>
        )[value] ?? value)
      : undefined;
  const kind = (value: string) =>
    ({
      Bug: t`Bug`,
      Security: t`Security`,
      Feedback: t`Feedback`,
    })[value] ?? value;
  return { status, action, severity, kind };
}

const toneOfBug = (status: string): Tone =>
  status === "Open"
    ? "warn"
    : status === "NeedsInfo" || status === "Triaged"
      ? "info"
      : status === "Confirmed" || status === "Fixed"
        ? "good"
        : "neutral";

/**
 * Bug reports (`platform.support.read`) and the private security reports
 * (`platform.security.read`): read them, and with `support.manage` or
 * `security.respond` decide what they are. Confirming or fixing one gives
 * the reporter the Bug Hunter badge on the server's side.
 */
export function BugsSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const words = useBugWords();
  const support = () => can(props, "platform.support.read");
  const security = () => can(props, "platform.security.read");
  const [tab, setTab] = createSignal<"bugs" | "security">(
    support() ? "bugs" : "security",
  );
  const [all, setAll] = createSignal(false);
  const [list] = useLoad(
    props,
    () => ({ security: tab() === "security", all: all() }),
    (s) => staff.bugs(s.security, s.all ? BUG_STATUSES.join(",") : undefined),
  );
  // the open report is in the address: /admin/bugs/<id>
  const openId = () => props.path?.[0];
  const open = (id?: string) => props.go?.(id ? `bugs/${id}` : "bugs");

  return (
    <Stack data-testid="admin-bugs">
      <Show when={!openId()}>
        <Show when={support() && security()}>
          <Tabs
            value={tab()}
            onChange={(value) => setTab(() => value)}
            tabs={[
              { id: "bugs", label: t`Bugs and feedback` },
              { id: "security", label: t`Security reports` },
            ]}
          />
        </Show>
        <Filters>
          <label>
            <input
              type="checkbox"
              checked={all()}
              onChange={(e) => setAll(e.currentTarget.checked)}
            />{" "}
            <Trans>Show decided reports too</Trans>
          </label>
        </Filters>
        <Loaded data={list}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No reports here.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li>
                      <button
                        type="button"
                        data-testid="admin-bug-row"
                        onClick={() => open(row.report._id)}
                      >
                        <span class="grow">
                          <strong>
                            <bdi>{row.report.title}</bdi>
                          </strong>
                          <br />
                          <small>
                            {words.kind(row.report.kind)} ·{" "}
                            <bdi>
                              {row.author?.username ?? row.report.author_id}
                            </bdi>{" "}
                            · <Ago ms={row.report.created_at} />
                          </small>
                        </span>
                        <Show when={words.severity(row.report.severity)}>
                          {(s) => <Status tone="warn">{s()}</Status>}
                        </Show>
                        <Status tone={toneOfBug(row.report.status)}>
                          {words.status(row.report.status)}
                        </Status>
                      </button>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
      </Show>
      <Show when={openId()}>
        {(id) => <BugPage {...props} bugId={id()} onBack={() => open()} />}
      </Show>
    </Stack>
  );
}

function BugPage(props: SectionProps & { bugId: string; onBack: () => void }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const words = useBugWords();
  const actions = useActions(props);
  const [detail, reload] = useLoad(
    props,
    () => props.bugId,
    (id) => staff.bug(id),
  );
  const [note, setNote] = createSignal("");
  const [severity, setSeverity] = createSignal("");
  const [duplicateOf, setDuplicateOf] = createSignal("");

  const manages = (report: BugReport) =>
    report.kind === "Security"
      ? can(props, "platform.security.respond")
      : can(props, "platform.support.manage");

  const moves = (report: BugReport): BugAction[] =>
    CLOSED.includes(report.status)
      ? ["reopen"]
      : (
          [
            "triage",
            "need_info",
            "confirm",
            "fix",
            "duplicate",
            "not_a_bug",
          ] as BugAction[]
        ).filter(
          (a) =>
            !(
              (a === "triage" && report.status === "Triaged") ||
              (a === "need_info" && report.status === "NeedsInfo") ||
              (a === "confirm" && report.status === "Confirmed")
            ),
        );

  function review(report: BugReport, action: BugAction, duplicates: string[]) {
    setNote("");
    setSeverity(report.severity ?? "");
    setDuplicateOf(duplicates[0] ?? "");
    actions.ask({
      title: words.action(action),
      summary: `${report.title}: ${words.status(report.status)} → ${words.action(action)}`,
      fields: () => (
        <>
          <Show when={action === "triage" || action === "confirm"}>
            <Field>
              <span>
                <Trans>Severity</Trans>
              </span>
              <FloatingSelect
                value={severity()}
                onChange={(e) => setSeverity(e.currentTarget.value)}
              >
                <MenuItem value="">{t`Not set`}</MenuItem>
                <For each={SEVERITIES}>
                  {(s) => <MenuItem value={s}>{words.severity(s)}</MenuItem>}
                </For>
              </FloatingSelect>
            </Field>
          </Show>
          <Show when={action === "duplicate"}>
            <Field>
              <span>
                <Trans>The report it repeats (id)</Trans>
              </span>
              <input
                dir="ltr"
                maxLength={64}
                data-testid="admin-bug-duplicate"
                value={duplicateOf()}
                onInput={(e) => setDuplicateOf(e.currentTarget.value)}
              />
            </Field>
          </Show>
          <Field>
            <span>
              {action === "need_info"
                ? t`What the reporter should send (they read this)`
                : t`A note for the reporter (optional)`}
            </span>
            <textarea
              dir="auto"
              rows={3}
              maxLength={1000}
              data-testid="admin-bug-note"
              value={note()}
              onInput={(e) => setNote(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () =>
        (action !== "need_info" || note().trim().length > 0) &&
        (action !== "duplicate" || duplicateOf().trim().length > 0),
      run: () =>
        staff.reviewBug(
          report._id,
          action,
          report.updated_at,
          note().trim(),
          severity(),
          action === "duplicate" ? duplicateOf().trim() : undefined,
        ),
      done: reload,
    });
  }

  return (
    <Loaded data={detail}>
      {(d) => (
        <Page
          testid="admin-bug"
          back={{ label: t`Bug reports`, onClick: props.onBack }}
          title={<bdi>{d.report.title}</bdi>}
          subtitle={
            <>
              <Status tone={toneOfBug(d.report.status)}>
                {words.status(d.report.status)}
              </Status>
              <span>{words.kind(d.report.kind)}</span>
              <CopyId id={d.report._id} />
            </>
          }
        >
          <actions.Done />
          <Columns>
            <div>
              <Box title={t`What happened`}>
                <Text>{d.report.description}</Text>
              </Box>
              <Show when={d.report.steps}>
                <Box title={t`Steps to see it`}>
                  <Text>{d.report.steps}</Text>
                </Box>
              </Show>
              <Show when={d.report.expected || d.report.actual}>
                <Box title={t`Expected and actual`}>
                  <Facts
                    rows={[
                      [t`Expected`, d.report.expected],
                      [t`Actual`, d.report.actual],
                    ]}
                  />
                </Box>
              </Show>
              <Show when={d.report.history?.length}>
                <Box title={t`History`}>
                  <Thread>
                    <For each={d.report.history}>
                      {(entry) => (
                        <li>
                          <header>
                            <strong>{words.status(entry.status)}</strong>
                            <Ago ms={entry.created_at} />
                            <bdi>{entry.actor_id}</bdi>
                          </header>
                          {entry.note}
                        </li>
                      )}
                    </For>
                  </Thread>
                </Box>
              </Show>
            </div>
            <div>
              <Box title={t`The report`}>
                <Facts
                  rows={[
                    [
                      t`Reported by`,
                      <EntityLink
                        to={`users/${d.report.author_id}`}
                        go={props.go}
                      >
                        {d.author
                          ? `${d.author.username}#${d.author.discriminator}`
                          : d.report.author_id}
                      </EntityLink>,
                    ],
                    [t`Severity`, words.severity(d.report.severity)],
                    [t`Platform`, d.report.platform],
                    [t`Device`, d.report.device],
                    [t`App version`, d.report.app_version],
                    [t`Beta feature`, d.report.feature],
                    [
                      t`Duplicate of`,
                      d.report.duplicate_of ? (
                        <EntityLink
                          to={`bugs/${d.report.duplicate_of}`}
                          go={props.go}
                        >
                          {d.report.duplicate_of}
                        </EntityLink>
                      ) : undefined,
                    ],
                    [t`Reported`, <Ago ms={d.report.created_at} />],
                    [t`Changed`, <Ago ms={d.report.updated_at} />],
                  ]}
                />
              </Box>
              <Show when={d.possible_duplicates.length}>
                <Box title={t`Maybe the same as`}>
                  <Rows>
                    <For each={d.possible_duplicates}>
                      {(other) => (
                        <li>
                          <div>
                            <EntityLink to={`bugs/${other}`} go={props.go}>
                              {other}
                            </EntityLink>
                          </div>
                        </li>
                      )}
                    </For>
                  </Rows>
                </Box>
              </Show>
              <Show when={manages(d.report)}>
                <Box title={t`Decide`} testid="admin-bug-review">
                  <Buttons>
                    <For each={moves(d.report)}>
                      {(action) => (
                        <ActionButton
                          testid={`admin-bug-${action}`}
                          primary={action === "confirm"}
                          danger={action === "not_a_bug"}
                          onClick={() =>
                            review(d.report, action, d.possible_duplicates)
                          }
                        >
                          {words.action(action)}
                        </ActionButton>
                      )}
                    </For>
                  </Buttons>
                </Box>
              </Show>
            </div>
          </Columns>
          <actions.Dialog />
        </Page>
      )}
    </Loaded>
  );
}

/** Text the reporter wrote, in its own direction */
function Text(props: { children: string | null | undefined }) {
  return (
    <p
      dir="auto"
      style={{ "white-space": "pre-wrap", "unicode-bidi": "plaintext" }}
    >
      {props.children}
    </p>
  );
}

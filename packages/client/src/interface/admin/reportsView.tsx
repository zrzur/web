import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import {
  type SectionProps,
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
import { toneOf, useLabels } from "./labels";
import { Ago, Box, Columns, CopyId, Facts, Page } from "./page";
import { Field } from "./parts";
import { EntityLink } from "./serverMore";
import { PersonPicker } from "./serverParts";
import {
  type SafetyActionKind,
  type SafetyAppeal,
  type SafetyCase,
  type SafetyCategory,
  type SafetyLogEntry,
  type SafetyPriority,
  type SafetyStatus,
  type UserRow,
  type WordCategory,
  WORD_CATEGORIES,
} from "./staffApi";
import { CategoryField } from "./usersView";

/** Keeps an ID (and the colon after it) in place inside Arabic text */
const isolate = (text: string) => `\u2068${text}\u2069`;

/** "From → to" pointing the way the text reads (left in Arabic) */
const arrow = () => (document.documentElement.dir === "rtl" ? "←" : "→");

const PRIORITIES: SafetyPriority[] = ["Low", "Normal", "High", "Urgent"];
const OPEN = "Submitted,Queued,UnderReview,MoreInfoRequired,Escalated";
const DECIDED =
  "ActionTaken,NoViolation,Duplicate,Closed,Appealed,AppealResolved";

/** Where a case may go next (the server's own table) */
/** The page of the panel that shows what a report is about */
const TARGET_PAGE: Record<string, string | undefined> = {
  User: "users",
  Server: "servers",
  Bot: "bots",
  Application: "bots",
};

const MOVES: Partial<Record<SafetyStatus, SafetyStatus[]>> = {
  Submitted: ["UnderReview", "Queued", "Escalated", "NoViolation"],
  Queued: ["UnderReview", "Escalated", "NoViolation"],
  UnderReview: ["Queued", "MoreInfoRequired", "Escalated", "NoViolation"],
  MoreInfoRequired: ["UnderReview", "Escalated", "NoViolation", "Closed"],
  Escalated: ["UnderReview", "NoViolation"],
  ActionTaken: ["Closed"],
  NoViolation: ["Closed", "UnderReview"],
  Duplicate: ["Closed", "UnderReview"],
  AppealResolved: ["Closed"],
  Closed: ["UnderReview"],
};

/** Decisions that can be taken on a case, by what it is about */
function kindsFor(target: string): SafetyActionKind[] {
  switch (target) {
    case "Message":
      return ["RemoveMessage", "Warning", "SuspendAccount", "BanAccount"];
    case "Bot":
      return ["DisableBot", "Warning", "SuspendAccount", "BanAccount"];
    case "CommunityItem":
      return ["SuspendCommunityItem", "SuspendCreator", "Warning"];
    case "DiscoverServer":
    case "DiscoverBot":
      return ["RemoveDiscoverListing", "Warning"];
    default:
      return ["Warning", "SuspendAccount", "BanAccount"];
  }
}

type Tab = "open" | "mine" | "decided" | "appeals" | "words";

/** Reports and safety: cases, appeals and the word list */
export function ReportsSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<Tab>("open");
  return (
    <Show
      when={props.path?.[0]}
      fallback={
        <Stack data-testid="admin-reports">
          <Tabs
            value={tab()}
            onChange={(value) => setTab(() => value)}
            tabs={[
              { id: "open", label: t`Open cases` },
              { id: "mine", label: t`Mine` },
              { id: "decided", label: t`Decided` },
              { id: "appeals", label: t`Appeals` },
              { id: "words", label: t`Blocked words` },
            ]}
          />
          <Switch>
            <Match when={tab() === "appeals"}>
              <Appeals {...props} />
            </Match>
            <Match when={tab() === "words"}>
              <Words {...props} />
            </Match>
            <Match when={true}>
              <Cases {...props} tab={tab() as "open" | "mine" | "decided"} />
            </Match>
          </Switch>
        </Stack>
      }
    >
      {(caseId) => <CasePage {...props} caseId={caseId()} />}
    </Show>
  );
}

function Cases(props: SectionProps & { tab: "open" | "mine" | "decided" }) {
  const staff = useStaff(props);
  const L = useLabels();
  const [oldest, setOldest] = createSignal(true);
  const [list] = useLoad(
    props,
    () => ({ tab: props.tab, oldest: oldest() }),
    (s) =>
      staff.cases({
        status:
          s.tab === "decided" ? DECIDED : s.tab === "open" ? OPEN : undefined,
        assignee: s.tab === "mine" ? "me" : undefined,
        oldest: s.oldest,
      }),
  );

  return (
    <Stack>
      <Filters>
        <label>
          <input
            type="checkbox"
            checked={oldest()}
            onChange={(e) => setOldest(e.currentTarget.checked)}
          />{" "}
          <Trans>Oldest first</Trans>
        </label>
      </Filters>
      <Loaded data={list}>
        {(page) => (
          <Show
            when={page.cases.length}
            fallback={
              <Muted>
                <Trans>No cases here.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={page.cases}>
                {(c) => (
                  <li>
                    <button
                      type="button"
                      data-testid="admin-case-row"
                      onClick={() => props.go?.(`reports/${c._id}`)}
                    >
                      <span class="grow">
                        <strong>{c.reference}</strong> ·{" "}
                        {L.category(c.category)}
                        <br />
                        <small>
                          {L.targetKind(c.target.kind)} ·{" "}
                          <Ago ms={c.created_at} />
                        </small>
                      </span>
                      <Show
                        when={c.priority === "High" || c.priority === "Urgent"}
                      >
                        <Status tone={c.priority === "Urgent" ? "bad" : "warn"}>
                          {L.priority(c.priority)}
                        </Status>
                      </Show>
                      <Status tone={toneOf(c.status)}>
                        {L.caseStatus(c.status)}
                      </Status>
                    </button>
                  </li>
                )}
              </For>
            </Rows>
          </Show>
        )}
      </Loaded>
    </Stack>
  );
}

/** One case: what it is about, its evidence, decisions and history */
function CasePage(props: SectionProps & { caseId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const resolve = () => can(props, "platform.reports.resolve");

  /**
   * The history as shown: every opening of the evidence is recorded, but
   * one person's views in a row read as one line with a count
   */
  const history = (log: SafetyLogEntry[]) => {
    const rows: { entry: SafetyLogEntry; count: number }[] = [];
    for (const entry of log) {
      const last = rows[rows.length - 1];
      if (
        last &&
        entry.event === "EvidenceViewed" &&
        last.entry.event === "EvidenceViewed" &&
        last.entry.actor_id === entry.actor_id
      ) {
        last.count++;
      } else {
        rows.push({ entry, count: 1 });
      }
    }
    return rows;
  };

  /** What changed in one history entry, in words for its kind of event */
  const change = (entry: SafetyLogEntry) => {
    switch (entry.event) {
      case "Created":
        // a new case has no status before it
        return L.caseStatus(entry.to);
      case "Status":
        return `${L.caseStatus(entry.from)} ${arrow()} ${L.caseStatus(entry.to)}`;
      case "Priority":
        return `${L.priority(entry.from)} ${arrow()} ${L.priority(entry.to)}`;
      case "LegalHold":
        return entry.to === "true" ? t`On` : t`Off`;
      default:
        // an id: who the case went to, the case it repeats
        return entry.to ?? "";
    }
  };

  const [details, refresh] = useLoad(
    props,
    () => props.caseId,
    (id) => staff.caseDetails(id),
  );

  const [publicNote, setPublicNote] = createSignal("");
  const [kind, setKind] = createSignal<SafetyActionKind>("Warning");
  const [category, setCategory] = createSignal<SafetyCategory>("Other");
  const [publicReason, setPublicReason] = createSignal("");
  const [days, setDays] = createSignal(7);
  const [note, setNote] = createSignal("");
  const [assignee, setAssignee] = createSignal<UserRow>();
  const [priority, setPriority] = createSignal<SafetyPriority>("Normal");
  const [duplicate, setDuplicate] = createSignal("");

  function move(c: SafetyCase, to: SafetyStatus) {
    setPublicNote("");
    actions.ask({
      title: t`Change the case`,
      summary: `${isolate(c.reference)}: ${L.caseStatus(c.status)} ${arrow()} ${L.caseStatus(to)}`,
      fields: () => (
        <Show when={to === "MoreInfoRequired" || to === "NoViolation"}>
          <Field>
            <span>
              {to === "MoreInfoRequired"
                ? t`What the reporter should send (they read this)`
                : t`A note for the reporter (optional)`}
            </span>
            <textarea
              rows={3}
              maxLength={500}
              value={publicNote()}
              onInput={(e) => setPublicNote(e.currentTarget.value)}
            />
          </Field>
        </Show>
      ),
      fieldsReady: () => to !== "MoreInfoRequired" || !!publicNote().trim(),
      reason: "optional",
      run: (reason) =>
        staff.caseStatus(c._id, {
          status: to,
          public_note: publicNote().trim() || undefined,
          note: reason || undefined,
          version: c.version,
        }),
      done: refresh,
    });
  }

  function takeAction(c: SafetyCase) {
    const kinds = kindsFor(c.target.kind);
    setKind(kinds[0]);
    setCategory(c.category);
    setPublicReason("");
    setDays(7);
    actions.ask({
      title: t`Take a decision`,
      summary: t`Decide on ${isolate(c.reference)}`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Decision</Trans>
            </span>
            <FloatingSelect
              data-testid="admin-action-kind"
              value={kind()}
              onChange={(e) =>
                setKind(e.currentTarget.value as SafetyActionKind)
              }
            >
              <For each={kinds}>
                {(k) => <MenuItem value={k}>{L.actionKind(k)}</MenuItem>}
              </For>
            </FloatingSelect>
          </Field>
          <CategoryField value={category()} onChange={setCategory} />
          <Show when={kind() === "SuspendAccount"}>
            <Field>
              <span>
                <Trans>For how many days (1 to 365)</Trans>
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={days()}
                onInput={(e) => setDays(Number(e.currentTarget.value))}
              />
            </Field>
          </Show>
          <Field>
            <span>
              <Trans>Reason the person reads</Trans>
            </span>
            <textarea
              data-testid="admin-public-reason"
              rows={3}
              maxLength={500}
              value={publicReason()}
              onInput={(e) => setPublicReason(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () =>
        publicReason().trim().length >= 3 &&
        (kind() !== "SuspendAccount" || (days() >= 1 && days() <= 365)),
      reason: "optional",
      run: (reason) =>
        staff.caseAction(c._id, {
          kind: kind(),
          category: category(),
          public_reason: publicReason().trim(),
          internal_note: reason || undefined,
          duration_days: kind() === "SuspendAccount" ? days() : undefined,
          version: c.version,
        }),
      done: refresh,
    });
  }

  function addNote(c: SafetyCase) {
    const text = note().trim();
    actions.ask({
      title: t`Add a note to the case`,
      summary: text.length > 80 ? `${text.slice(0, 80)}…` : text,
      run: () => staff.caseNote(c._id, text),
      done: () => {
        setNote("");
        refresh();
      },
    });
  }

  function assign(c: SafetyCase) {
    setAssignee(undefined);
    actions.ask({
      title: t`Hand the case to someone`,
      summary: t`${isolate(c.reference)}: who handles it from now on`,
      fields: () => (
        <Field as="div">
          <span>
            <Trans>Team member</Trans>
          </span>
          <PersonPicker
            api={props.api}
            onEnded={props.onEnded}
            picked={assignee()}
            onPick={setAssignee}
            testid="admin-case-assignee"
          />
        </Field>
      ),
      fieldsReady: () => !!assignee(),
      run: () =>
        staff.editCase(c._id, {
          assignee_id: assignee()!.id,
          version: c.version,
        }),
      done: refresh,
    });
  }

  function unassign(c: SafetyCase) {
    actions.ask({
      title: t`Take the case back`,
      summary: t`${isolate(c.reference)}: nobody handles it until someone takes it`,
      run: () => staff.editCase(c._id, { assignee_id: "", version: c.version }),
      done: refresh,
    });
  }

  function reprioritise(c: SafetyCase) {
    setPriority(c.priority);
    actions.ask({
      title: t`Change the priority`,
      summary: t`${isolate(c.reference)}: now ${L.priority(c.priority)}`,
      fields: () => (
        <Field>
          <span>
            <Trans>Priority</Trans>
          </span>
          <FloatingSelect
            data-testid="admin-case-priority"
            value={priority()}
            onChange={(e) =>
              setPriority(e.currentTarget.value as SafetyPriority)
            }
          >
            <For each={PRIORITIES}>
              {(p) => <MenuItem value={p}>{L.priority(p)}</MenuItem>}
            </For>
          </FloatingSelect>
        </Field>
      ),
      fieldsReady: () => priority() !== c.priority,
      run: () =>
        staff.editCase(c._id, { priority: priority(), version: c.version }),
      done: refresh,
    });
  }

  function markDuplicate(c: SafetyCase, related: SafetyCase[]) {
    setDuplicate(related[0]?._id ?? "");
    actions.ask({
      title: t`Mark as a duplicate`,
      summary: t`${isolate(c.reference)} repeats another case and is closed with it`,
      fields: () => (
        <Field>
          <span>
            <Trans>The case it repeats (id)</Trans>
          </span>
          <input
            dir="ltr"
            maxLength={64}
            data-testid="admin-case-duplicate"
            value={duplicate()}
            onInput={(e) => setDuplicate(e.currentTarget.value.trim())}
          />
        </Field>
      ),
      fieldsReady: () => !!duplicate() && duplicate() !== c._id,
      run: () =>
        staff.editCase(c._id, {
          duplicate_of: duplicate(),
          version: c.version,
        }),
      done: refresh,
    });
  }

  function hold(c: SafetyCase) {
    actions.ask({
      title: c.legal_hold ? t`End the legal hold` : t`Put on legal hold`,
      summary: c.legal_hold
        ? t`${isolate(c.reference)}: its evidence may be deleted on the usual schedule again`
        : t`${isolate(c.reference)}: its evidence is kept until the hold ends`,
      run: () =>
        staff.editCase(c._id, {
          legal_hold: !c.legal_hold,
          version: c.version,
        }),
      done: refresh,
    });
  }

  return (
    <Loaded data={details}>
      {(d) => (
        <Page
          testid="admin-case"
          back={{
            label: t`Reports and safety`,
            onClick: () => props.go?.("reports"),
          }}
          title={d.case.reference}
          subtitle={
            <>
              <Status tone={toneOf(d.case.status)}>
                {L.caseStatus(d.case.status)}
              </Status>
              <Show when={d.case.priority !== "Normal"}>
                <Status
                  tone={
                    d.case.priority === "Urgent"
                      ? "bad"
                      : d.case.priority === "High"
                        ? "warn"
                        : "neutral"
                  }
                >
                  {L.priority(d.case.priority)}
                </Status>
              </Show>
              <span>{L.category(d.case.category)}</span>
              <CopyId id={d.case._id} />
            </>
          }
        >
          <actions.Done />
          <Columns>
            <div>
              <Box title={t`What was reported`}>
                <p
                  dir="auto"
                  style={{
                    "white-space": "pre-wrap",
                    "unicode-bidi": "plaintext",
                  }}
                >
                  {d.case.description}
                </p>
                <Show when={resolve()}>
                  <Buttons>
                    <For each={MOVES[d.case.status] ?? []}>
                      {(to) => (
                        <ActionButton
                          testid={`admin-case-move-${to}`}
                          danger={to === "Escalated"}
                          onClick={() => move(d.case, to)}
                        >
                          {L.caseStatus(to)}
                        </ActionButton>
                      )}
                    </For>
                    <Show
                      when={
                        ![
                          "NoViolation",
                          "Duplicate",
                          "Closed",
                          "AppealResolved",
                        ].includes(d.case.status)
                      }
                    >
                      <ActionButton
                        testid="admin-case-act"
                        danger
                        onClick={() => takeAction(d.case)}
                      >
                        <Trans>Take a decision</Trans>
                      </ActionButton>
                    </Show>
                  </Buttons>
                </Show>
              </Box>

              <Show when={d.evidence.length}>
                <Box title={t`Evidence`}>
                  <Thread>
                    <For each={d.evidence}>
                      {(e) => (
                        <li>
                          <header>
                            <strong>{L.targetKind(e.kind)}</strong>
                            <Ago ms={e.captured_at} />
                          </header>
                          {e.content ?? e.title ?? e.object_id}
                        </li>
                      )}
                    </For>
                  </Thread>
                </Box>
              </Show>

              <Show when={d.actions.length}>
                <Box title={t`Decisions`}>
                  <Rows>
                    <For each={d.actions}>
                      {(a) => (
                        <li>
                          <div>
                            <span class="grow">
                              <strong>{L.actionKind(a.kind)}</strong>
                              <br />
                              <small>
                                <Ago ms={a.created_at} /> · {a.public_reason}
                              </small>
                            </span>
                            <Show when={a.revoked}>
                              <Status>
                                <Trans>Undone</Trans>
                              </Status>
                            </Show>
                          </div>
                        </li>
                      )}
                    </For>
                  </Rows>
                </Box>
              </Show>

              <Box title={t`History`}>
                <Thread>
                  <For each={history(d.log)}>
                    {({ entry, count }) => (
                      <li>
                        <header>
                          <strong>
                            {L.caseEvent(entry.event)}
                            <Show when={count > 1}> ({t`${count} times`})</Show>
                          </strong>
                          <Ago ms={entry.created_at} />
                        </header>
                        <Show when={entry.from || entry.to}>
                          {change(entry)}{" "}
                        </Show>
                        {entry.text}
                      </li>
                    )}
                  </For>
                </Thread>
                <Show when={resolve()}>
                  <Field>
                    <span>
                      <Trans>A note for the team</Trans>
                    </span>
                    <textarea
                      data-testid="admin-case-note"
                      rows={2}
                      maxLength={2000}
                      value={note()}
                      onInput={(e) => setNote(e.currentTarget.value)}
                    />
                  </Field>
                  <Buttons>
                    <ActionButton
                      disabled={!note().trim()}
                      onClick={() => addNote(d.case)}
                    >
                      <Trans>Add the note</Trans>
                    </ActionButton>
                  </Buttons>
                </Show>
              </Box>
            </div>
            <div>
              <Box title={t`The case`}>
                <Facts
                  rows={[
                    [
                      t`About`,
                      <>
                        {L.targetKind(d.case.target.kind)}{" "}
                        <Show
                          when={TARGET_PAGE[d.case.target.kind]}
                          fallback={<bdi>{d.case.target.id}</bdi>}
                        >
                          {(page) => (
                            <EntityLink
                              to={`${page()}/${d.case.target.id}`}
                              go={props.go}
                              testid="admin-case-target"
                            >
                              {d.case.target.id}
                            </EntityLink>
                          )}
                        </Show>
                      </>,
                    ],
                    [
                      t`Responsible account`,
                      d.case.target_owner_id ? (
                        <EntityLink
                          to={`users/${d.case.target_owner_id}`}
                          go={props.go}
                        >
                          {d.case.target_owner_id}
                        </EntityLink>
                      ) : undefined,
                    ],
                    [
                      t`Server`,
                      d.case.server_id ? (
                        <EntityLink
                          to={`servers/${d.case.server_id}`}
                          go={props.go}
                        >
                          {d.case.server_id}
                        </EntityLink>
                      ) : undefined,
                    ],
                    [
                      t`Reported by`,
                      d.case.reporter_id?.length === 26 ? (
                        <EntityLink
                          to={`users/${d.case.reporter_id}`}
                          go={props.go}
                        >
                          {d.case.reporter_id}
                        </EntityLink>
                      ) : undefined,
                    ],
                    [t`Rule`, L.category(d.case.category)],
                    [t`Priority`, L.priority(d.case.priority)],
                    [t`Reporters`, d.distinct_reporters],
                    [
                      t`Handled by`,
                      d.case.assignee_id ? (
                        <EntityLink
                          to={`users/${d.case.assignee_id}`}
                          go={props.go}
                        >
                          {d.case.assignee_id}
                        </EntityLink>
                      ) : (
                        t`Nobody yet`
                      ),
                    ],
                    [
                      t`Duplicate of`,
                      d.case.duplicate_of ? (
                        <EntityLink
                          to={`reports/${d.case.duplicate_of}`}
                          go={props.go}
                        >
                          {d.case.duplicate_of}
                        </EntityLink>
                      ) : undefined,
                    ],
                    [t`Reported`, <Ago ms={d.case.created_at} />],
                    [
                      t`Legal hold`,
                      d.case.legal_hold ? (
                        <Status tone="bad">
                          <Trans>On</Trans>
                        </Status>
                      ) : undefined,
                    ],
                  ]}
                />
              </Box>
              <Show when={resolve()}>
                <Box title={t`Handle the case`} testid="admin-case-edit">
                  <Buttons>
                    <ActionButton
                      testid="admin-case-assign"
                      onClick={() => assign(d.case)}
                    >
                      <Trans>Hand to someone</Trans>
                    </ActionButton>
                    <Show when={d.case.assignee_id}>
                      <ActionButton onClick={() => unassign(d.case)}>
                        <Trans>Take back</Trans>
                      </ActionButton>
                    </Show>
                    <ActionButton
                      testid="admin-case-reprioritise"
                      onClick={() => reprioritise(d.case)}
                    >
                      <Trans>Priority</Trans>
                    </ActionButton>
                    <Show when={!d.case.duplicate_of}>
                      <ActionButton
                        onClick={() => markDuplicate(d.case, d.related)}
                      >
                        <Trans>Mark as a duplicate</Trans>
                      </ActionButton>
                    </Show>
                    <ActionButton
                      danger={!d.case.legal_hold}
                      onClick={() => hold(d.case)}
                    >
                      {d.case.legal_hold
                        ? t`End the legal hold`
                        : t`Legal hold`}
                    </ActionButton>
                  </Buttons>
                  <Muted>
                    <Trans>
                      A legal hold needs a senior rank; the server says no
                      otherwise.
                    </Trans>
                  </Muted>
                </Box>
              </Show>
              <Show when={d.related.length}>
                <Box title={t`Related cases`}>
                  <Rows>
                    <For each={d.related}>
                      {(r) => (
                        <li>
                          <button
                            type="button"
                            onClick={() => props.go?.(`reports/${r._id}`)}
                          >
                            <span class="grow">
                              <strong>{r.reference}</strong>
                              <br />
                              <small>
                                <Ago ms={r.created_at} />
                              </small>
                            </span>
                            <Status tone={toneOf(r.status)}>
                              {L.caseStatus(r.status)}
                            </Status>
                          </button>
                        </li>
                      )}
                    </For>
                  </Rows>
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

function Appeals(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [status, setStatus] = createSignal<"Pending" | "all">("Pending");
  const [list, reload] = useLoad(props, status, (s) => staff.appeals(s));
  const [note, setNote] = createSignal("");

  function decide(appeal: SafetyAppeal, overturn: boolean) {
    setNote("");
    actions.ask({
      title: overturn ? t`Overturn the decision` : t`Keep the decision`,
      summary: overturn
        ? t`The appeal is right: the decision is undone`
        : t`The appeal is refused: the decision stays`,
      fields: () => (
        <Field>
          <span>
            <Trans>Answer the person reads (3 to 1000 characters)</Trans>
          </span>
          <textarea
            data-testid="admin-appeal-note"
            rows={3}
            maxLength={1000}
            value={note()}
            onInput={(e) => setNote(e.currentTarget.value)}
          />
        </Field>
      ),
      fieldsReady: () => note().trim().length >= 3,
      run: () => staff.decideAppeal(appeal._id, overturn, note().trim()),
      done: reload,
    });
  }

  return (
    <Stack>
      <Filters>
        <FloatingSelect
          value={status()}
          onChange={(e) =>
            setStatus(e.currentTarget.value as "Pending" | "all")
          }
        >
          <MenuItem value="Pending">
            {t({ message: "Waiting", context: "review status" })}
          </MenuItem>
          <MenuItem value="all">{t`All`}</MenuItem>
        </FloatingSelect>
      </Filters>
      <actions.Done />
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No appeals here.</Trans>
              </Muted>
            }
          >
            <For each={rows}>
              {(appeal) => (
                <Box
                  testid="admin-appeal"
                  title={<Trans>Appeal from {appeal.user_id}</Trans>}
                  aside={
                    <Status tone={toneOf(appeal.status)}>
                      {L.review(appeal.status)}
                    </Status>
                  }
                >
                  <p dir="auto">{appeal.statement}</p>
                  <Muted>
                    <Ago ms={appeal.created_at} />
                    <Show when={appeal.case_id}>
                      {" · "}
                      {/* the case shows the decision, its reason and evidence */}
                      <EntityLink
                        to={`reports/${appeal.case_id}`}
                        go={props.go}
                      >
                        <Trans>Open the case and its decision</Trans>
                      </EntityLink>
                    </Show>
                  </Muted>
                  <Show when={appeal.decision_note}>
                    <Muted>
                      {/* isolated, so English reads right inside Arabic */}
                      <Trans>
                        Answer: {isolate(appeal.decision_note ?? "")}
                      </Trans>
                    </Muted>
                  </Show>
                  <Show
                    when={
                      appeal.status === "Pending" &&
                      can(props, "platform.reports.resolve")
                    }
                  >
                    <Buttons>
                      <ActionButton onClick={() => decide(appeal, false)}>
                        <Trans>Keep the decision</Trans>
                      </ActionButton>
                      <ActionButton
                        testid="admin-appeal-overturn"
                        danger
                        onClick={() => decide(appeal, true)}
                      >
                        <Trans>Overturn it</Trans>
                      </ActionButton>
                    </Buttons>
                  </Show>
                </Box>
              )}
            </For>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

function Words(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.words(),
  );

  const [pattern, setPattern] = createSignal("");
  const [category, setCategory] = createSignal<WordCategory>("Spam");
  const [allow, setAllow] = createSignal(false);
  const [sample, setSample] = createSignal("");
  const [checked, setChecked] = createSignal<string>();

  function add() {
    const p = pattern().trim();
    actions.ask({
      title: allow() ? t`Allow a word` : t`Block a word`,
      summary: `"${p}" · ${L.wordCategory(category())}`,
      reason: true,
      run: (reason) =>
        staff.addWord({
          pattern: p,
          category: category(),
          allow: allow(),
          reason,
        }),
      done: () => {
        setPattern("");
        reload();
      },
    });
  }

  function remove(wordId: string, p: string) {
    actions.ask({
      title: t`Remove from the list`,
      summary: `"${p}"`,
      reason: true,
      run: (reason) => staff.removeWord(wordId, reason),
      done: reload,
    });
  }

  async function check() {
    try {
      const result = await staff.checkWords(sample());
      setChecked(
        result.category
          ? t`Blocked: ${L.wordCategory(result.category)}`
          : t`Not blocked`,
      );
    } catch {
      setChecked(t`The check did not work.`);
    }
  }

  return (
    <Stack>
      <actions.Done />
      <Show when={can(props, "platform.reports.resolve")}>
        <Box title={t`Add to the list`}>
          <Filters>
            <input
              data-testid="admin-word-pattern"
              placeholder={t`Word or phrase (* for any letters)`}
              maxLength={64}
              value={pattern()}
              onInput={(e) => setPattern(e.currentTarget.value)}
            />
            <FloatingSelect
              value={category()}
              onChange={(e) =>
                setCategory(e.currentTarget.value as WordCategory)
              }
            >
              <For each={WORD_CATEGORIES}>
                {(c) => <MenuItem value={c}>{L.wordCategory(c)}</MenuItem>}
              </For>
            </FloatingSelect>
            <label>
              <input
                type="checkbox"
                checked={allow()}
                onChange={(e) => setAllow(e.currentTarget.checked)}
              />{" "}
              <Trans>Allow it (an exception)</Trans>
            </label>
          </Filters>
          <Buttons>
            <ActionButton
              testid="admin-word-add"
              disabled={pattern().trim().length < 2}
              onClick={add}
            >
              <Trans>Add</Trans>
            </ActionButton>
          </Buttons>
        </Box>
      </Show>
      <Box title={t`Try a text`}>
        <Filters>
          <input
            data-testid="admin-word-sample"
            placeholder={t`A message to check`}
            maxLength={2000}
            value={sample()}
            onInput={(e) => setSample(e.currentTarget.value)}
          />
          <Buttons>
            <ActionButton
              disabled={!sample().trim()}
              onClick={() => void check()}
            >
              <Trans>Check</Trans>
            </ActionButton>
          </Buttons>
        </Filters>
        <Show when={checked()}>
          <p data-testid="admin-word-result">{checked()}</p>
        </Show>
      </Box>
      <Loaded data={list}>
        {(words) => (
          <Rows>
            <For each={words}>
              {(w) => (
                <li>
                  <div>
                    <span class="grow">
                      <strong>{w.pattern}</strong> ·{" "}
                      {L.wordCategory(w.category)}
                      <Show when={w.note}>
                        <br />
                        <small>{w.note}</small>
                      </Show>
                    </span>
                    <Status tone={w.allow ? "good" : "bad"}>
                      {w.allow ? t`Allowed` : t`Blocked`}
                    </Status>
                    <Show when={can(props, "platform.reports.resolve")}>
                      <Buttons>
                        <ActionButton onClick={() => remove(w._id, w.pattern)}>
                          <Trans>Remove</Trans>
                        </ActionButton>
                      </Buttons>
                    </Show>
                  </div>
                </li>
              )}
            </For>
          </Rows>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

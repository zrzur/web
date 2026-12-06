import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Facts,
  Filters,
  Loaded,
  Muted,
  PickOne,
  Rows,
  Split,
  Stack,
  Status,
  Tabs,
  Thread,
  can,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels } from "./labels";
import { Card, Field } from "./parts";
import { EntityLink } from "./serverMore";
import {
  type SafetyActionKind,
  type SafetyAppeal,
  type SafetyCase,
  type SafetyCategory,
  type SafetyStatus,
  type WordCategory,
  WORD_CATEGORIES,
} from "./staffApi";
import { CategoryField } from "./usersView";
import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";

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
  );
}

function Cases(props: SectionProps & { tab: "open" | "mine" | "decided" }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const resolve = () => can(props, "platform.reports.resolve");

  const [oldest, setOldest] = createSignal(true);
  const [list, reload] = useLoad(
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
  // /admin/reports/<case id> opens that case (from a user's page)
  const [openId, setOpenId] = createSignal<string | undefined>(props.path?.[0]);
  const [details, reloadDetails] = useLoad(props, openId, (id) =>
    staff.caseDetails(id),
  );
  const refresh = () => {
    reload();
    reloadDetails();
  };

  const [publicNote, setPublicNote] = createSignal("");
  const [kind, setKind] = createSignal<SafetyActionKind>("Warning");
  const [category, setCategory] = createSignal<SafetyCategory>("Other");
  const [publicReason, setPublicReason] = createSignal("");
  const [days, setDays] = createSignal(7);
  const [note, setNote] = createSignal("");

  function move(c: SafetyCase, to: SafetyStatus) {
    setPublicNote("");
    actions.ask({
      title: t`Change the case`,
      summary: `${c.reference}: ${L.caseStatus(c.status)} → ${L.caseStatus(to)}`,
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
      summary: t`Decide on ${c.reference}`,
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
      <actions.Done />
      <Split>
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
                    <li data-active={openId() === c._id ? "" : undefined}>
                      <button
                        type="button"
                        data-testid="admin-case-row"
                        onClick={() => setOpenId(c._id)}
                      >
                        <span class="grow">
                          <strong>{c.reference}</strong> ·{" "}
                          {L.category(c.category)}
                          <br />
                          <small>
                            {L.targetKind(c.target.kind)} · {when(c.created_at)}
                          </small>
                        </span>
                        <Show
                          when={
                            c.priority === "High" || c.priority === "Urgent"
                          }
                        >
                          <Status
                            tone={c.priority === "Urgent" ? "bad" : "warn"}
                          >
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
        <Show
          when={openId()}
          fallback={
            <PickOne>
              <Trans>Open a case to read it and decide.</Trans>
            </PickOne>
          }
        >
          <Loaded data={details}>
            {(d) => (
              <Stack>
                <Card data-testid="admin-case">
                  <h2>
                    {d.case.reference}{" "}
                    <Status tone={toneOf(d.case.status)}>
                      {L.caseStatus(d.case.status)}
                    </Status>
                  </h2>
                  <Facts>
                    <dt>
                      <Trans>About</Trans>
                    </dt>
                    <dd>
                      {L.targetKind(d.case.target.kind)}{" "}
                      <Show
                        when={TARGET_PAGE[d.case.target.kind]}
                        fallback={d.case.target.id}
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
                    </dd>
                    <Show when={d.case.target_owner_id}>
                      <dt>
                        <Trans>Responsible account</Trans>
                      </dt>
                      <dd>
                        <EntityLink
                          to={`users/${d.case.target_owner_id}`}
                          go={props.go}
                        >
                          {d.case.target_owner_id}
                        </EntityLink>
                      </dd>
                    </Show>
                    <Show when={d.case.server_id}>
                      <dt>
                        <Trans>Server</Trans>
                      </dt>
                      <dd>
                        <EntityLink
                          to={`servers/${d.case.server_id}`}
                          go={props.go}
                        >
                          {d.case.server_id}
                        </EntityLink>
                      </dd>
                    </Show>
                    <Show when={d.case.reporter_id?.length === 26}>
                      <dt>
                        <Trans>Reported by</Trans>
                      </dt>
                      <dd>
                        <EntityLink
                          to={`users/${d.case.reporter_id}`}
                          go={props.go}
                        >
                          {d.case.reporter_id}
                        </EntityLink>
                      </dd>
                    </Show>
                    <dt>
                      <Trans>Rule</Trans>
                    </dt>
                    <dd>{L.category(d.case.category)}</dd>
                    <dt>
                      <Trans>Priority</Trans>
                    </dt>
                    <dd>{L.priority(d.case.priority)}</dd>
                    <dt>
                      <Trans>Reporters</Trans>
                    </dt>
                    <dd>{d.distinct_reporters}</dd>
                    <dt>
                      <Trans>Handled by</Trans>
                    </dt>
                    <dd>{d.case.assignee_id ?? t`Nobody yet`}</dd>
                    <dt>
                      <Trans>Reported</Trans>
                    </dt>
                    <dd>{when(d.case.created_at)}</dd>
                    <Show when={d.case.legal_hold}>
                      <dt>
                        <Trans>Legal hold</Trans>
                      </dt>
                      <dd>
                        <Status tone="bad">
                          <Trans>On</Trans>
                        </Status>
                      </dd>
                    </Show>
                  </Facts>
                  <p>{d.case.description}</p>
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
                </Card>

                <Show when={d.evidence.length}>
                  <Card>
                    <h3>
                      <Trans>Evidence</Trans>
                    </h3>
                    <Thread>
                      <For each={d.evidence}>
                        {(e) => (
                          <li>
                            <header>
                              <strong>{L.targetKind(e.kind)}</strong>
                              <span>{when(e.captured_at)}</span>
                            </header>
                            {e.content ?? e.title ?? e.object_id}
                          </li>
                        )}
                      </For>
                    </Thread>
                  </Card>
                </Show>

                <Show when={d.actions.length}>
                  <Card>
                    <h3>
                      <Trans>Decisions</Trans>
                    </h3>
                    <Rows>
                      <For each={d.actions}>
                        {(a) => (
                          <li>
                            <div>
                              <span class="grow">
                                <strong>{L.actionKind(a.kind)}</strong>
                                <br />
                                <small>
                                  {when(a.created_at)} · {a.public_reason}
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
                  </Card>
                </Show>

                <Card>
                  <h3>
                    <Trans>History</Trans>
                  </h3>
                  <Thread>
                    <For each={d.log}>
                      {(entry) => (
                        <li>
                          <header>
                            <strong>{entry.event}</strong>
                            <span>{when(entry.created_at)}</span>
                          </header>
                          <Show when={entry.from || entry.to}>
                            {L.caseStatus(entry.from)} →{" "}
                            {L.caseStatus(entry.to)}{" "}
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
                </Card>
              </Stack>
            )}
          </Loaded>
        </Show>
      </Split>
      <actions.Dialog />
    </Stack>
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
          <MenuItem value="Pending">{t`Waiting`}</MenuItem>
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
                <Card data-testid="admin-appeal">
                  <h3>
                    <Trans>Appeal from {appeal.user_id}</Trans>{" "}
                    <Status tone={toneOf(appeal.status)}>
                      {L.review(appeal.status)}
                    </Status>
                  </h3>
                  <p>{appeal.statement}</p>
                  <Muted>{when(appeal.created_at)}</Muted>
                  <Show when={appeal.decision_note}>
                    <Muted>
                      <Trans>Answer: {appeal.decision_note}</Trans>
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
                </Card>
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
        <Card>
          <h3>
            <Trans>Add to the list</Trans>
          </h3>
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
        </Card>
      </Show>
      <Card>
        <h3>
          <Trans>Try a text</Trans>
        </h3>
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
      </Card>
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

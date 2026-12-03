import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Facts,
  Filters,
  Loaded,
  Muted,
  Rows,
  Stack,
  Status,
  Tabs,
  can,
  money,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels } from "./labels";
import { Card, Field } from "./parts";
import type { AdminOrder, AuditEntry, Langs, Notice } from "./staffApi";

const LANGS = ["ar", "en", "de"] as const;

/** Three text boxes, one per language of the app */
function LangFields(props: {
  label: string;
  value: Langs;
  onChange: (value: Langs) => void;
  max: number;
  rows?: number;
  testid?: string;
}) {
  return (
    <For each={LANGS}>
      {(lang) => (
        <Field>
          <span>
            {props.label} ({lang})
          </span>
          <textarea
            data-testid={props.testid ? `${props.testid}-${lang}` : undefined}
            dir={lang === "ar" ? "rtl" : "ltr"}
            rows={props.rows ?? 1}
            maxLength={props.max}
            value={props.value[lang]}
            onInput={(e) =>
              props.onChange({ ...props.value, [lang]: e.currentTarget.value })
            }
          />
        </Field>
      )}
    </For>
  );
}

const filled = (value: Langs, min: number, max: number) =>
  LANGS.every(
    (l) => value[l].trim().length >= min && value[l].trim().length <= max,
  );

/** Announcements: notices in the app, and changes to the legal pages */
export function AnnouncementsSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<"notices" | "policies">("notices");
  return (
    <Stack data-testid="admin-announcements">
      <Tabs
        value={tab()}
        onChange={(value) => setTab(() => value)}
        tabs={[
          { id: "notices", label: t`Notices` },
          { id: "policies", label: t`Policy changes` },
        ]}
      />
      <Show when={tab() === "notices"} fallback={<Policies {...props} />}>
        <Notices {...props} />
      </Show>
    </Stack>
  );
}

function Notices(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.notices(),
  );

  const empty = { ar: "", en: "", de: "" };
  const [toEveryone, setToEveryone] = createSignal(
    can(props, "platform.settings.manage"),
  );
  const [user, setUser] = createSignal("");
  const [title, setTitle] = createSignal<Langs>(empty);
  const [body, setBody] = createSignal<Langs>(empty);
  const [link, setLink] = createSignal("");
  const [tone, setTone] = createSignal<Notice["tone"]>("info");
  const [days, setDays] = createSignal(7);
  const [email, setEmail] = createSignal(false);

  const ready = () =>
    filled(title(), 1, 100) &&
    filled(body(), 1, 1000) &&
    (toEveryone() || user().trim().length === 26) &&
    (!link().trim() || /^https:\/\/\S+$/.test(link().trim())) &&
    days() >= 1 &&
    days() <= 365;

  function send() {
    actions.ask({
      title: toEveryone()
        ? t`Send a notice to everyone`
        : t`Send a notice to one person`,
      summary: title().en,
      run: () =>
        staff.sendNotice({
          user: toEveryone() ? undefined : user().trim(),
          title: title(),
          body: body(),
          link: link().trim() || undefined,
          tone: tone(),
          expires_in_days: days(),
          email: !toEveryone() && email(),
        }),
      done: () => {
        setTitle(empty);
        setBody(empty);
        setLink("");
        reload();
      },
    });
  }

  function withdraw(n: Notice) {
    actions.ask({
      title: t`Withdraw the notice`,
      summary: n.title.en,
      reason: true,
      run: (reason) => staff.withdrawNotice(n._id, reason),
      done: reload,
    });
  }

  return (
    <Stack>
      <actions.Done />
      <Show
        when={can(props, "platform.support.manage", "platform.settings.manage")}
      >
        <Card>
          <h3>
            <Trans>New notice</Trans>
          </h3>
          <Filters>
            <Show when={can(props, "platform.settings.manage")}>
              <label>
                <input
                  type="radio"
                  checked={toEveryone()}
                  onChange={() => setToEveryone(true)}
                />{" "}
                <Trans>Everyone</Trans>
              </label>
            </Show>
            <Show when={can(props, "platform.support.manage")}>
              <label>
                <input
                  type="radio"
                  checked={!toEveryone()}
                  onChange={() => setToEveryone(false)}
                />{" "}
                <Trans>One person</Trans>
              </label>
            </Show>
          </Filters>
          <Show when={!toEveryone()}>
            <Field>
              <span>
                <Trans>Account id</Trans>
              </span>
              <input
                maxLength={26}
                value={user()}
                onInput={(e) => setUser(e.currentTarget.value)}
              />
            </Field>
            <label>
              <input
                type="checkbox"
                checked={email()}
                onChange={(e) => setEmail(e.currentTarget.checked)}
              />{" "}
              <Trans>Also send it by email</Trans>
            </label>
          </Show>
          <LangFields
            label={t`Title`}
            value={title()}
            onChange={setTitle}
            max={100}
            testid="admin-notice-title"
          />
          <LangFields
            label={t`Text`}
            value={body()}
            onChange={setBody}
            max={1000}
            rows={3}
            testid="admin-notice-body"
          />
          <Field>
            <span>
              <Trans>Link (optional, https)</Trans>
            </span>
            <input
              maxLength={300}
              value={link()}
              onInput={(e) => setLink(e.currentTarget.value)}
            />
          </Field>
          <Filters>
            <select
              value={tone()}
              onChange={(e) => setTone(e.currentTarget.value as Notice["tone"])}
            >
              <option value="info">{t`Information`}</option>
              <option value="warning">{t`Warning`}</option>
              <option value="important">{t`Important`}</option>
            </select>
            <label>
              <Trans>Shown for</Trans>{" "}
              <input
                type="number"
                min={1}
                max={365}
                value={days()}
                onInput={(e) => setDays(Number(e.currentTarget.value))}
                style={{ width: "70px" }}
              />{" "}
              <Trans>days</Trans>
            </label>
          </Filters>
          <Buttons>
            <ActionButton
              testid="admin-notice-send"
              disabled={!ready()}
              onClick={send}
            >
              <Trans>Send</Trans>
            </ActionButton>
          </Buttons>
        </Card>
      </Show>
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No notices yet.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={rows}>
                {(n) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{n.title.ar || n.title.en}</strong>
                        <br />
                        <small>
                          {n.user ?? t`Everyone`} · {when(n.created_at)}
                          <Show when={n.expires_at}>
                            {" "}
                            → {when(n.expires_at)}
                          </Show>
                        </small>
                      </span>
                      <Status tone={n.live ? "good" : "neutral"}>
                        {n.withdrawn_at
                          ? t`Withdrawn`
                          : n.live
                            ? t`Shown`
                            : t`Ended`}
                      </Status>
                      <Show
                        when={
                          n.live &&
                          can(
                            props,
                            n.user_id
                              ? "platform.support.manage"
                              : "platform.settings.manage",
                          )
                        }
                      >
                        <Buttons>
                          <ActionButton onClick={() => withdraw(n)}>
                            <Trans>Withdraw</Trans>
                          </ActionButton>
                        </Buttons>
                      </Show>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

const LEGAL_PAGES = [
  "terms",
  "privacy",
  "community-guidelines",
  "enforcement-appeals",
  "paid-services",
  "server-owner-rules",
  "discover-guidelines",
  "developer-terms",
  "plugin-policy",
  "creator-terms",
  "imprint",
  "contact",
];

function Policies(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => can(props, "platform.settings.read"),
    () => staff.policies(),
  );
  const [messages, setMessages] = createSignal<Langs>({
    ar: "",
    en: "",
    de: "",
  });
  const [page, setPage] = createSignal("terms");
  const [days, setDays] = createSignal(14);

  function add() {
    actions.ask({
      title: t`Announce a policy change`,
      summary: `${page()} · ${messages().en}`,
      run: () =>
        staff.addPolicy(
          messages(),
          `https://zrzur.com/legal/${page()}`,
          days(),
        ),
      done: () => {
        setMessages({ ar: "", en: "", de: "" });
        reload();
      },
    });
  }

  return (
    <Stack>
      <Show
        when={can(props, "platform.settings.read")}
        fallback={
          <Muted>
            <Trans>Your rank may not see this.</Trans>
          </Muted>
        }
      >
        <actions.Done />
        <Show when={can(props, "platform.settings.manage")}>
          <Card>
            <h3>
              <Trans>Announce a change to a legal page</Trans>
            </h3>
            <Muted>
              <Trans>
                Everyone is told in the app. Change the page itself on the
                website first.
              </Trans>
            </Muted>
            <Filters>
              <select
                value={page()}
                onChange={(e) => setPage(e.currentTarget.value)}
              >
                <For each={LEGAL_PAGES}>
                  {(p) => <option value={p}>{p}</option>}
                </For>
              </select>
              <label>
                <Trans>In force after</Trans>{" "}
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={days()}
                  onInput={(e) => setDays(Number(e.currentTarget.value))}
                  style={{ width: "70px" }}
                />{" "}
                <Trans>days</Trans>
              </label>
            </Filters>
            <LangFields
              label={t`What changed`}
              value={messages()}
              onChange={setMessages}
              max={300}
              rows={2}
            />
            <Buttons>
              <ActionButton
                disabled={
                  !filled(messages(), 3, 300) || days() < 0 || days() > 90
                }
                onClick={add}
              >
                <Trans>Announce</Trans>
              </ActionButton>
            </Buttons>
          </Card>
        </Show>
        <Loaded data={list}>
          {(rows) => (
            <Rows>
              <For each={rows}>
                {(p) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{p.translations?.ar ?? p.description}</strong>
                        <br />
                        <small>
                          {p.url} · {t`in force`} {when(p.effective_time)}
                        </small>
                      </span>
                      <Show when={can(props, "platform.settings.manage")}>
                        <Buttons>
                          <ActionButton
                            danger
                            onClick={() =>
                              actions.ask({
                                title: t`Withdraw the announcement`,
                                summary: p.description,
                                reason: true,
                                run: (reason) =>
                                  staff.withdrawPolicy(p._id, reason),
                                done: reload,
                              })
                            }
                          >
                            <Trans>Withdraw</Trans>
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
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

/** Audit log: every staff step, and the security view */
export function AuditSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<"log" | "security">("log");
  return (
    <Stack data-testid="admin-audit">
      <Show when={can(props, "platform.security.read")}>
        <Tabs
          value={tab()}
          onChange={(value) => setTab(() => value)}
          tabs={[
            { id: "log", label: t`Every step` },
            { id: "security", label: t`Security` },
          ]}
        />
      </Show>
      <Show when={tab() === "log"} fallback={<Security {...props} />}>
        <AuditLog {...props} />
      </Show>
    </Stack>
  );
}

function AuditRow(props: { entry: AuditEntry }) {
  const { t } = useLingui();
  return (
    <li>
      <div>
        <span class="grow">
          <strong>{props.entry.action}</strong>
          <Show when={props.entry.summary}> · {props.entry.summary}</Show>
          <br />
          <small>
            #{props.entry.seq} · {when(props.entry.created_at)} ·{" "}
            {props.entry.actor_id}
            <Show when={props.entry.target_id}>
              {" → "}
              {props.entry.target_kind} {props.entry.target_id}
            </Show>
            <Show when={props.entry.reason}> · «{props.entry.reason}»</Show>
            <Show when={props.entry.permission}>
              {" "}
              · {props.entry.permission}
            </Show>
          </small>
        </span>
        <Status
          tone={
            props.entry.outcome === "success"
              ? "good"
              : props.entry.outcome === "denied"
                ? "warn"
                : "bad"
          }
        >
          {props.entry.outcome === "success"
            ? t`Done`
            : props.entry.outcome === "denied"
              ? t`Refused`
              : t`Failed`}
        </Status>
      </div>
    </li>
  );
}

function AuditLog(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [actor, setActor] = createSignal("");
  const [target, setTarget] = createSignal("");
  const [list] = useLoad(
    props,
    () => ({ actor: actor(), target: target() }),
    (s) =>
      staff.audit({
        actor: s.actor || undefined,
        target: s.target || undefined,
        limit: 100,
      }),
  );
  const [check, setCheck] = createSignal<string>();

  async function verify() {
    try {
      const result = await staff.verifyAudit();
      setCheck(
        result.ok
          ? t`The chain is whole: ${result.checked} records checked.`
          : t`The chain is broken at record #${result.first_bad_seq}.`,
      );
    } catch {
      setCheck(t`The check did not work.`);
    }
  }

  return (
    <Stack>
      <Filters>
        <input
          placeholder={t`Who (account id)`}
          maxLength={64}
          value={actor()}
          onChange={(e) => setActor(e.currentTarget.value.trim())}
        />
        <input
          placeholder={t`About (id)`}
          maxLength={64}
          value={target()}
          onChange={(e) => setTarget(e.currentTarget.value.trim())}
        />
        <Buttons>
          <ActionButton
            testid="admin-audit-verify"
            onClick={() => void verify()}
          >
            <Trans>Check the chain</Trans>
          </ActionButton>
        </Buttons>
      </Filters>
      <Show when={check()}>
        <p data-testid="admin-audit-check">{check()}</p>
      </Show>
      <Loaded data={list}>
        {(rows) => (
          <Rows data-testid="admin-audit-rows">
            <For each={rows}>{(entry) => <AuditRow entry={entry} />}</For>
          </Rows>
        )}
      </Loaded>
    </Stack>
  );
}

function Security(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [overview] = useLoad(
    props,
    () => true,
    () => staff.security(),
  );
  return (
    <Loaded data={overview}>
      {(o) => (
        <Stack>
          <Card>
            <Facts>
              <dt>{t`Refused (24 h / 7 days)`}</dt>
              <dd>
                {o.day.denied} / {o.week.denied}
              </dd>
              <dt>{t`Failed (24 h / 7 days)`}</dt>
              <dd>
                {o.day.failed} / {o.week.failed}
              </dd>
              <dt>{t`Wrong sign-in codes`}</dt>
              <dd>
                {o.day.failed_sign_ins} / {o.week.failed_sign_ins}
              </dd>
              <dt>{t`Wrong change codes`}</dt>
              <dd>
                {o.day.failed_step_ups} / {o.week.failed_step_ups}
              </dd>
              <dt>{t`Sessions ended by the team`}</dt>
              <dd>
                {o.day.sessions_revoked} / {o.week.sessions_revoked}
              </dd>
            </Facts>
          </Card>
          <Show when={o.top_denied.length}>
            <Card>
              <h3>
                <Trans>Most refused this week</Trans>
              </h3>
              <Rows>
                <For each={o.top_denied}>
                  {(row) => (
                    <li>
                      <div>
                        <span class="grow">{row.actor_id}</span>
                        <strong>{row.count}</strong>
                      </div>
                    </li>
                  )}
                </For>
              </Rows>
            </Card>
          </Show>
          <Rows>
            <For each={o.recent}>{(entry) => <AuditRow entry={entry} />}</For>
          </Rows>
        </Stack>
      )}
    </Loaded>
  );
}

/** Billing: the founder's alone. Payments stay off until he opens them. */
export function BillingSection(props: SectionProps) {
  const { t } = useLingui();
  const labels = useLabels();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [tab, setTab] = createSignal<"orders" | "webhooks" | "issues">(
    "orders",
  );
  const [summary, reloadSummary] = useLoad(
    props,
    () => true,
    () => staff.billingSummary(),
  );
  const [orders, reloadOrders] = useLoad(
    props,
    () => tab() === "orders",
    () => staff.orders({}),
  );
  const [webhooks, reloadHooks] = useLoad(
    props,
    () => tab() === "webhooks",
    () => staff.webhooks(),
  );
  const [issues, reloadIssues] = useLoad(
    props,
    () => tab() === "issues",
    () => staff.billingIssues(),
  );
  const refresh = () => {
    reloadSummary();
    reloadOrders();
    reloadHooks();
    reloadIssues();
  };

  function refund(o: AdminOrder) {
    actions.ask({
      title: t`Refund the order`,
      summary: `${money(o.order.amount - o.order.amount_refunded, o.order.currency)} · ${o.user_id}`,
      reason: true,
      run: (reason) => staff.refund(o.order._id, reason),
      done: refresh,
    });
  }

  return (
    <Stack data-testid="admin-billing">
      <Loaded data={summary}>
        {(s) => (
          <Card>
            <h3>
              <Trans>Mode: {labels.billingMode(s.mode)}</Trans>
            </h3>
            <Rows>
              <For each={s.live_gate}>
                {(g) => (
                  <li>
                    <div>
                      <span class="grow">{labels.liveCheck(g.name)}</span>
                      <Status tone={g.passed ? "good" : "bad"}>
                        {g.passed ? t`Ready` : t`Not ready`}
                      </Status>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
            <Muted>
              {t`Failed webhooks: ${s.webhooks_failed} · open issues: ${s.open_issues}`}
            </Muted>
          </Card>
        )}
      </Loaded>
      <Tabs
        value={tab()}
        onChange={(value) => setTab(() => value)}
        tabs={[
          { id: "orders", label: t`Orders` },
          { id: "webhooks", label: t`Payment events` },
          { id: "issues", label: t`Mismatches` },
        ]}
      />
      <actions.Done />
      <Show when={tab() === "orders"}>
        <Loaded data={orders}>
          {(rows) => (
            <Rows>
              <For each={rows}>
                {(o) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{o.order.product.type}</strong> ·{" "}
                        {money(o.order.amount, o.order.currency)}
                        <Show when={o.order.test}> · {t`test`}</Show>
                        <br />
                        <small>
                          {o.user_id} · {when(o.order.created_at)} ·{" "}
                          {labels.delivery(o.fulfilment)}
                        </small>
                      </span>
                      <Status tone={toneOf(o.order.status)}>
                        {labels.orderStatus(o.order.status)}
                      </Status>
                      <Buttons>
                        <Show when={o.fulfilment === "failed"}>
                          <ActionButton
                            onClick={() =>
                              actions.ask({
                                title: t`Deliver the order again`,
                                summary: o.order._id,
                                run: () => staff.deliver(o.order._id),
                                done: refresh,
                              })
                            }
                          >
                            <Trans>Deliver</Trans>
                          </ActionButton>
                        </Show>
                        <Show
                          when={
                            o.order.status === "Paid" ||
                            o.order.status === "PartiallyRefunded"
                          }
                        >
                          <ActionButton danger onClick={() => refund(o)}>
                            <Trans>Refund</Trans>
                          </ActionButton>
                        </Show>
                      </Buttons>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          )}
        </Loaded>
      </Show>
      <Show when={tab() === "webhooks"}>
        <Loaded data={webhooks}>
          {(rows) => (
            <Rows>
              <For each={rows}>
                {(w) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{w.event_type}</strong>
                        <br />
                        <small>
                          {when(w.received_at)} · {t`${w.attempts} tries`}
                          <Show when={w.last_error}> · {w.last_error}</Show>
                        </small>
                      </span>
                      <Status tone={toneOf(w.status)}>{w.status}</Status>
                      <Show when={w.status === "Failed"}>
                        <Buttons>
                          <ActionButton
                            onClick={() =>
                              actions.ask({
                                title: t`Try the event again`,
                                summary: w.event_type,
                                run: () => staff.retryWebhook(w._id),
                                done: refresh,
                              })
                            }
                          >
                            <Trans>Try again</Trans>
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
      </Show>
      <Show when={tab() === "issues"}>
        <Buttons>
          <ActionButton
            onClick={() =>
              actions.ask({
                title: t`Compare with the payment provider`,
                summary: t`Look for orders that do not match`,
                run: () => staff.reconcile(),
                done: refresh,
              })
            }
          >
            <Trans>Compare now</Trans>
          </ActionButton>
        </Buttons>
        <Loaded data={issues}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>Everything matches.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(i) => (
                    <li>
                      <div>
                        <span class="grow">
                          <strong>{i.kind.replaceAll("_", " ")}</strong>
                          <br />
                          <small>
                            {i.detail} · {when(i.found_at)}
                          </small>
                        </span>
                      </div>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

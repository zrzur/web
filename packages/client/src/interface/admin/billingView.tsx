import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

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
  can,
  money,
  num,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { toneOf, useLabels } from "./labels";
import { Ago, Box, Columns, CopyId, Facts, OutLink, Page } from "./page";
import { Field } from "./parts";
import { EntityLink } from "./serverMore";
import { PersonPicker } from "./serverParts";
import type {
  AdminOrder,
  BillingAuditEntry,
  PriceRegionView,
  UserRow,
} from "./staffApi";

type Tab = "orders" | "webhooks" | "issues" | "record" | "grants" | "prices";

/**
 * Billing: what was bought and what reached the person, the payment
 * provider's events, mismatches, the billing record, and grants (Plus or
 * feathers without payment). `platform.billing.read` reads it; every
 * change needs `platform.billing.manage` and a fresh code.
 */
export function BillingSection(props: SectionProps) {
  const orderId = () =>
    props.path?.[0] === "orders" ? props.path?.[1] : undefined;
  return (
    <Show when={orderId()} fallback={<BillingHome {...props} />}>
      {(id) => <OrderPage {...props} orderId={id()} />}
    </Show>
  );
}

/** Whether this person may change billing (the server decides for real) */
const manages = (props: SectionProps) =>
  !!props.owner || can(props, "platform.billing.manage");

function BillingHome(props: SectionProps) {
  const { t } = useLingui();
  const labels = useLabels();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [tab, setTab] = createSignal<Tab>("orders");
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

  return (
    <Stack data-testid="admin-billing">
      <Loaded data={summary}>
        {(s) => (
          <Columns>
            <div>
              <Box title={t`Mode: ${labels.billingMode(s.mode)}`}>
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
              </Box>
            </div>
            <div>
              <Box title={t`Now`}>
                <Facts
                  rows={[
                    [t`Payment provider`, s.provider],
                    [t`Failed payment events`, num(s.webhooks_failed)],
                    [t`Payment events waiting`, num(s.webhooks_pending)],
                    [t`Open mismatches`, num(s.open_issues)],
                  ]}
                />
              </Box>
            </div>
          </Columns>
        )}
      </Loaded>
      <Tabs
        value={tab()}
        onChange={(value) => setTab(() => value)}
        tabs={[
          { id: "orders", label: t`Orders` },
          { id: "webhooks", label: t`Payment events` },
          { id: "issues", label: t`Mismatches` },
          { id: "record", label: t`Billing record` },
          { id: "prices", label: t`Prices by country` },
          ...(manages(props)
            ? [{ id: "grants" as const, label: t`Grants` }]
            : []),
        ]}
      />
      <actions.Done />
      <Show when={tab() === "orders"}>
        <Loaded data={orders}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No orders yet.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(o) => (
                    <li>
                      <button
                        type="button"
                        data-testid="admin-order-row"
                        onClick={() =>
                          props.go?.(`billing/orders/${o.order._id}`)
                        }
                      >
                        <span class="grow">
                          <strong>{o.order.product.type}</strong> ·{" "}
                          {money(o.order.amount, o.order.currency)}
                          <Show when={o.order.test}> · {t`test`}</Show>
                          <br />
                          <small>
                            <bdi>{o.user_id}</bdi> ·{" "}
                            <Ago ms={o.order.created_at} /> ·{" "}
                            {labels.delivery(o.fulfilment)}
                          </small>
                        </span>
                        <Status tone={toneOf(o.order.status)}>
                          {labels.orderStatus(o.order.status)}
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
                          <Ago ms={w.received_at} /> · {t`${w.attempts} tries`}
                          <Show when={w.last_error}> · {w.last_error}</Show>
                        </small>
                      </span>
                      <Status tone={toneOf(w.status)}>{w.status}</Status>
                      <Show when={w.status === "Failed" && manages(props)}>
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
        <Show when={manages(props)}>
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
        </Show>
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
                            {i.detail} · <Ago ms={i.found_at} />
                          </small>
                        </span>
                        <Show when={i.order_id}>
                          {(order) => (
                            <EntityLink
                              to={`billing/orders/${order()}`}
                              go={props.go}
                            >
                              {order()}
                            </EntityLink>
                          )}
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
      </Show>
      <Show when={tab() === "record"}>
        <BillingRecord {...props} ask={actions.ask} />
      </Show>
      <Show when={tab() === "grants" && manages(props)}>
        <Grants {...props} ask={actions.ask} />
      </Show>
      <Show when={tab() === "prices"}>
        <PriceRegionsBox {...props} ask={actions.ask} />
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

type Ask = ReturnType<typeof useActions>["ask"];

/** The billing record: every step, newest first; given grants can end here */
function BillingRecord(
  props: SectionProps & { ask: Ask; order?: string; member?: string },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [member, setMember] = createSignal(props.member ?? "");
  const [list, reload] = useLoad(
    props,
    () => ({ member: member(), order: props.order }),
    (s) =>
      staff.billingAudit({
        member: s.member || undefined,
        order: s.order,
        limit: 100,
      }),
  );

  function end(entry: BillingAuditEntry) {
    const plus = entry.action === "plus.granted";
    props.ask({
      title: plus ? t`End the given Plus` : t`End the feather grant`,
      summary: plus
        ? t`${entry.user_id}: the Plus the team gave ends now. Bought Plus is never ended here.`
        : t`${entry.user_id}: the feathers of this grant end now and leave the server they are on.`,
      reason: true,
      run: (reason) =>
        staff.endGrant(
          entry.user_id!,
          reason,
          plus ? undefined : entry.order_id,
        ),
      done: reload,
    });
  }

  return (
    <Stack>
      <Show when={!props.order}>
        <Filters>
          <input
            placeholder={t`Account id`}
            dir="ltr"
            maxLength={64}
            value={member()}
            onChange={(e) => setMember(e.currentTarget.value.trim())}
          />
        </Filters>
      </Show>
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>Nothing recorded.</Trans>
              </Muted>
            }
          >
            <Rows data-testid="admin-billing-record">
              <For each={rows}>
                {(entry) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{entry.action}</strong>
                        <Show when={entry.detail}>
                          {" · "}
                          <bdi>{entry.detail}</bdi>
                        </Show>
                        <br />
                        <small>
                          <Ago ms={entry.created_at} /> ·{" "}
                          <bdi>{entry.actor_id}</bdi>
                          <Show when={entry.user_id}>
                            {(user) => (
                              <>
                                {" → "}
                                <EntityLink
                                  to={`users/${user()}`}
                                  go={props.go}
                                >
                                  {user()}
                                </EntityLink>
                              </>
                            )}
                          </Show>
                        </small>
                      </span>
                      <Show
                        when={
                          manages(props) &&
                          entry.user_id &&
                          (entry.action === "plus.granted" ||
                            (entry.action === "feathers.granted" &&
                              entry.order_id))
                        }
                      >
                        <ActionButton
                          danger
                          testid="admin-grant-end"
                          onClick={() => end(entry)}
                        >
                          <Trans>End the grant</Trans>
                        </ActionButton>
                      </Show>
                    </div>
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

/** Give Plus or feathers without payment; it goes to the billing record */
function Grants(props: SectionProps & { ask: Ask }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [who, setWho] = createSignal<UserRow>();
  const [days, setDays] = createSignal(30);
  const [count, setCount] = createSignal(1);
  const [server, setServer] = createSignal("");

  const daysField = () => (
    <Field>
      <span>
        <Trans>For how many days (1 to 366)</Trans>
      </span>
      <input
        type="number"
        min={1}
        max={366}
        data-testid="admin-grant-days"
        value={days()}
        onInput={(e) => setDays(Number(e.currentTarget.value))}
      />
    </Field>
  );
  const personField = (optional: boolean) => (
    <Field as="div">
      <span>{optional ? t`Who (empty: the server's owner)` : t`Who`}</span>
      <PersonPicker
        api={props.api}
        onEnded={props.onEnded}
        picked={who()}
        onPick={setWho}
        testid="admin-grant-who"
      />
    </Field>
  );
  const daysOk = () => Number.isInteger(days()) && days() >= 1 && days() <= 366;

  function plus() {
    setWho(undefined);
    setDays(30);
    props.ask({
      title: t`Give Plus`,
      summary: t`Plus without payment, for a fixed time. Nothing renews; the person is told.`,
      fields: () => (
        <>
          {personField(false)}
          {daysField()}
        </>
      ),
      fieldsReady: () => !!who() && daysOk(),
      reason: true,
      run: (reason) => staff.grantPlus(who()!.id, days(), reason),
    });
  }

  function feathers() {
    setWho(undefined);
    setDays(30);
    setCount(1);
    setServer("");
    props.ask({
      title: t`Give feathers`,
      summary: t`Feathers without payment, for a fixed time: to a person, or straight onto a server.`,
      fields: () => (
        <>
          {personField(true)}
          <Field>
            <span>
              <Trans>Server id (optional: puts them on that server)</Trans>
            </span>
            <input
              dir="ltr"
              maxLength={64}
              value={server()}
              onInput={(e) => setServer(e.currentTarget.value.trim())}
            />
          </Field>
          <Field>
            <span>
              <Trans>How many feathers (1 to 14)</Trans>
            </span>
            <input
              type="number"
              min={1}
              max={14}
              value={count()}
              onInput={(e) => setCount(Number(e.currentTarget.value))}
            />
          </Field>
          {daysField()}
        </>
      ),
      fieldsReady: () =>
        (!!who() || !!server()) &&
        Number.isInteger(count()) &&
        count() >= 1 &&
        count() <= 14 &&
        daysOk(),
      reason: true,
      run: (reason) =>
        staff.grantFeathers({
          user: who()?.id,
          server: server() || undefined,
          count: count(),
          days: days(),
          reason,
        }),
    });
  }

  function endPlus() {
    setWho(undefined);
    props.ask({
      title: t`End the given Plus`,
      summary: t`The Plus the team gave ends now. Bought Plus is never ended here: refund it instead.`,
      fields: () => personField(false),
      fieldsReady: () => !!who(),
      reason: true,
      run: (reason) => staff.endGrant(who()!.id, reason),
    });
  }

  return (
    <Box title={t`Grants`} testid="admin-grants">
      <Muted>
        <Trans>
          Plus or feathers without payment, for a fixed time. Every grant needs
          a reason and is kept in the billing record, where it can also be
          ended. Nobody can give one to themselves.
        </Trans>
      </Muted>
      <Buttons>
        <ActionButton testid="admin-grant-plus" onClick={plus}>
          <Trans>Give Plus</Trans>
        </ActionButton>
        <ActionButton testid="admin-grant-feathers" onClick={feathers}>
          <Trans>Give feathers</Trans>
        </ActionButton>
        <ActionButton danger onClick={endPlus}>
          <Trans>End the given Plus</Trans>
        </ActionButton>
      </Buttons>
    </Box>
  );
}

/**
 * Prices by country (P7-06): which purchasing-power tier each country is in.
 * A tier is a share of the base (euro) price. Moving a country changes
 * orders made from then on; orders already made keep their price.
 */
function PriceRegionsBox(props: SectionProps & { ask: Ask }) {
  const { t, i18n } = useLingui();
  const staff = useStaff(props);
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.priceRegions(),
  );
  const [tier, setTier] = createSignal(1);
  const [country, setCountry] = createSignal("");
  const names = () => {
    try {
      return new Intl.DisplayNames([i18n().locale], { type: "region" });
    } catch {
      return undefined;
    }
  };
  const nameOf = (code: string) => names()?.of(code) ?? code;
  const codeOk = () => /^[A-Za-z]{2}$/.test(country());

  function move(row?: PriceRegionView) {
    setCountry(row?.country ?? "");
    setTier(row?.tier ?? 1);
    props.ask({
      title: t`Move a country to another tier`,
      summary: t`Orders made from now on pay the new tier's share. Orders already made keep their price.`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Country code (two letters)</Trans>
            </span>
            <input
              dir="ltr"
              maxLength={2}
              data-testid="admin-price-country"
              value={country()}
              onInput={(e) =>
                setCountry(e.currentTarget.value.trim().toUpperCase())
              }
            />
          </Field>
          <Field>
            <span>
              <Trans>Tier (1 to 5)</Trans>
            </span>
            <input
              type="number"
              min={1}
              max={5}
              data-testid="admin-price-tier"
              value={tier()}
              onInput={(e) => setTier(Number(e.currentTarget.value))}
            />
          </Field>
        </>
      ),
      fieldsReady: () =>
        codeOk() && Number.isInteger(tier()) && tier() >= 1 && tier() <= 5,
      reason: true,
      run: (reason) => staff.setPriceRegion(country(), tier(), reason),
      done: reload,
    });
  }

  function reset(row: PriceRegionView) {
    setCountry(row.country);
    props.ask({
      title: t`Back to the built-in tier`,
      summary: t`${nameOf(row.country)} goes back to tier ${row.built_in_tier}.`,
      reason: true,
      run: (reason) => staff.setPriceRegion(row.country, null, reason),
      done: reload,
    });
  }

  return (
    <Loaded data={list}>
      {(regions) => (
        <Box
          title={t`Prices by country`}
          testid="admin-prices"
          aside={
            <Status tone={regions.enabled ? "good" : undefined}>
              {regions.enabled ? t`On` : t`Off`}
            </Status>
          }
        >
          <Muted>
            <Trans>
              Countries not listed pay the base price (tier 1). The country is
              the billing address of the buyer's last payment, else where the
              request comes from.
            </Trans>
          </Muted>
          <Facts
            rows={regions.tiers.map(
              (percent, index) =>
                [t`Tier ${index + 1}`, `${num(percent)} %`] as [string, string],
            )}
          />
          <Show when={manages(props)}>
            <Buttons>
              <ActionButton testid="admin-price-move" onClick={() => move()}>
                <Trans>Move a country</Trans>
              </ActionButton>
            </Buttons>
          </Show>
          <Rows>
            <For each={regions.countries}>
              {(row) => (
                <li data-testid="admin-price-row">
                  <div>
                    <span class="grow">
                      <strong>{nameOf(row.country)}</strong>{" "}
                      <small dir="ltr">{row.country}</small>
                      <br />
                      <small>
                        {t`Tier ${row.tier}`} · {num(row.percent)} %
                        <Show when={row.changed}>
                          {" "}
                          · {t`built-in: tier ${row.built_in_tier}`}
                        </Show>
                      </small>
                    </span>
                    <Show when={manages(props)}>
                      <ActionButton onClick={() => move(row)}>
                        <Trans>Move</Trans>
                      </ActionButton>
                      <Show when={row.changed}>
                        <ActionButton onClick={() => reset(row)}>
                          <Trans>Reset</Trans>
                        </ActionButton>
                      </Show>
                    </Show>
                  </div>
                </li>
              )}
            </For>
          </Rows>
        </Box>
      )}
    </Loaded>
  );
}

/** One order: what it was, what happened to it, and its record */
function OrderPage(props: SectionProps & { orderId: string }) {
  const { t } = useLingui();
  const labels = useLabels();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [order, reload] = useLoad(
    props,
    () => props.orderId,
    (id) => staff.order(id),
  );
  const [amount, setAmount] = createSignal("");

  function refund(o: AdminOrder) {
    const left = o.order.amount - o.order.amount_refunded;
    setAmount("");
    actions.ask({
      title: t`Refund the order`,
      summary: `${money(left, o.order.currency)} · ${o.user_id}`,
      fields: () => (
        <Field>
          <span>
            <Trans>Amount (empty: everything that is left)</Trans>
          </span>
          <input
            type="number"
            min={0.01}
            step="0.01"
            max={left / 100}
            data-testid="admin-refund-amount"
            value={amount()}
            onInput={(e) => setAmount(e.currentTarget.value)}
          />
        </Field>
      ),
      fieldsReady: () => {
        if (!amount().trim()) return true;
        const cents = Math.round(Number(amount()) * 100);
        return Number.isFinite(cents) && cents >= 1 && cents <= left;
      },
      reason: true,
      run: (reason) =>
        staff.refund(
          o.order._id,
          reason,
          amount().trim() ? Math.round(Number(amount()) * 100) : undefined,
        ),
      done: reload,
    });
  }

  return (
    <Loaded data={order}>
      {(o) => (
        <Page
          testid="admin-order"
          back={{ label: t`Billing`, onClick: () => props.go?.("billing") }}
          title={
            <>
              {o.order.product.type} · {money(o.order.amount, o.order.currency)}
            </>
          }
          subtitle={
            <>
              <Status tone={toneOf(o.order.status)}>
                {labels.orderStatus(o.order.status)}
              </Status>
              <Show when={o.order.test}>
                <Status tone="info">{t`test`}</Status>
              </Show>
              <CopyId id={o.order._id} />
            </>
          }
          actions={
            <Show when={manages(props)}>
              <Show when={o.fulfilment === "failed"}>
                <ActionButton
                  onClick={() =>
                    actions.ask({
                      title: t`Deliver the order again`,
                      summary: o.order._id,
                      run: () => staff.deliver(o.order._id),
                      done: reload,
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
                <ActionButton
                  danger
                  testid="admin-order-refund"
                  onClick={() => refund(o)}
                >
                  <Trans>Refund</Trans>
                </ActionButton>
              </Show>
            </Show>
          }
        >
          <actions.Done />
          <Columns>
            <div>
              <Box title={t`Billing record`}>
                <BillingRecord
                  {...props}
                  ask={actions.ask}
                  order={o.order._id}
                />
              </Box>
            </div>
            <div>
              <Box title={t`The order`}>
                <Facts
                  rows={[
                    [
                      t`Account`,
                      <EntityLink to={`users/${o.user_id}`} go={props.go}>
                        {o.user_id}
                      </EntityLink>,
                    ],
                    [t`Amount`, money(o.order.amount, o.order.currency)],
                    [
                      t`Refunded`,
                      o.order.amount_refunded
                        ? money(o.order.amount_refunded, o.order.currency)
                        : undefined,
                    ],
                    [t`Quantity`, o.order.quantity],
                    [t`Kind`, o.order.kind],
                    [t`Created`, <Ago ms={o.order.created_at} />],
                    [
                      t`Paid`,
                      o.order.paid_at ? (
                        <Ago ms={o.order.paid_at} />
                      ) : undefined,
                    ],
                    [t`Delivery`, labels.delivery(o.fulfilment)],
                    [t`Delivery error`, o.fulfilment_error],
                    [t`Failure`, o.order.failure],
                    [t`Dispute`, o.dispute_status],
                    [
                      t`Withdrawal until`,
                      o.order.withdraw_until ? (
                        <Ago ms={o.order.withdraw_until} />
                      ) : undefined,
                    ],
                    [t`Payment provider`, o.order.provider],
                    [t`Payment`, o.provider_payment_id],
                    [t`Subscription`, o.provider_subscription_id],
                    [t`Invoice`, <OutLink href={o.order.invoice_url} />],
                    [t`Receipt`, <OutLink href={o.order.receipt_url} />],
                  ]}
                />
              </Box>
            </div>
          </Columns>
          <actions.Dialog />
        </Page>
      )}
    </Loaded>
  );
}

import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useTierName } from "@revolt/app/interface/discover/tiers";
import { useClient } from "@revolt/client";
import {
  Order,
  billingApi,
  formatPrice,
  isProviderUrl,
  refreshBilling,
} from "@revolt/client/billing";
import { withdrawOrder } from "@revolt/client/billingShown";
import { useTime } from "@revolt/i18n";
import { useBillingError } from "@revolt/modal/modals/billingErrors";
import { Button, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";
import type { IconName } from "@revolt/ui/icons/registry";

/**
 * Every payment and renewal, newest first
 */
export function BillingHistory(props: { version: number }) {
  const { t, i18n } = useLingui();
  const dayjs = useTime();
  const client = useClient();
  const tierName = useTierName();

  const describe = useBillingError();
  const [orders, { refetch }] = createResource(
    () => props.version,
    () => billingApi.orders(client()),
  );
  // the order being withdrawn from, after a first press asks to confirm
  const [confirming, setConfirming] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const withdrawUntil = (order: Order) =>
    (order as Order & { withdraw_until?: string }).withdraw_until;

  async function withdraw(order: Order) {
    if (confirming() !== order._id) {
      setConfirming(order._id);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await withdrawOrder(client(), order._id);
      setConfirming(undefined);
      await refreshBilling(client());
      await refetch();
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  }

  /** The picture beside a payment: what kind of thing it bought */
  const iconOf = (order: Order): IconName => {
    const type = order.product.type as string;
    if (type === "PlusGift") return "gift";
    if (type.startsWith("Discover")) return "rocket-launch";
    return "feather";
  };

  const what = (order: Order) => {
    const product = order.product;
    switch (product.type) {
      case "Plus":
        return order.kind === "Renewal"
          ? t`Zrzur Feather, monthly renewal`
          : t`Zrzur Feather, monthly`;
      case "PlusYear" as typeof product.type:
        return t`Zrzur Plus, one year`;
      case "PlusGift": {
        const name = client().users.get(product.user)?.displayName ?? "";
        return t`Feather gift for ${name}, ${product.months} months`;
      }
      case "Supercharge": {
        const name = client().servers.get(product.server)?.name ?? "";
        const count = order.quantity ?? product.quantity ?? 1;
        if (order.kind === "Renewal") return t`Wings renewal, ${name}`;
        return count > 1 ? t`${count} Wings, ${name}` : t`Wing, ${name}`;
      }
      case "DiscoverBoost": {
        const name = client().servers.get(product.server)?.name ?? "";
        const tier = tierName(product.kind);
        return t`${tier} on Discover, ${name}`;
      }
      case "BotBoost": {
        const name = client().users.get(product.bot)?.displayName ?? "";
        const tier = tierName(product.kind);
        return t`${tier} on Discover, ${name}`;
      }
      case "BotPromoted": {
        const name = client().users.get(product.bot)?.displayName ?? "";
        return t`${tierName("TopRow")} on Discover, ${name}`;
      }
      case "DiscoverPromoted": {
        const name = client().servers.get(product.server)?.name ?? "";
        return t`${tierName("TopRow")} on Discover, ${name}`;
      }
    }
  };

  const status = (order: Order) =>
    ({
      Created: t`Waiting for payment`,
      Pending: t`Waiting for payment`,
      RequiresAction: t`Needs your confirmation`,
      Processing: t`Being confirmed`,
      Paid: t`Payment received`,
      Failed:
        order.kind === "Renewal"
          ? t`Renewal payment failed`
          : t`Payment failed`,
      Cancelled: t`Cancelled`,
      Refunded: t`Refunded`,
      PartiallyRefunded: t`Partly refunded`,
      Disputed: t`Disputed`,
    })[order.status] ?? order.status;

  return (
    <SettingsSection
      title={<Trans>Billing history</Trans>}
      description={
        <Trans>Every payment and renewal. Test payments are marked.</Trans>
      }
    >
      <Show
        when={orders()?.length}
        fallback={
          <Empty>
            <Show when={!orders.loading} fallback={<Trans>Loading…</Trans>}>
              <Trans>No payments yet.</Trans>
            </Show>
          </Empty>
        }
      >
        <Show when={error()}>
          <Empty role="alert">{error()}</Empty>
        </Show>
        <List>
          <For each={orders()}>
            {(order) => (
              <Row>
                <Tile aria-hidden="true">
                  <Icon name={iconOf(order)} size={18} />
                </Tile>
                <Main>
                  <Top>
                    <What>
                      <span>{what(order)}</span>
                      <small>
                        {dayjs(order.paid_at ?? order.created_at).format("LLL")}
                        <Show when={order.test}>
                          <Test>
                            <Trans>Test</Trans>
                          </Test>
                        </Show>
                      </small>
                    </What>
                    <Amount>
                      <bdi>
                        {formatPrice(
                          order.amount,
                          order.currency,
                          i18n().locale,
                        )}
                      </bdi>
                      <Status data-status={order.status}>
                        {status(order)}
                      </Status>
                    </Amount>
                  </Top>
                  <Show
                    when={
                      isProviderUrl(order.invoice_url) ||
                      isProviderUrl(order.receipt_url) ||
                      withdrawUntil(order)
                    }
                  >
                    <Actions>
                      <Show when={isProviderUrl(order.invoice_url)}>
                        <a
                          href={order.invoice_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Icon name="file-text" size={14} />
                          <Trans>Invoice</Trans>
                        </a>
                      </Show>
                      <Show when={isProviderUrl(order.receipt_url)}>
                        <a
                          href={order.receipt_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Icon name="download-simple" size={14} />
                          <Trans>Receipt</Trans>
                        </a>
                      </Show>
                      <Show when={withdrawUntil(order)}>
                        <Withdraw>
                          <small>
                            <Trans>
                              Until {dayjs(withdrawUntil(order)).format("LL")}
                            </Trans>
                          </small>
                          <Button
                            size="sm"
                            variant={
                              confirming() === order._id ? "tonal" : "text"
                            }
                            isDisabled={busy()}
                            onPress={() => void withdraw(order)}
                          >
                            <Show
                              when={confirming() === order._id}
                              fallback={<Trans>Withdraw from contract</Trans>}
                            >
                              <Trans>Yes, withdraw</Trans>
                            </Show>
                          </Button>
                        </Withdraw>
                      </Show>
                    </Actions>
                    <Show when={confirming() === order._id}>
                      <Confirm>
                        <Trans>
                          Withdraw now? What it bought ends today, and you get
                          back the part you haven't used.
                        </Trans>
                      </Confirm>
                    </Show>
                  </Show>
                </Main>
              </Row>
            )}
          </For>
        </List>
      </Show>
    </SettingsSection>
  );
}

const Empty = styled("div", {
  base: { padding: "14px 16px", fontSize: "13px", color: "var(--z-fg-muted)" },
});

const List = styled("div", {
  base: { display: "flex", flexDirection: "column" },
});

/** One payment: an icon, what and when, the amount and its state, links */
const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    padding: "14px 16px",
    borderBottom: "1px solid var(--z-border-subtle)",
    "&:last-child": { borderBottom: "none" },
  },
});

const Tile = styled("div", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    color: "var(--z-premium, var(--z-accent))",
    background:
      "color-mix(in srgb, var(--z-premium, var(--z-accent)) 12%, transparent)",
    "--z-icon-color": "var(--z-premium, var(--z-accent))",
  },
});

const Main = styled("div", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
});

const Top = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "12px",
  },
});

const What = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: 0,
    "& > span": {
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "12px",
      color: "var(--z-fg-muted)",
    },
  },
});

const Test = styled("span", {
  base: {
    padding: "1px 6px",
    borderRadius: "var(--z-shape-pill)",
    fontSize: "10px",
    fontWeight: 700,
    color: "var(--z-status-warning, #F3B96B)",
    background: "rgb(240 178 50 / 14%)",
  },
});

const Amount = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "4px",
    flexShrink: 0,
    "& bdi": {
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

/** The state as a small pill: green paid, red failed, quiet otherwise */
const Status = styled("span", {
  base: {
    padding: "2px 8px",
    borderRadius: "var(--z-shape-pill)",
    fontSize: "11px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    color: "var(--z-fg-secondary)",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    "&[data-status=Paid]": {
      color: "var(--z-status-success, #55DCC8)",
      background:
        "color-mix(in srgb, var(--z-status-success, #55DCC8) 14%, transparent)",
    },
    "&[data-status=Refunded], &[data-status=PartiallyRefunded], &[data-status=Cancelled], &[data-status=Failed], &[data-status=Disputed]":
      {
        color: "var(--z-danger, #F27488)",
        background:
          "color-mix(in srgb, var(--z-danger, #F27488) 14%, transparent)",
      },
  },
});

/** Invoice, receipt and the right to withdraw, on one line under the payment */
const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    "& > a": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "28px",
      paddingInline: "10px",
      borderRadius: "8px",
      fontSize: "12px",
      fontWeight: 600,
      textDecoration: "none",
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      border:
        "1px solid color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
      "--z-icon-color": "var(--z-fg-secondary)",
      transition: "background-color 0.12s ease",
      "&:hover": {
        background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
      },
      "&:focus-visible": {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "1px",
      },
    },
  },
});

const Withdraw = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    marginInlineStart: "auto",
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Confirm = styled("p", {
  base: {
    margin: 0,
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
  },
});

import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type OrderProduct,
  billingPlans,
  checkoutAvailable,
  formatPrice,
  newOrderKey,
} from "@revolt/client/billing";
import { plusYear } from "@revolt/client/billingShown";
import { useTime } from "@revolt/i18n";
import { Dialog, DialogProps, Radio2 } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

import { useStartPurchase } from "./billingCheckout";
import { useBillingError } from "./billingErrors";
import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";
import { VatNote } from "./VatNote";

/**
 * Confirm starting Zrzur Plus
 */
export function PlusCheckoutModal(
  props: DialogProps & Modals & { type: "plus_checkout" },
) {
  const { t, i18n } = useLingui();
  const dayjs = useTime();
  const client = useClient();
  const describe = useBillingError();
  const startPurchase = useStartPurchase();
  const pay = usePaymentMethod();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();
  // one key per window: retries and double clicks never buy twice
  const key = newOrderKey();

  const plans = () => billingPlans();
  const price = () =>
    formatPrice(
      plans()?.plus_price ?? 0,
      plans()?.currency ?? "",
      i18n().locale,
    );
  const renews = () => dayjs().add(30, "day").format("LL");
  // monthly, or a year paid once (always the cheaper way)
  const [plan, setPlan] = createSignal<"month" | "year">("month");
  const year = () => (plan() === "year" ? plusYear() : undefined);
  const yearPrice = () =>
    formatPrice(plusYear()?.price ?? 0, plans()?.currency ?? "", i18n().locale);
  const ends = () => dayjs().add(365, "day").format("LL");

  async function confirm() {
    if (!checkoutAvailable()) return;
    setPending(true);
    setError(undefined);
    try {
      await startPurchase(
        client(),
        // the SDK doesn't know the yearly product yet
        (year() ? { type: "PlusYear" } : { type: "Plus" }) as OrderProduct,
        // one key per plan: switching plans never finds the other order
        `${key}-${plan()}`,
        pay.method(),
        pay.consent(),
      );
      props.onClose();
    } catch (err) {
      setError(describe(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      tone="premium"
      show={props.show}
      onClose={props.onClose}
      size="sm"
      title={<Trans>Get Zrzur Feather</Trans>}
      error={error()}
      isDisabled={pending()}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: checkoutAvailable() ? (
            plans()?.provider && plans()?.provider !== "test" ? (
              <Trans>Continue to payment</Trans>
            ) : (
              <Trans>Start Feather</Trans>
            )
          ) : (
            <Trans>Not open yet</Trans>
          ),
          isLoading: pending(),
          // the start-now box first, as in the gift window
          isDisabled: !checkoutAvailable() || !pay.consent(),
          onClick: () => {
            void confirm();
            return false;
          },
        },
      ]}
    >
      <Show when={plusYear()}>
        <Plans>
          <Radio2
            value={plan()}
            disabled={pending()}
            onChange={(event) =>
              setPlan(event.currentTarget.value as "month" | "year")
            }
          >
            <Radio2.Option value="month">
              <strong>{t`${price()}/month`}</strong>
              <small>
                <Trans>Monthly, cancel any time</Trans>
              </small>
            </Radio2.Option>
            <Radio2.Option value="year">
              <strong>
                {t`${yearPrice()} a year`}
                <Saving>âˆ’{plusYear()!.saving}%</Saving>
              </strong>
              <small>
                <Trans>Paid once for a year, nothing renews</Trans>
              </small>
            </Radio2.Option>
          </Radio2>
        </Plans>
      </Show>
      <Summary>
        <Show
          when={year()}
          fallback={
            <>
              <Line>
                <span>
                  <Trans>Zrzur Feather, monthly</Trans>
                </span>
                <PriceCell>
                  <bdi>{t`${price()}/month`}</bdi>
                  <VatNote />
                </PriceCell>
              </Line>
              <Line data-muted>
                <span>
                  <Trans>Next renewal</Trans>
                </span>
                <span>{renews()}</span>
              </Line>
            </>
          }
        >
          <Line>
            <span>
              <Trans>Zrzur Plus, one year</Trans>
            </span>
            <PriceCell>
              <bdi>{yearPrice()}</bdi>
              <VatNote />
            </PriceCell>
          </Line>
          <Line data-muted>
            <span>
              <Trans>Ends on</Trans>
            </span>
            <span>{ends()}</span>
          </Line>
        </Show>
        <Show when={plans()?.plus_free_supercharges}>
          <Line data-muted>
            <span>
              <Trans>Included Wings</Trans>
            </span>
            <span>{plans()!.plus_free_supercharges}</span>
          </Line>
        </Show>
      </Summary>
      <PaymentMethodPicker choice={pay} disabled={pending()} />
      <Notes>
        <For
          each={[
            ...(year()
              ? [t`Paid once. Nothing renews and nothing is charged again.`]
              : [
                  t`Renews automatically every month until you cancel.`,
                  t`Cancel any time in Settings, Subscriptions. You keep Feather until the end of the month you paid for.`,
                ]),
            ...(!checkoutAvailable()
              ? [
                  t`Purchases aren't open yet. Nothing can be bought or charged right now.`,
                ]
              : plans()?.provider && plans()?.provider !== "test"
                ? [
                    t`You pay on our payment partner's secure page. Zrzur never sees your card details.`,
                  ]
                : []),
            ...(plans()?.test_mode
              ? plans()?.provider && plans()?.provider !== "test"
                ? [
                    t`Test mode: use a test card from the payment provider. No real money is charged.`,
                  ]
                : [
                    t`Test mode: nothing is charged and no card details are needed.`,
                  ]
              : []),
          ]}
        >
          {(note) => (
            <li>
              <Icon name="check" size={14} />
              <span>{note}</span>
            </li>
          )}
        </For>
      </Notes>
    </Dialog>
  );
}

export const Summary = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "14px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    fontSize: "14px",
    border: "var(--z-box-border)",
  },
});

/** a price with its "incl. VAT" under it, at the line's end */
export const PriceCell = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    textAlign: "end",
  },
});

export const Line = styled("div", {
  base: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    color: "var(--z-fg-primary)",
    fontWeight: 600,
    "&[data-muted]": { fontWeight: 400, color: "var(--z-fg-secondary)" },
  },
});

export const Notes = styled("ul", {
  base: {
    margin: "12px 0 0",
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    fontSize: "13px",
    lineHeight: "19px",
    color: "var(--z-fg-secondary)",
    "& li": { display: "flex", gap: "8px", alignItems: "flex-start" },
    "& svg": { flexShrink: 0, marginTop: "3px", color: "var(--z-premium)" },
  },
});

const Plans = styled("fieldset", {
  base: {
    border: 0,
    padding: 0,
    margin: "0 0 14px",
    minWidth: 0,
    "& [role=radiogroup] span": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& strong": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "14px",
      color: "var(--z-fg-primary)",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

/** the year's saving, a small crimson mark */
const Saving = styled("b", {
  base: {
    padding: "1px 7px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 800,
    color: "#fff",
    background: "var(--z-premium-gradient, #D92654)",
  },
});

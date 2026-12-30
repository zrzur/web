import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  billingPlans,
  checkoutAvailable,
  formatPrice,
  giftMonthly,
  newOrderKey,
} from "@revolt/client/billing";
import { Avatar, ChoiceCards, Dialog, DialogProps } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

import { anyTextMatches, compareNames } from "@revolt/common/lib/arabicFold";
import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";
import { Line, Notes, PriceCell, Summary } from "./PlusCheckout";
import { VatNote } from "./VatNote";
import { useStartPurchase } from "./billingCheckout";
import { useBillingError } from "./billingErrors";

/**
 * Give a friend Plus for 1, 3 or 12 months in one payment
 */
export function GiftPlusModal(
  props: DialogProps & Modals & { type: "gift_plus" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const describe = useBillingError();
  const startPurchase = useStartPurchase();
  const pay = usePaymentMethod();

  const [recipient, setRecipient] = createSignal<string | undefined>(
    props.user?.id,
  );
  const [months, setMonths] = createSignal("1");
  const [note, setNote] = createSignal("");
  const [filter, setFilter] = createSignal("");
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [sent, setSent] = createSignal(false);

  const plans = () => billingPlans();
  const options = () =>
    (plans()?.gift_months ?? [1, 3, 12]).map((count) => ({
      value: String(count),
      label:
        count === 12
          ? t`1 year`
          : count === 1
            ? t`1 month`
            : t`${count} months`,
      // what that length costs, under its name
      detail: plans()
        ? formatPrice(
            giftMonthly(plans()).plus * count,
            plans()?.currency ?? "",
            i18n().locale,
          )
        : undefined,
    }));
  const total = () =>
    formatPrice(
      giftMonthly(plans()).plus * Number(months()),
      plans()?.currency ?? "",
      i18n().locale,
    );

  const friends = createMemo(() => {
    const query = filter().trim();
    return client()
      .users.filter((user) => user.relationship === "Friend" && !user.bot)
      .filter(
        (user) =>
          // the chosen friend stays in sight while searching for another
          user.id === recipient() ||
          !query ||
          anyTextMatches([user.displayName, user.username], query),
      )
      .toSorted((a, b) => compareNames(a.displayName, b.displayName));
  });

  // one order key per gift, kept while the gift stays the same: pressing
  // Send again after a lost answer finds the first order instead of paying
  // twice (as Plus checkout does); a new friend, length or note is a new gift
  const orderKey = createMemo(() => {
    recipient();
    months();
    note().trim();
    return newOrderKey();
  });

  const selected = () =>
    recipient() ? client().users.get(recipient()!) : undefined;

  async function send() {
    if (!recipient()) return;
    setPending(true);
    setError(undefined);
    try {
      const result = await startPurchase(
        client(),
        {
          type: "PlusGift",
          user: recipient()!,
          months: Number(months()),
          note: note().trim() || undefined,
        },
        orderKey(),
        pay.method(),
        pay.consent(),
      );
      if (result === "checkout") props.onClose();
      else setSent(true);
    } catch (err) {
      setError(describe(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      tone="premium"
      iconName="gift"
      show={props.show}
      onClose={props.onClose}
      size="md"
      title={<Trans>Gift Feather to a friend</Trans>}
      description={
        <Trans>
          One payment, straight onto their account, with a note from you. If
          they already have Feather, the time is added on.
        </Trans>
      }
      error={error()}
      isDisabled={pending()}
      actions={
        sent()
          ? [{ text: <Trans>Done</Trans> }]
          : [
              { text: <Trans>Cancel</Trans> },
              {
                text: <Trans>Send gift for {total()}</Trans>,
                isLoading: pending(),
                // the start-now box first: pressing before it only showed
                // an error (as in the Feather checkout)
                isDisabled:
                  !recipient() || !checkoutAvailable() || !pay.consent(),
                onClick: () => {
                  void send();
                  return false;
                },
              },
            ]
      }
    >
      <Show
        when={!sent()}
        fallback={
          <SentBox>
            <Icon name="gift" size={28} />
            <strong>
              <Trans>Gift sent</Trans>
            </strong>
            <span>
              <Trans>
                {selected()?.displayName} now has Zrzur Feather. They'll see
                your note in their subscriptions.
              </Trans>
            </span>
          </SentBox>
        }
      >
        <Body>
          <Label data-field-label>
            <Trans>Who is it for?</Trans>
          </Label>
          {/* search and list are one box, as in the other windows: the
              field no longer sits in a lighter tone over a darker list
              (owner, 2026-12-06) */}
          <Picker>
            <SearchRow>
              <Icon name="magnifying-glass" size={16} />
              <Search
                type="search"
                value={filter()}
                placeholder={t`Search friends`}
                aria-label={t`Search friends`}
                onInput={(e) => setFilter(e.currentTarget.value)}
              />
            </SearchRow>
            <Friends role="radiogroup" aria-label={t`Friends`}>
              <Show
                when={friends().length}
                fallback={
                  <Empty>
                    <Trans>
                      No friends to show. Add someone as a friend first.
                    </Trans>
                  </Empty>
                }
              >
                <For each={friends()}>
                  {(user) => (
                    <Friend
                      type="button"
                      role="radio"
                      aria-checked={recipient() === user.id}
                      data-selected={recipient() === user.id}
                      onClick={() => setRecipient(user.id)}
                    >
                      <Avatar
                        src={user.animatedAvatarURL}
                        fallback={user.displayName}
                        size={28}
                      />
                      <FriendName>
                        <span>{user.displayName}</span>
                        <small>{user.username}</small>
                      </FriendName>
                      <Show when={recipient() === user.id}>
                        <Chosen aria-hidden="true">
                          <Icon name="check" size={12} />
                        </Chosen>
                      </Show>
                    </Friend>
                  )}
                </For>
              </Show>
            </Friends>
          </Picker>

          <Label data-field-label>
            <Trans>How long?</Trans>
          </Label>
          <ChoiceCards
            value={months()}
            options={options()}
            onChange={setMonths}
            aria-label={t`Gift length`}
          />

          <Label data-field-label for="gift-note">
            <Trans>Note (optional)</Trans>
          </Label>
          <Note
            id="gift-note"
            maxLength={200}
            rows={2}
            value={note()}
            placeholder={t`Happy birthday!`}
            onInput={(e) => setNote(e.currentTarget.value)}
          />

          <Summary>
            <Line>
              <span>
                <Trans>Total, paid once</Trans>
              </span>
              <PriceCell>
                <bdi>{total()}</bdi>
                <VatNote />
              </PriceCell>
            </Line>
          </Summary>
          <PaymentMethodPicker choice={pay} disabled={pending()} />
          <Notes>
            <li>
              <Icon name="check" size={14} />
              <span>
                <Trans>Gifts don't renew. Nothing more is charged later.</Trans>
              </span>
            </li>
            <Show when={!checkoutAvailable()}>
              <li>
                <Icon name="check" size={14} />
                <span>
                  <Trans>
                    Purchases aren't open yet. Nothing can be bought or charged
                    right now.
                  </Trans>
                </span>
              </li>
            </Show>
            <Show when={plans()?.test_mode}>
              <li>
                <Icon name="check" size={14} />
                <span>
                  <Trans>Test mode: no real money is charged.</Trans>
                </span>
              </li>
            </Show>
          </Notes>
        </Body>
      </Show>
    </Dialog>
  );
}

const Body = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Label = styled("label", {
  base: {
    marginTop: "6px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
  },
});

/** one box: the search on top, the friends under it */
const Picker = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
  },
});

const SearchRow = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    paddingInline: "12px",
    borderBlockEnd:
      "1px solid color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    "--z-icon-color": "var(--z-fg-muted)",
    "&:focus-within": { "--z-icon-color": "var(--z-fg-secondary)" },
  },
});

const Search = styled("input", {
  base: {
    flex: 1,
    minWidth: 0,
    height: "40px",
    padding: 0,
    border: "none",
    background: "transparent",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    outline: "none",
    "&::placeholder": { color: "var(--z-fg-muted)" },
  },
});

/** rows with room between them and a hairline, so each friend stands apart */
const Friends = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    maxHeight: "208px",
    overflowY: "auto",
    padding: "6px",
    "& > button + button": {
      position: "relative",
      "&::before": {
        content: '""',
        position: "absolute",
        insetInline: "10px",
        insetBlockStart: "-3px",
        height: "1px",
        background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      },
    },
  },
});

const Friend = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "48px",
    padding: "6px 10px",
    border: "1px solid transparent",
    borderRadius: "10px",
    background: "transparent",
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    textAlign: "start",
    "&:hover": {
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    },
    "&[data-selected=true]": {
      borderColor: "var(--z-accent)",
      background: "color-mix(in srgb, var(--z-accent) 7%, transparent)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
  },
});

/** the friend chosen: the filled mark of the other choices */
const Chosen = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "20px",
    height: "20px",
    borderRadius: "50%",
    background: "var(--z-accent)",
    "--z-icon-color": "var(--z-on-accent, #fff)",
  },
});

const FriendName = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    fontSize: "14px",
    "& > span": { fontWeight: 600 },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Empty = styled("div", {
  base: { padding: "12px", fontSize: "13px", color: "var(--z-fg-muted)" },
});

/** a field like the search above it, not a box (owner, 2026-12-06) */
const Note = styled("textarea", {
  base: {
    resize: "none",
    padding: "8px 10px",
    borderRadius: "8px",
    border: "1px solid var(--z-field-border)",
    background: "var(--z-field-bg)",
    boxShadow: "var(--z-field-shadow)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    fontFamily: "inherit",
    outline: "none",
    "&:focus-visible": { borderColor: "var(--z-accent)" },
  },
});

const SentBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    padding: "16px 8px",
    color: "var(--z-fg-secondary)",
    "& svg": { color: "var(--z-premium)" },
    "& strong": { fontSize: "16px", color: "var(--z-fg-primary)" },
  },
});

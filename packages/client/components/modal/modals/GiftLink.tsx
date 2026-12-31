import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type GiftCode,
  type GiftItem,
  billingApi,
  billingPlans,
  checkoutAvailable,
  formatPrice,
  giftPrice,
  newOrderKey,
} from "@revolt/client/billing";
import { anyTextMatches, compareNames } from "@revolt/common/lib/arabicFold";
import { Avatar, ChoiceCards, Dialog, DialogProps } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";
import { Line, Notes, PriceCell, Summary } from "./PlusCheckout";
import { VatNote } from "./VatNote";
import { useStartPurchase } from "./billingCheckout";
import { useBillingError } from "./billingErrors";

/**
 * Buy a gift link (P7-14): Feather or Wings, paid once, given by a link
 * that anyone can redeem once. Once paid, the link can be copied or sent to
 * a friend in a direct message, where it shows as a gift card.
 */
export function GiftLinkModal(
  props: DialogProps & Modals & { type: "gift_link" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const describe = useBillingError();
  const startPurchase = useStartPurchase();
  const pay = usePaymentMethod();

  const [kind, setKind] = createSignal<"Plus" | "Wings">(props.kind ?? "Plus");
  const [months, setMonths] = createSignal("1");
  const [count, setCount] = createSignal(1);
  const [note, setNote] = createSignal("");
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [gift, setGift] = createSignal<GiftCode>();
  const [copied, setCopied] = createSignal(false);
  const [sentTo, setSentTo] = createSignal<string>();
  const [filter, setFilter] = createSignal("");

  const plans = () => billingPlans();
  const maxWings = () =>
    plans()?.products?.find((product) => product.id === "feather")
      ?.max_quantity ?? 5;

  const item = (): GiftItem =>
    kind() === "Plus"
      ? { type: "Plus", months: Number(months()) }
      : { type: "Wings", count: count(), months: Number(months()) };

  const money = (minor: number) =>
    formatPrice(minor, plans()?.currency ?? "", i18n().locale);

  const lengths = () =>
    (plans()?.gift_months ?? [1, 3, 12]).map((length) => ({
      value: String(length),
      label:
        length === 12
          ? t`1 year`
          : length === 1
            ? t`1 month`
            : t`${length} months`,
      detail: plans()
        ? money(
            giftPrice(
              kind() === "Plus"
                ? { type: "Plus", months: length }
                : { type: "Wings", count: count(), months: length },
              plans(),
            ),
          )
        : undefined,
    }));

  const total = () => money(giftPrice(item(), plans()));

  // one order key per gift, kept while the gift stays the same (as the
  // Feather gift): pressing Buy again after a lost answer finds that order
  const orderKey = createMemo(() => {
    kind();
    months();
    count();
    note().trim();
    return newOrderKey();
  });

  async function buy() {
    setPending(true);
    setError(undefined);
    const started = Date.now();
    try {
      const result = await startPurchase(
        client(),
        {
          type: "GiftCode",
          item: item(),
          note: note().trim() || undefined,
        } as never,
        orderKey(),
        pay.method(),
        pay.consent(),
      );
      if (result === "checkout") {
        // paid at the provider: the link waits under Subscriptions
        props.onClose();
        return;
      }
      const codes = await billingApi.gifts(client());
      const made = codes.find(
        (code) =>
          code.state === "Open" &&
          new Date(code.created_at).getTime() >= started - 60_000,
      );
      if (made) setGift(made);
      else setError(t`The gift was paid. Its link is under Subscriptions.`);
    } catch (err) {
      setError(describe(err));
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    if (!gift()) return;
    await navigator.clipboard?.writeText(gift()!.url);
    setCopied(true);
  }

  const friends = createMemo(() => {
    const query = filter().trim();
    return client()
      .users.filter((user) => user.relationship === "Friend" && !user.bot)
      .filter(
        (user) =>
          !query || anyTextMatches([user.displayName, user.username], query),
      )
      .toSorted((a, b) => compareNames(a.displayName, b.displayName));
  });

  async function sendTo(userId: string) {
    const user = client().users.get(userId);
    if (!user || !gift()) return;
    setError(undefined);
    try {
      const channel = await user.openDM();
      await channel.sendMessage({ content: gift()!.url });
      setSentTo(user.displayName);
    } catch (err) {
      setError(describe(err));
    }
  }

  return (
    <Dialog
      tone="premium"
      iconName="gift"
      show={props.show}
      onClose={props.onClose}
      size="md"
      title={
        gift() ? <Trans>Your gift link</Trans> : <Trans>Buy a gift link</Trans>
      }
      description={
        gift() ? (
          <Trans>
            Anyone with this link can redeem it once. Send it to the person it
            is for.
          </Trans>
        ) : (
          <Trans>
            Paid once. You get a link to send; whoever opens it first gets the
            gift.
          </Trans>
        )
      }
      error={error()}
      isDisabled={pending()}
      actions={
        gift()
          ? [{ text: <Trans>Done</Trans> }]
          : [
              { text: <Trans>Cancel</Trans> },
              {
                text: <Trans>Buy for {total()}</Trans>,
                isLoading: pending(),
                isDisabled: !checkoutAvailable() || !pay.consent(),
                onClick: () => {
                  void buy();
                  return false;
                },
              },
            ]
      }
    >
      <Show
        when={!gift()}
        fallback={
          <Body>
            <LinkRow>
              <LinkText dir="ltr">{gift()!.url}</LinkText>
              <CopyButton type="button" onClick={() => void copy()}>
                <Icon name={copied() ? "check" : "copy"} size={16} />
                {copied() ? <Trans>Copied</Trans> : <Trans>Copy</Trans>}
              </CopyButton>
            </LinkRow>
            <Label data-field-label>
              <Trans>Send it to a friend</Trans>
            </Label>
            <Show when={sentTo()}>
              <SentLine role="status">
                <Icon name="check" size={14} />
                <Trans>Sent to {sentTo()}.</Trans>
              </SentLine>
            </Show>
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
              <Friends>
                <Show
                  when={friends().length}
                  fallback={
                    <Empty>
                      <Trans>
                        No friends to show. Copy the link and share it yourself.
                      </Trans>
                    </Empty>
                  }
                >
                  <For each={friends()}>
                    {(user) => (
                      <Friend>
                        <Avatar
                          src={user.animatedAvatarURL}
                          fallback={user.displayName}
                          size={28}
                        />
                        <FriendName>
                          <span>{user.displayName}</span>
                          <small>{user.username}</small>
                        </FriendName>
                        <SendButton
                          type="button"
                          disabled={!!sentTo()}
                          onClick={() => void sendTo(user.id)}
                        >
                          <Trans>Send</Trans>
                        </SendButton>
                      </Friend>
                    )}
                  </For>
                </Show>
              </Friends>
            </Picker>
          </Body>
        }
      >
        <Body>
          <Label data-field-label>
            <Trans>What is it?</Trans>
          </Label>
          <ChoiceCards
            value={kind()}
            options={[
              {
                value: "Plus",
                label: t`Zrzur Feather`,
                detail: t`For one person`,
              },
              {
                value: "Wings",
                label: t`Wings`,
                detail: t`For a server or a team`,
              },
            ]}
            onChange={setKind}
            aria-label={t`Gift`}
          />

          <Show when={kind() === "Wings"}>
            <Label data-field-label for="gift-wings">
              <Trans>How many Wings?</Trans>
            </Label>
            <Stepper>
              <StepButton
                type="button"
                aria-label={t`Fewer`}
                disabled={count() <= 1}
                onClick={() => setCount((n) => Math.max(1, n - 1))}
              >
                <Icon name="minus" size={14} />
              </StepButton>
              <Count id="gift-wings" aria-live="polite">
                {count()}
              </Count>
              <StepButton
                type="button"
                aria-label={t`More`}
                disabled={count() >= maxWings()}
                onClick={() => setCount((n) => Math.min(maxWings(), n + 1))}
              >
                <Icon name="plus" size={14} />
              </StepButton>
            </Stepper>
          </Show>

          <Label data-field-label>
            <Trans>How long?</Trans>
          </Label>
          <ChoiceCards
            value={months()}
            options={lengths()}
            onChange={setMonths}
            aria-label={t`Gift length`}
          />

          <Label data-field-label for="gift-link-note">
            <Trans>Note (optional)</Trans>
          </Label>
          <Note
            id="gift-link-note"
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

const LinkRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    // the same box as an invite's link
    minHeight: "44px",
    paddingBlock: "4px",
    paddingInline: "14px 4px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
  },
});

const LinkText = styled("code", {
  base: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
  },
});

const CopyButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "34px",
    minWidth: "84px",
    paddingInline: "14px",
    borderRadius: "calc(var(--z-box-radius) - 5px)",
    border: "none",
    background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "background-color .15s ease, transform .1s ease",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 16%, transparent)",
    },
    "&:active": { transform: "scale(0.97)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const SentLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
  },
});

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

const Friends = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    maxHeight: "208px",
    overflowY: "auto",
    padding: "6px",
  },
});

const Friend = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "44px",
    padding: "4px 6px 4px 10px",
    borderRadius: "8px",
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

const SendButton = styled("button", {
  base: {
    height: "28px",
    paddingInline: "12px",
    borderRadius: "6px",
    border: "1px solid var(--z-field-border)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
    "&:disabled": { opacity: 0.5, cursor: "default" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const Empty = styled("div", {
  base: { padding: "12px", fontSize: "13px", color: "var(--z-fg-muted)" },
});

const Stepper = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: "4px",
    padding: "3px",
    borderRadius: "8px",
    border: "1px solid var(--z-field-border)",
  },
});

const StepButton = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "6px",
    border: "none",
    background: "transparent",
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    "&:disabled": { opacity: 0.4, cursor: "default" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const Count = styled("output", {
  base: {
    minWidth: "28px",
    textAlign: "center",
    fontSize: "14px",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },
});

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

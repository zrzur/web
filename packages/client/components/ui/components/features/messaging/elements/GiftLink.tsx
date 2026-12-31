import { Match, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/solid-query";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type GiftCode,
  type GiftItem,
  billingApi,
  refreshBilling,
} from "@revolt/client/billing";
import { useModals } from "@revolt/modal";
import { Button, CircularProgress } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * What a gift gives, in words: "Zrzur Feather, 3 months" or "2 Wings,
 * 1 month"
 */
export function useGiftName() {
  const { t } = useLingui();
  return (item: GiftItem) => {
    const length =
      item.months === 12
        ? t`1 year`
        : item.months === 1
          ? t`1 month`
          : t`${item.months} months`;
    if (item.type === "Plus") return t`Zrzur Feather, ${length}`;
    return item.count === 1
      ? t`1 Wing, ${length}`
      : t`${item.count} Wings, ${length}`;
  };
}

/**
 * Card for a gift link posted in chat (P7-14): what it gives, from whom,
 * and Redeem. A used or refunded link says so; the buyer sees their own
 * link as waiting.
 */
export function GiftLink(props: { code: string }) {
  const client = useClient();
  const queries = useQueryClient();
  const { showError } = useModals();
  const name = useGiftName();

  const query = useQuery(() => ({
    queryKey: ["gift", props.code],
    queryFn: () => billingApi.gift(client(), props.code),
    retry: false,
    refetchOnWindowFocus: false,
  }));

  const redeem = useMutation(() => ({
    mutationFn: () => billingApi.redeemGift(client(), props.code),
    onSuccess(gift) {
      queries.setQueryData(["gift", props.code], gift);
      refreshBilling(client());
    },
    onError(error) {
      showError(error);
      void query.refetch();
    },
  }));

  const mine = (gift: GiftCode) => gift.from === client().user?.id;
  const giver = (gift: GiftCode) =>
    client().users.get(gift.from)?.displayName ?? "";

  return (
    <Base data-gift-card data-state={query.data?.state ?? "loading"}>
      <Switch
        fallback={
          <>
            <CircularProgress />
            <Line>
              <Trans>Loading…</Trans>
            </Line>
          </>
        }
      >
        <Match when={query.isError}>
          <Info>
            <Name>
              <span>
                <Trans>Gift link</Trans>
              </span>
            </Name>
            <Line>
              <Trans>This gift link doesn't exist.</Trans>
            </Line>
          </Info>
        </Match>
        <Match when={query.data}>
          {(gift) => (
            <>
              <span class={giftIcon} aria-hidden="true">
                <Icon name="gift" size={28} />
              </span>
              <Info>
                <Name>
                  <span>{name(gift().item)}</span>
                </Name>
                <Line>
                  <Switch
                    fallback={
                      <Trans>A gift from {giver(gift())}</Trans>
                    }
                  >
                    <Match when={gift().state === "Revoked"}>
                      <Trans>This gift was refunded.</Trans>
                    </Match>
                    <Match
                      when={
                        gift().state === "Redeemed" &&
                        gift().redeemed_by === client().user?.id
                      }
                    >
                      <Trans>You redeemed this gift.</Trans>
                    </Match>
                    <Match when={gift().state === "Redeemed"}>
                      <Trans>Someone redeemed this gift already.</Trans>
                    </Match>
                    <Match when={mine(gift())}>
                      <Trans>Your gift, waiting to be redeemed</Trans>
                    </Match>
                  </Switch>
                </Line>
                <Switch>
                  <Match when={gift().note && gift().state === "Open"}>
                    <Note>“{gift().note}”</Note>
                  </Match>
                </Switch>
              </Info>
              <Switch>
                <Match when={gift().state === "Open"}>
                  <div class={action}>
                    <Button
                      isDisabled={redeem.isPending}
                      onPress={() => redeem.mutate()}
                    >
                      <Trans>Redeem</Trans>
                    </Button>
                  </div>
                </Match>
              </Switch>
            </>
          )}
        </Match>
      </Switch>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "12px",
    // the width of every link card (event, gift, bot)
    width: "432px",
    maxWidth: "100%",
    minHeight: "72px",
    marginBlock: "4px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    _phone: { padding: "12px", rowGap: "12px" },
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
  },
});

/** the gift mark on its own, no coloured square behind it */
const giftIcon = css({
  display: "grid",
  placeItems: "center",
  flexShrink: 0,
  width: "40px",
  "--z-icon-color": "var(--z-premium, var(--z-accent))",
  color: "var(--z-premium, var(--z-accent))",
});

const action = css({
  flexShrink: 0,
  marginInlineStart: "auto",
  _phone: {
    flexBasis: "100%",
    marginInlineStart: 0,
    "& > button": { width: "100%", minHeight: "44px" },
  },
});

const Info = styled("div", {
  base: {
    flex: "1 1 160px",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

const Name = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    fontVariantNumeric: "tabular-nums",
    "& > span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Line = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
    lineClamp: 2,
  },
});

const Note = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    lineClamp: 2,
    unicodeBidi: "plaintext",
  },
});

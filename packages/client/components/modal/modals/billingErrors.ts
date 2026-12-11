import { useLingui } from "@lingui/solid/macro";

import { useError } from "@revolt/i18n";

/** What a billing error is about, when the window knows it */
export type BillingErrorContext = {
  /** the purchase is for a bot (Discover promotion of a bot) */
  target?: "server" | "bot";
};

/**
 * Turn a billing API error into a sentence
 */
export function useBillingError() {
  const { t } = useLingui();
  const describeError = useError();

  return (error: unknown, context: BillingErrorContext = {}) => {
    let type: string | undefined;
    let feature: string | undefined;
    let level: number | undefined;
    let field: string | undefined;
    try {
      const parsed = (typeof error === "string" ? JSON.parse(error) : error) as
        | { type?: string; feature?: string; level?: number; error?: string }
        | undefined;
      type = parsed?.type;
      feature = parsed?.feature;
      level = typeof parsed?.level === "number" ? parsed.level : undefined;
      field = typeof parsed?.error === "string" ? parsed.error : undefined;
    } catch {
      type = undefined;
    }

    switch (type) {
      case "FeatureDisabled":
        return feature === "billing_checkout"
          ? t`Purchases aren't open yet. Nothing was charged.`
          : t`Purchases aren't available right now.`;
      case "ProxyError":
        return t`The payment provider couldn't be reached. Nothing was charged; try again in a moment.`;
      case "BadCheckout":
        return t`The payment page address looked wrong, so it wasn't opened. Try again.`;
      case "NotFound":
        return t`That couldn't be found. It may have changed, try again.`;
      case "InvalidOperation":
        return t`That can't be done right now.`;
      case "IsBot":
        return t`Bots can't have Feather.`;
      case "UnknownUser":
        return t`That user couldn't be found.`;
      case "Blocked":
        return t`You can't send a gift to this person.`;
      case "TooManySupercharges":
        return t`You have as many Wings as one member can hold.`;
      case "GiftCodeUsed":
        return t`This gift link was redeemed already, or refunded.`;
      case "PromotionSlotsFull":
        return t`Every place is taken and the line is too long right now. Nothing was charged. Try again later.`;
      case "NotOnDiscover":
        return context.target === "bot"
          ? t`This bot has to be public and listed on Discover first.`
          : t`This server has to be approved for Discover first.`;
      case "AgeRequirementNotMet":
        return t`Purchases are for people aged 16 or older. You can check the month and year of birth you gave in Settings, My account.`;
      case "LevelRequired":
        return level === undefined
          ? t`This server needs a higher Wings level for this.`
          : t`This server needs Wings level ${level} for this.`;
      case "TeamsDisabled":
        return t`Teams are off at the moment, so Wings can't go to a team.`;
      case "FailedValidation":
        switch (field) {
          case "start_now_consent":
            return t`Tick the box to start right away, then try again.`;
          case "quantity":
            return t`That's more Wings than one purchase can hold.`;
          case "note is too long":
            return t`The gift note is too long. Keep it under 200 characters.`;
          default:
            return t`Something in the purchase wasn't accepted. Check it and try again.`;
        }
      case "Refunded":
        return t`Payment went through but this couldn't be delivered any more, so it was refunded.`;
      case "ConsentNeeded":
        return t`Tick the box to start right away, then try again.`;
      case "OrderCancelled":
        return t`This purchase was cancelled. Start it again.`;
      case "TooManyBotCreations":
        return describeError(error);
      case "MissingPermission":
        return t`You need the Manage Server permission for this.`;
      default:
        return t`Something went wrong. Try again.`;
    }
  };
}

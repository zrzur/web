import { describe, expect, it } from "vitest";

import { type BillingPlans, giftMonthly, giftPrice } from "./billing";

// Gifts can be passed on: they cost the base price in every country, as the
// server charges them, never the buyer's regional price.

const plans = (extra: Record<string, unknown>) =>
  ({
    plus_price: 200,
    supercharge_price: 120,
    price_percent: 40,
    ...extra,
  }) as unknown as BillingPlans;

describe("gift prices", () => {
  it("use the base prices the server sends for gifts", () => {
    const regional = plans({
      gift_plus_price: 499,
      gift_supercharge_price: 299,
    });
    expect(giftMonthly(regional)).toEqual({ plus: 499, supercharge: 299 });
    expect(giftPrice({ type: "Plus", months: 3 }, regional)).toBe(1497);
    expect(giftPrice({ type: "Wings", count: 2, months: 1 }, regional)).toBe(
      598,
    );
  });

  it("fall back to the shown prices on older servers", () => {
    const older = plans({});
    expect(giftMonthly(older)).toEqual({ plus: 200, supercharge: 120 });
    expect(giftPrice({ type: "Plus", months: 1 }, older)).toBe(200);
  });

  it("are nothing before the plans load", () => {
    expect(giftPrice({ type: "Plus", months: 1 }, undefined)).toBe(0);
  });
});

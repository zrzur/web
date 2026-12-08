import { describe, expect, it } from "vitest";

import { giveBlocked } from "./wingsGive";

const buy = {
  pending: false,
  unplaced: 0,
  checkoutOpen: true,
  consent: false,
  plansLoaded: true,
};

describe("the Wings give button", () => {
  it("stays off until the start-now box is ticked", () => {
    expect(giveBlocked(buy)).toBe(true);
    expect(giveBlocked({ ...buy, consent: true })).toBe(false);
  });

  it("stays off while purchases aren't open or the price isn't known", () => {
    expect(giveBlocked({ ...buy, consent: true, checkoutOpen: false })).toBe(
      true,
    );
    expect(giveBlocked({ ...buy, consent: true, plansLoaded: false })).toBe(
      true,
    );
  });

  it("places a Wing you already have without the box", () => {
    expect(giveBlocked({ ...buy, unplaced: 1, checkoutOpen: false })).toBe(
      false,
    );
    expect(giveBlocked({ ...buy, unplaced: 1, pending: true })).toBe(true);
  });
});

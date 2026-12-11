import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/components/design", () => ({
  Button: (props: { children?: unknown; onPress?: () => void; isDisabled?: boolean }) => (
    <button type="button" disabled={props.isDisabled} onClick={() => props.onPress?.()}>
      {props.children as never}
    </button>
  ),
  CircularProgress: () => <span />,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
const showError = vi.fn();
vi.mock("@revolt/modal", () => ({ useModals: () => ({ showError }) }));
const me = { id: "me" };
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    user: me,
    users: { get: (id: string) => (id === "giver" ? { displayName: "Maher" } : undefined) },
  }),
}));
const billing = vi.hoisted(() => ({ gift: vi.fn(), redeemGift: vi.fn() }));
const refreshBilling = vi.hoisted(() => vi.fn());
vi.mock("@revolt/client/billing", () => ({ billingApi: billing, refreshBilling }));

import { GiftLink } from "./GiftLink";

const gift = (change: object = {}) => ({
  code: "ABCDEFGHJKMNPQRS",
  item: { type: "Wings", count: 2, months: 1 },
  from: "giver",
  note: "for the raid nights",
  created_at: "2026-12-11T10:00:00Z",
  state: "Open",
  test: true,
  url: "https://app.zrzur.com/gift/ABCDEFGHJKMNPQRS",
  ...change,
});

let dispose: (() => void) | undefined;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = () => document.body.textContent ?? "";

function mount() {
  const queries = new QueryClient();
  dispose = render(
    () => (
      <QueryClientProvider client={queries}>
        <I18nProvider i18n={i18n}>
          <GiftLink code="ABCDEFGHJKMNPQRS" />
        </I18nProvider>
      </QueryClientProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  Object.values(billing).forEach((fn) => fn.mockReset());
  showError.mockReset();
});
afterEach(() => dispose?.());

describe("GiftLink card", () => {
  it("shows the gift and redeems it once", async () => {
    billing.gift.mockResolvedValue(gift());
    billing.redeemGift.mockResolvedValue(gift({ state: "Redeemed", redeemed_by: "me" }));
    mount();
    await flush();
    await flush();
    expect(text()).toContain("2 Wings, 1 month");
    expect(text()).toContain("A gift from Maher");
    expect(text()).toContain("for the raid nights");
    document.querySelector("button")!.click();
    await flush();
    await flush();
    expect(billing.redeemGift).toHaveBeenCalledTimes(1);
    expect(text()).toContain("You redeemed this gift.");
    expect(document.querySelector("button")).toBeNull();
    expect(refreshBilling).toHaveBeenCalled();
  });

  it("says when a gift is used, refunded or unknown", async () => {
    billing.gift.mockResolvedValue(gift({ state: "Redeemed", redeemed_by: undefined }));
    mount();
    await flush();
    await flush();
    expect(text()).toContain("Someone redeemed this gift already.");
    dispose?.();
    document.body.replaceChildren(document.createElement("div"));

    billing.gift.mockResolvedValue(gift({ state: "Revoked" }));
    mount();
    await flush();
    await flush();
    expect(text()).toContain("This gift was refunded.");
    expect(text()).not.toContain("for the raid nights");
    dispose?.();
    document.body.replaceChildren(document.createElement("div"));

    billing.gift.mockRejectedValue(new Error("NotFound"));
    mount();
    await flush();
    await flush();
    expect(text()).toContain("This gift link doesn't exist.");
  });
});

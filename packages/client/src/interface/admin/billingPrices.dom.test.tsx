import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));
vi.mock("@revolt/ui/components/design/FloatingSelect", () => ({
  FloatingSelect: () => <span />,
}));
vi.mock("@revolt/ui/components/design/Menu", () => ({
  MenuItem: () => <span />,
}));

import { BillingSection } from "./billingView";

let dispose: (() => void) | undefined;

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
});

type Reply = (method: string, path: string, body?: unknown) => unknown;

function mount(
  answer: Reply,
  view: (api: never, go: (to: string) => void) => JSX.Element,
) {
  const calls: [string, string, unknown][] = [];
  const call = vi.fn(async (method: string, path: string, body?: unknown) => {
    calls.push([method, path, body]);
    return answer(method, path, body);
  });
  const stepUp = vi.fn(async () => ({ step_up_until: 0 }));
  const go = vi.fn();
  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        {view({ call, stepUp } as never, go)}
      </I18nProvider>
    ),
    root,
  );
  return { calls, go, stepUp };
}

const all = (id: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];
const one = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

const SUMMARY = {
  mode: "sandbox",
  provider: "stripe",
  live_gate: [],
  webhooks_failed: 0,
  webhooks_pending: 0,
  open_issues: 0,
};
const PRICES = {
  enabled: true,
  tiers: [100, 85, 70, 55, 40],
  countries: [
    { country: "EG", tier: 5, percent: 40, built_in_tier: 5, changed: false },
    { country: "PL", tier: 1, percent: 100, built_in_tier: 2, changed: true },
  ],
};

function billing(permissions: string[]) {
  return mount(
    (_, p) => {
      if (p === "/staff/billing/summary") return SUMMARY;
      if (p === "/staff/billing/prices") return PRICES;
      return [];
    },
    (api, go) => (
      <BillingSection
        api={api}
        onEnded={() => undefined}
        permissions={permissions}
        go={go}
      />
    ),
  );
}

async function openPrices() {
  await vi.waitFor(() =>
    expect(
      [...document.querySelectorAll("button")].some(
        (b) => b.textContent === "Prices by country",
      ),
    ).toBe(true),
  );
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent === "Prices by country")!
    .click();
  await vi.waitFor(() => expect(all("admin-price-row")).toHaveLength(2));
}

describe("Prices by country", () => {
  it("lists each country's tier and share, read only", async () => {
    const { calls } = billing(["platform.billing.read"]);
    await openPrices();
    expect(calls.some(([m, p]) => m === "get" && p === "/staff/billing/prices")).toBe(true);
    const [egypt, poland] = all("admin-price-row");
    expect(egypt.textContent).toContain("Tier 5");
    expect(egypt.textContent).toContain("40 %");
    expect(poland.textContent).toContain("built-in: tier 2");
    expect(one("admin-price-move")).toBeNull();
  });

  it("offers to move a country to someone who manages billing", async () => {
    billing(["platform.billing.read", "platform.billing.manage"]);
    await openPrices();
    expect(one("admin-price-move")).not.toBeNull();
    const reset = [...all("admin-price-row")[1].querySelectorAll("button")].map(
      (b) => b.textContent,
    );
    expect(reset).toContain("Reset");
  });
});

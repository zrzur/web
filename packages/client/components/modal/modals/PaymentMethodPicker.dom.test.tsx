import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The start-now box (EU withdrawal right) asks for what really happens: a
// place bought now starts right away; one that joins the line starts when
// a place frees up, so it does not say "right away".

vi.mock("@revolt/client/billing", () => ({
  billingPlans: () => ({ available: true }),
  checkoutAvailable: () => true,
  paymentMethods: () => ["stripe"],
}));
vi.mock("@revolt/ui", () => ({ Radio2: () => null }));
vi.mock("@revolt/ui/components/design/Checkbox", () => ({
  Checkbox: (props: { children?: JSX.Element }) => (
    <label>
      <input type="checkbox" />
      <span>{props.children}</span>
    </label>
  ),
}));

import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";

let dispose: (() => void) | undefined;

function open(startsLater: boolean) {
  document.body.innerHTML = "<div></div>";
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        {(() => {
          const choice = usePaymentMethod();
          return (
            <PaymentMethodPicker choice={choice} startsLater={startsLater} />
          );
        })()}
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const consentText = () =>
  document.querySelector("[data-start-now-consent]")?.textContent ?? "";

beforeEach(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
afterEach(() => dispose?.());

describe("the start-now box", () => {
  it("asks to start right away for a place that starts now", () => {
    open(false);
    expect(consentText()).toContain("Start right away");
  });

  it("asks for the start when a place frees up for one in line", () => {
    open(true);
    expect(consentText()).not.toContain("right away");
    expect(consentText()).toContain("as soon as a place frees up");
  });
});

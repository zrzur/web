import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/i18n", () => ({ useError: () => () => "generic" }));

import { type BillingErrorContext, useBillingError } from "./billingErrors";

/** the sentence for one error, as a purchase window would show it */
function sentence(error: unknown, context?: BillingErrorContext) {
  let text = "";
  document.body.innerHTML = "<div></div>";
  const dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        {(() => {
          text = useBillingError()(error, context);
          return null;
        })()}
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  dispose();
  return text;
}

beforeEach(() => i18n.loadAndActivate({ locale: "en", messages: {} }));

describe("billing errors in plain words", () => {
  it("says bot or server for NotOnDiscover", () => {
    expect(sentence({ type: "NotOnDiscover" })).toContain("This server");
    expect(sentence({ type: "NotOnDiscover" }, { target: "bot" })).toContain(
      "This bot",
    );
  });

  it("points to where the age is set", () => {
    expect(sentence({ type: "AgeRequirementNotMet" })).toContain(
      "Settings, My account",
    );
  });

  it("names the level, teams and the refused field", () => {
    expect(sentence({ type: "LevelRequired", level: 2 })).toContain("level 2");
    expect(sentence({ type: "TeamsDisabled" })).toContain("Teams are off");
    expect(
      sentence(
        JSON.stringify({
          type: "FailedValidation",
          error: "start_now_consent",
        }),
      ),
    ).toContain("Tick the box");
    expect(sentence({ type: "FailedValidation", error: "other" })).toContain(
      "wasn't accepted",
    );
  });
});

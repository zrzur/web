import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FlowRestricted, isRestrictedSignIn } from "./FlowRestricted";

vi.mock("./Flow", () => ({
  FlowTitle: (props: { children?: unknown; subtitle?: unknown }) => (
    <header>
      <h1>{props.children as never}</h1>
      <p>{props.subtitle as never}</p>
    </header>
  ),
  FlowText: (props: { children?: unknown }) => <p>{props.children as never}</p>,
  FlowActions: (props: { children?: unknown }) => (
    <div>{props.children as never}</div>
  ),
  AuthButton: (props: { children?: unknown; onPress?: () => void }) => (
    <button type="button" onClick={() => props.onPress?.()}>
      {props.children as never}
    </button>
  ),
}));

let dispose: (() => void) | undefined;
beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
});
afterEach(() => dispose?.());

const mount = (
  restriction?: Parameters<typeof FlowRestricted>[0]["restriction"],
  onBack = () => {},
  onKeep?: () => Promise<unknown>,
) => {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <FlowRestricted
          restriction={restriction}
          onBack={onBack}
          onKeep={onKeep}
        />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
  return document.body.textContent ?? "";
};

describe("a closed account at sign-in, in Zrzur's own card", () => {
  it("a ban says so, with the reason, the reference and how to appeal", () => {
    const text = mount({
      kind: "Banned",
      reason: "Selling account tokens",
      reference: "ZR-WBX50YXB",
      appealable: true,
    });
    expect(text).toContain("Your account is banned");
    expect(text).toContain("Selling account tokens");
    expect(text).toContain("ZR-WBX50YXB");
    expect(text).toContain("support@zrzur.com");
    const mail =
      document.querySelector<HTMLAnchorElement>("a[href^='mailto:']")!;
    expect(mail.href).toContain("Appeal%20ZR-WBX50YXB");
  });

  it("a suspension says until when", () => {
    const text = mount({
      kind: "Suspended",
      until: "2026-12-05T18:00:00Z",
      appealable: true,
    });
    expect(text).toContain("Your account is suspended");
    expect(text).toContain("You can sign in again on");
    expect(text).toContain("2026");
  });

  it("with nothing on file it still says something useful, and Back returns", () => {
    const back = vi.fn();
    const text = mount(undefined, back);
    expect(text).toContain("Your account is closed");
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Back to sign in")!
      .click();
    expect(back).toHaveBeenCalled();
  });

  it("an account its owner asked to delete can be kept", () => {
    const keep = vi.fn(() => Promise.resolve());
    const text = mount(
      { kind: "DeletionScheduled", until: "2026-12-24T10:00:00Z" },
      () => {},
      keep,
    );
    expect(text).toContain("Your account is waiting to be deleted");
    expect(text).toContain("2026");
    // nothing about bans or appeals
    expect(text).not.toContain("Community Guidelines");
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Keep my account")!
      .click();
    expect(keep).toHaveBeenCalledOnce();
  });

  it("knows the refusal the sign-in step throws", () => {
    expect(isRestrictedSignIn({ type: "AccountRestricted" })).toBe(true);
    expect(isRestrictedSignIn("Cancelled")).toBe(false);
    expect(isRestrictedSignIn(null)).toBe(false);
  });
});

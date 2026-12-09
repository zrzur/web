import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", async () => ({
  TextField: (await import("@revolt/ui/components/design/TextField")).TextField,
  BirthMonthField: () => null,
  Checkbox: () => null,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (p: { error: unknown }) => <>{String(p.error)}</>,
}));
vi.mock("./Turnstile", () => ({ default: () => null }));
vi.mock("./Flow", () => ({ AuthButton: () => <button type="submit" /> }));

import { Fields } from "./Form";

let dispose: (() => void) | undefined;
beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
});
afterEach(() => dispose?.());

function mount(field: "password" | "new-password") {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <Fields fields={[field]} />
      </I18nProvider>
    ),
    document.body.firstElementChild!,
  );
  return document.querySelector<HTMLInputElement>(`input[name="${field}"]`)!;
}

function key(input: HTMLInputElement, capsLock: boolean) {
  input.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "a",
      bubbles: true,
      modifierCapsLock: capsLock,
    } as KeyboardEventInit),
  );
}

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

describe("notes under a password field", () => {
  it("says when Caps Lock is on, and forgets it once it is off", () => {
    const input = mount("password");
    key(input, true);
    expect(document.body.textContent).toContain("Caps Lock is on");
    key(input, false);
    expect(document.body.textContent).not.toContain("Caps Lock is on");
  });

  it("shows no strength for the password you sign in with", () => {
    const input = mount("password");
    type(input, "Abcdefgh12!xyz");
    expect(document.querySelector("[data-testid=password-strength]")).toBe(
      null,
    );
  });

  it("rates a new password as it is typed", () => {
    const input = mount("new-password");
    expect(document.querySelector("[data-testid=password-strength]")).toBe(
      null,
    );
    type(input, "short");
    const meter = () =>
      document.querySelector<HTMLElement>("[data-testid=password-strength]")!;
    expect(meter().dataset.level).toBe("1");
    expect(meter().textContent).toContain("Weak");
    type(input, "Abcdefgh12!xyz");
    expect(meter().dataset.level).toBe("4");
    expect(meter().textContent).toContain("Password strength");
    expect(meter().textContent).toContain("Strong");
    type(input, "");
    expect(document.querySelector("[data-testid=password-strength]")).toBe(
      null,
    );
  });
});

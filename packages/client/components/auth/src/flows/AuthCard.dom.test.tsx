import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// the real field of the design kit (label, error, aria wiring); a plain button
vi.mock("@revolt/ui", async () => ({
  TextField: (await import("@revolt/ui/components/design/TextField")).TextField,
  Button: (props: Record<string, unknown>) => (
    <button
      type={(props.type as "submit") ?? "button"}
      onClick={() => (props.onPress as (() => void) | undefined)?.()}
    >
      {props.children as never}
    </button>
  ),
  BirthMonthField: () => null,
  Checkbox: () => null,
}));
vi.mock("@revolt/routing", () => ({
  A: (p: { children: unknown; href: string }) => (
    <a href={p.href}>{p.children as never}</a>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (p: { error: unknown }) => <>{String(p.error)}</>,
}));
vi.mock("./Turnstile", () => ({ default: () => null }));

import { FlowActions, FlowBase, FlowLinks, FlowTitle } from "./Flow";
import { Fields, Form, SubmitButton } from "./Form";

let dispose: (() => void) | undefined;
beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
});
afterEach(() => dispose?.());

/** The login card as FlowLogin builds it, inside the shared card */
function mountLogin(onSubmit: (data: FormData) => Promise<void> | void) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <FlowBase data-testid="card">
          <FlowTitle subtitle="Log in to pick up right where you left off.">
            Welcome back
          </FlowTitle>
          <Form
            onSubmit={onSubmit}
            actions={
              <FlowActions>
                <SubmitButton>Log in</SubmitButton>
              </FlowActions>
            }
          >
            <Fields
              fields={[
                { field: "email", autocomplete: "username" },
                "password",
              ]}
            />
          </Form>
          <FlowLinks aria-label="Account help">
            <a href="/login/reset">Forgot password?</a>
          </FlowLinks>
        </FlowBase>
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const card = () => document.querySelector<HTMLElement>('[data-testid="card"]')!;
const input = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const submit = async () => {
  document
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("the sign-in card", () => {
  it("holds the title, the form, the action and the links in one card", () => {
    mountLogin(vi.fn());
    const box = card();
    expect(box.querySelector("h1")?.textContent).toBe("Welcome back");
    expect(box.querySelector("h1 + p")?.textContent).toContain(
      "pick up right where you left off",
    );
    // the card's own rules size these (64 px fields, a full-width button)
    expect(box.querySelector("form .z-auth-form")).not.toBeNull();
    expect(box.querySelectorAll(".z-auth-form .z-text-field")).toHaveLength(2);
    const action = box.querySelector(".z-auth-button > button")!;
    expect(action.getAttribute("type")).toBe("submit");
    expect(action.textContent).toContain("Log in");
    expect(
      box.querySelector('nav[aria-label="Account help"] a'),
    ).not.toBeNull();
  });

  it("ties every label to its field and tells password managers what each is", () => {
    mountLogin(vi.fn());
    for (const name of ["email", "password"]) {
      const field = input(name);
      expect(field.id).not.toBe("");
      expect(
        document.querySelector(`label[for="${field.id}"]`)?.textContent,
      ).toBe(name === "email" ? "Email" : "Password");
    }
    expect(input("email").getAttribute("autocomplete")).toBe("username");
    expect(input("email").type).toBe("email");
    expect(input("password").getAttribute("autocomplete")).toBe(
      "current-password",
    );
  });

  it("shows short placeholders, never a sentence with a full stop", () => {
    mountLogin(vi.fn());
    expect(input("email").placeholder).toBe("you@example.com");
    expect(input("password").placeholder).toBe("Your password");
    for (const field of document.querySelectorAll("input"))
      expect(field.placeholder).not.toMatch(/\.$/);
  });

  it("puts each problem under its field, linked for screen readers", async () => {
    const onSubmit = vi.fn();
    mountLogin(onSubmit);
    await submit();

    expect(onSubmit).not.toHaveBeenCalled();
    for (const name of ["email", "password"]) {
      const field = input(name);
      expect(field.getAttribute("aria-invalid")).toBe("true");
      const message = document.getElementById(
        field.getAttribute("aria-describedby")!,
      );
      expect(message?.getAttribute("role")).toBe("alert");
      expect(message?.textContent).toContain("Please fill in this field.");
      // inside the card, not in a toast or a dialog over it
      expect(card().contains(message)).toBe(true);
    }
    // the first problem in reading order has the focus
    expect(document.activeElement).toBe(input("email"));
  });

  it("clears a field's problem as soon as it is typed in", async () => {
    mountLogin(vi.fn());
    await submit();
    const field = input("email");
    field.value = "a";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(field.getAttribute("aria-invalid")).toBeNull();
    expect(input("password").getAttribute("aria-invalid")).toBe("true");
  });

  it("shows the server's answer inside the card, above the action", async () => {
    mountLogin(async () => {
      throw "Wrong email or password.";
    });
    input("email").value = "someone@example.com";
    input("password").value = "correct horse";
    await submit();

    const alert = card().querySelector('form [role="alert"]')!;
    expect(alert.textContent).toContain("Wrong email or password.");
    const action = card().querySelector(".z-auth-button")!;
    expect(
      alert.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

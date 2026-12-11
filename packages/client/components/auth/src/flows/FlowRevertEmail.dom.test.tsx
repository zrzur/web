import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@revolt/client", () => ({ useApi: () => ({ post }) }));
vi.mock("@revolt/routing", () => ({
  useParams: () => ({ id: "01ACCOUNT", token: "secret" }),
  useNavigate: () => () => {},
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: () => <span>error</span>,
}));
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

import FlowRevertEmail, { revertErrorKind } from "./FlowRevertEmail";

let dispose: (() => void) | undefined;
beforeEach(() => {
  post.mockReset();
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <FlowRevertEmail />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
});
afterEach(() => dispose?.());

const press = () =>
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent === "Take my account back")!
    .click();
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("This wasn't me, from the mail to the old address", () => {
  it("does nothing until the person presses the button", async () => {
    await settle();
    expect(post).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      "Wasn't it you who changed your e-mail?",
    );
  });

  it("takes the account back with the link's account and token", async () => {
    post.mockResolvedValue(undefined);
    press();
    await settle();
    expect(post).toHaveBeenCalledWith(
      "/auth/account/revert_email/01ACCOUNT/secret",
    );
    expect(document.body.textContent).toContain("Your account is yours again");
  });

  it("a used or old link says so", async () => {
    post.mockRejectedValue({ type: "InvalidToken" });
    press();
    await settle();
    expect(document.body.textContent).toContain(
      "has run out or was already used",
    );
  });

  it("an address another account took says so", async () => {
    post.mockRejectedValue({ type: "InvalidOperation" });
    press();
    await settle();
    expect(document.body.textContent).toContain(
      "Another account uses this e-mail address now",
    );
  });
});

describe("revertErrorKind", () => {
  it("reads the server's type or a plain string", () => {
    expect(revertErrorKind({ type: "InvalidToken" })).toBe("InvalidToken");
    expect(revertErrorKind("InvalidToken")).toBe("InvalidToken");
    expect(revertErrorKind(null)).toBeUndefined();
    expect(revertErrorKind({})).toBeUndefined();
  });
});

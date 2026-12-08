import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { For } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The new token is shown once (Zrzur keeps a hash): hidden behind dots
// until asked for, and a copy the browser refuses never says "copied" nor
// closes the window with the token in it.

type Action = { text: unknown; variant?: string; onClick?: () => unknown };

const snack = vi.fn();
const onClose = vi.fn();

vi.mock("@revolt/ui", () => ({
  useSnackbar: () => ({ show: snack }),
  Dialog: (props: {
    title?: unknown;
    children?: unknown;
    actions?: Action[];
    onClose: () => void;
  }) => (
    <div data-dialog>
      <h2>{props.title as never}</h2>
      {props.children as never}
      <For each={props.actions}>
        {(action) => (
          <button
            data-action={action.variant ?? "secondary"}
            onClick={() => {
              if (action.onClick?.() !== false) props.onClose();
            }}
          >
            {action.text as never}
          </button>
        )}
      </For>
    </div>
  ),
}));

const post = vi.fn(async () => ({ token: "NEW-SECRET-TOKEN" }));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    account: { mfa: async () => ({}) },
    api: { post },
  }),
}));

vi.mock("..", () => ({
  useModals: () => ({
    showError: vi.fn(),
    mfaFlow: async () => ({ token: "ticket", _consume: () => undefined }),
  }),
}));

import { ResetBotTokenModal } from "./ResetBotToken";

let dispose: (() => void) | undefined;

function open() {
  document.body.innerHTML = "<div></div>";
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ResetBotTokenModal
          {...({
            type: "reset_bot_token",
            bot: { id: "b1", user: { username: "helper" } },
            show: true,
            onClose,
          } as unknown as Parameters<typeof ResetBotTokenModal>[0])}
        />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === text,
  ) as HTMLButtonElement;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function resetToken() {
  open();
  button("Reset").click();
  await flush();
  await flush();
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  snack.mockClear();
  onClose.mockClear();
});
afterEach(() => {
  dispose?.();
  vi.unstubAllGlobals();
});

describe("the reset token window", () => {
  it("hides the new token until Show is pressed", async () => {
    await resetToken();
    const code = document.querySelector("code[data-token]")!;
    expect(code.textContent).not.toContain("NEW-SECRET-TOKEN");
    expect(code.textContent).toMatch(/^•+$/);
    expect(code.getAttribute("dir")).toBe("ltr");

    button("Show").click();
    expect(code.textContent).toBe("NEW-SECRET-TOKEN");
    button("Hide").click();
    expect(code.textContent).not.toContain("NEW-SECRET-TOKEN");
  });

  it("copies the hidden token and says so", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await resetToken();
    button("Copy token").click();
    await flush();
    expect(writeText).toHaveBeenCalledWith("NEW-SECRET-TOKEN");
    expect(snack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the window open and says so when the copy is refused", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn(async () => Promise.reject(new Error())) },
    });
    await resetToken();
    button("Copy token").click();
    await flush();
    expect(snack).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "couldn't be copied",
    );
    expect(document.querySelector("code[data-token]")).not.toBeNull();
  });
});

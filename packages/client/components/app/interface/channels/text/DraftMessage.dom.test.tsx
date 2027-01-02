// Owner, 2026-11-29: a message that did not go out (a blocked link) stayed
// red for good: its buttons were only in the right-click menu
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const draft = vi.hoisted(() => ({
  retrySend: vi.fn(),
  cancelSend: vi.fn(),
  getFile: vi.fn(),
  isFileSpoiler: () => false,
}));

vi.mock("@revolt/ui/components/features/profiles/AvatarDecoration", () => ({
  AvatarDecoration: (props: { children?: JSX.Element }) => (
    <>{props.children}</>
  ),
}));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({ messages: { get: () => undefined } }),
  useUser: () => () => ({ username: "me" }),
}));
vi.mock("@revolt/i18n", () => ({ useError: () => () => "refused" }));
vi.mock("@revolt/markdown", () => ({
  Markdown: (props: { content: string }) => <span>{props.content}</span>,
}));
vi.mock("@revolt/markdown/users", () => ({
  userInformation: () => ({ username: "me" }),
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({ draft, settings: { getValue: () => false } }),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/ui", () => ({
  Avatar: () => <i />,
  Username: () => <i />,
  Text: (props: { children?: JSX.Element }) => <span>{props.children}</span>,
  SizedContent: (props: { children?: JSX.Element }) => <>{props.children}</>,
  MessageReply: () => null,
  MessageContainer: (props: { children?: JSX.Element }) => (
    <div>{props.children}</div>
  ),
  Button: (props: { children?: JSX.Element; onPress?: () => void }) => (
    <button type="button" onClick={() => props.onPress?.()}>
      {props.children}
    </button>
  ),
}));
vi.mock("../../../menus/DraftMessageContextMenu", () => ({
  DraftMessageContextMenu: () => null,
}));

import { DraftMessage } from "./DraftMessage";

const channel = { id: "C1" } as never;
let dispose: (() => void) | undefined;

function show(status: string, error?: string) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <DraftMessage
          channel={channel}
          draft={
            {
              idempotencyKey: "K1",
              content: "check this https://bit.ly/x",
              status,
              error,
            } as never
          }
        />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const buttons = () =>
  [...document.querySelectorAll("[data-draft-actions] button")].map((b) =>
    b.textContent?.trim(),
  );
const press = (label: string) =>
  (
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === label,
    ) as HTMLButtonElement
  ).click();

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  draft.retrySend.mockReset();
  draft.cancelSend.mockReset();
});
afterEach(() => dispose?.());

describe("a message that did not go out", () => {
  it("offers Retry and Delete in sight", () => {
    show("failed", "InternalError");
    expect(buttons()).toEqual(["Retry sending", "Delete message"]);
    press("Retry sending");
    expect(draft.retrySend).toHaveBeenCalledOnce();
    press("Delete message");
    expect(draft.cancelSend).toHaveBeenCalledWith(channel, "K1");
  });

  it("a blocked link: copy the text instead of a retry that is refused again", () => {
    show("failed", "BlockedLink");
    expect(buttons()).toEqual(["Copy text", "Delete message"]);
  });

  it("waiting to send without a connection: it can be deleted too", () => {
    show("unsent");
    expect(buttons()).toEqual(["Retry sending", "Delete message"]);
  });

  it("nothing while it is still being sent", () => {
    show("sending");
    expect(buttons()).toEqual([]);
  });
});

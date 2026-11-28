import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Zrzur Shield's message request banner: Accept, Block, Report and Ignore
// for everyone; under 18 the safety alert and the safety tips too.

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));
vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal: vi.fn(), showError: vi.fn() }),
}));
vi.mock("@revolt/routing", () => ({ useNavigate: () => vi.fn() }));

import { MessageRequestBanner, SAFETY_TIPS_URL } from "./MessageRequestBanner";

let dispose: (() => void) | undefined;

const actions = () => ({
  onAccept: vi.fn(),
  onBlock: vi.fn(),
  onReport: vi.fn(),
  onIgnore: vi.fn(),
});

function mount(minor: boolean, handlers = actions()) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <MessageRequestBanner name="Sam" minor={minor} {...handlers} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  return handlers;
}

const banner = () => document.querySelector("[data-message-request]")!;
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (element) => element.textContent === label,
  )!;
const tips = () =>
  [...document.querySelectorAll("a")].find(
    (element) => element.textContent === "Safety tips",
  );

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
});
afterEach(() => dispose?.());

describe("the message request banner under 18", () => {
  it("says to be careful and links the safety tips", () => {
    mount(true);
    expect(banner().textContent).toContain(
      "Zrzur Shield: you haven't talked with this person before",
    );
    expect(banner().textContent).toContain(
      "Be careful with links and never share personal information or photos.",
    );
    expect(tips()!.getAttribute("href")).toBe(SAFETY_TIPS_URL);
    expect(tips()!.getAttribute("target")).toBe("_blank");
  });

  it("blocks, reports, accepts and ignores with its buttons", () => {
    const handlers = mount(true);
    button("Block").click();
    button("Report").click();
    button("Accept").click();
    button("Ignore").click();
    expect(handlers.onBlock).toHaveBeenCalledOnce();
    expect(handlers.onReport).toHaveBeenCalledOnce();
    expect(handlers.onAccept).toHaveBeenCalledOnce();
    expect(handlers.onIgnore).toHaveBeenCalledOnce();
  });
});

describe("the message request banner for adults", () => {
  it("names the person and has no safety alert", () => {
    mount(false);
    expect(banner().textContent).toContain("Zrzur Shield: message request");
    expect(banner().textContent).toContain("You and Sam aren't friends.");
    expect(banner().textContent).not.toContain("Be careful with links");
    expect(tips()).toBeUndefined();
    expect(button("Accept")).toBeDefined();
    expect(button("Block")).toBeDefined();
    expect(button("Report")).toBeDefined();
  });
});

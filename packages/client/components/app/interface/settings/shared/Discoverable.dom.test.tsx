import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// K34: Discover lists a server or bot only with a picture, a banner and a
// description. The page shows what is there and what is missing, and the
// submit button waits until all three are.

const api = vi.hoisted(() => ({
  status: vi.fn(),
  submit: vi.fn(),
}));

vi.mock("@zrzur/sdk/solid", () => ({
  Bot: class Bot {},
  Server: class Server {},
}));
vi.mock("@revolt/app/interface/discover", async () => {
  const requirements =
    await import("@revolt/app/interface/discover/listingRequirements");
  return {
    ...requirements,
    CATEGORIES: { servers: [], bots: [] },
    LANGUAGES: [],
    MAX_TAGS: 5,
    CardRoom: (props: { children?: JSX.Element }) => (
      <div>{props.children}</div>
    ),
    ListingCard: () => <div data-card />,
    PrimaryButton: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button {...props} />
    ),
    discoverApi: api,
    paletteTokens: {},
    statusKind: (status: { type: string }) => status.type.toLowerCase(),
    statusReason: () => null,
    useDiscoverLabels: () => ({
      category: (id: string) => id,
      language: (id: string) => id,
    }),
  };
});
vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("@revolt/client/billing", () => ({ billingAvailable: () => false }));
vi.mock("@revolt/i18n", () => ({
  useError: () => (error: unknown) => `raw: ${String(error)}`,
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal: vi.fn() }) }));
vi.mock("@revolt/routing", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@revolt/ui", () => ({
  CircularProgress: () => <span />,
  FloatingSelect: (props: { children?: JSX.Element }) => (
    <div>{props.children}</div>
  ),
  MenuItem: (props: { children?: JSX.Element }) => (
    <span>{props.children}</span>
  ),
  Toggle: () => <span />,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("../server/pageSave", () => ({ usePageSaveRegistration: () => false }));

import { Server } from "@zrzur/sdk/solid";

import { Discoverable } from "./Discoverable";

let dispose: (() => void) | undefined;
beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  api.status.mockReset();
  api.submit.mockReset();
  // never submitted
  api.status.mockRejectedValue('{"type":"NotFound"}');
});
afterEach(() => dispose?.());

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function server(fields: {
  icon?: unknown;
  banner?: unknown;
  description?: string;
}) {
  return Object.assign(new (Server as unknown as new () => object)(), {
    id: "S1",
    name: "Readers",
    flags: 0,
    discoverable: false,
    approximateMemberCount: 3,
    ...fields,
  }) as unknown as Server;
}

async function mount(item: Server) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <Discoverable discoverable={item} fullPage />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
  await tick();
  await tick();
}

const rows = () =>
  [
    ...document.querySelectorAll<HTMLLIElement>(
      "[data-discover-requirements] li",
    ),
  ].map((row) => [row.textContent, row.dataset.ok]);
const submitButton = () =>
  [...document.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Submit to Discover"),
  )!;

describe("Discover listing requirements", () => {
  it("lists what is missing and keeps submit off with the reason", async () => {
    await mount(server({ icon: { _id: "i" }, description: "  " }));

    expect(rows()).toEqual([
      ["Server iconAdded", "true"],
      ["BannerMissing", "false"],
      ["DescriptionMissing", "false"],
    ]);
    const button = submitButton();
    expect(button.disabled).toBe(true);
    const reason = document.getElementById(
      button.getAttribute("aria-describedby")!,
    );
    expect(reason?.textContent).toBe(
      "Add a picture, a banner and a description to submit.",
    );
  });

  it("allows submitting once all three are there", async () => {
    await mount(
      server({
        icon: { _id: "i" },
        banner: { _id: "b" },
        description: "Readers welcome",
      }),
    );

    expect(rows().every(([, ok]) => ok === "true")).toBe(true);
    const button = submitButton();
    expect(button.disabled).toBe(false);
    expect(button.hasAttribute("aria-describedby")).toBe(false);
  });

  it("explains the server's refusal in plain words", async () => {
    api.submit.mockRejectedValue(
      JSON.stringify({
        type: "FailedValidation",
        error: "banner is required",
        fields: [{ field: "banner", rule: "required" }],
      }),
    );
    await mount(
      server({
        icon: { _id: "i" },
        banner: { _id: "b" },
        description: "Readers welcome",
      }),
    );

    submitButton().click();
    await tick();
    await tick();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(
      "Discover lists only servers and bots with a picture, a banner and a description. Add what's missing, then try again.",
    );
  });
});

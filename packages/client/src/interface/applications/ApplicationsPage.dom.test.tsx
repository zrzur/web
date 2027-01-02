/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Opened directly (a fresh profile, the owner), the page said "Only this
// server's reviewers see its applications" until the forms arrived: the
// empty list read as "not a reviewer". It shows that it is loading now.

/** The forms request of each server, answered by the test */
const formRequests = new Map<
  string,
  { resolve: (list: any) => void; reject: (err: unknown) => void }
>();
let serverId = "S1";

vi.mock("@revolt/ui/components/features/profiles/AvatarDecoration", () => ({
  AvatarDecoration: (props: any) => <>{props.children}</>,
}));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    user: { id: "ME" },
    configuration: { features: { applications: true } },
    events: { on: () => undefined },
    servers: {
      get: (id: string) => ({ id, havePermission: () => true }),
    },
  }),
}));
vi.mock("@revolt/common", () => ({
  useDevice: () => ({ layout: () => "desktop" }),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: () => <span />,
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal: vi.fn() }) }));
vi.mock("@revolt/routing", () => ({
  Navigate: () => <span data-testid="navigate" />,
  useNavigate: () => vi.fn(),
  useParams: () => ({ server: serverId }),
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({ appDrawer: () => false }),
}));
vi.mock("@revolt/ui", () => ({
  Avatar: () => <span />,
  Button: (props: any) => (
    <button onClick={() => props.onPress?.()}>{props.children}</button>
  ),
  EmptyState: (props: any) => (
    <div data-testid="applications-empty">{props.title}</div>
  ),
  FloatingSelect: () => <div role="listbox" />,
  Header: (props: any) => <header>{props.children}</header>,
  MenuItem: () => <div role="option" />,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("../common/CommonHeader", () => ({
  HeaderIcon: (props: any) => <span>{props.children}</span>,
}));
vi.mock("./ApplicationDetail", () => ({
  ApplicationDetail: () => <div />,
  Status: (props: any) => <span>{props.children}</span>,
}));
vi.mock("./labels", () => ({
  isolate: (text: string) => text,
  useApplicationLabels: () => ({
    status: (status: string) => status,
    date: () => "",
    number: (n: number) => String(n),
  }),
}));
vi.mock("./people", () => ({
  personName: () => "",
  personAvatar: () => undefined,
}));
vi.mock("./applicationApi", async (original) => {
  const real: any = await original();
  return {
    ...real,
    applicationApi: () => ({
      settings: async () => ({
        enabled: true,
        reviewer_roles: [],
        log_channel: null,
      }),
      forms: (server: string) =>
        new Promise((resolve, reject) =>
          formRequests.set(server, { resolve, reject }),
        ),
      list: async () => ({
        applications: [],
        users: [],
        members: [],
        pending: 0,
      }),
    }),
  };
});

const { ApplicationsPage } = await import("./ApplicationsPage");

const NOT_REVIEWER = "Only this server's reviewers see its applications.";

let dispose: (() => void) | undefined;
let root: HTMLDivElement;

beforeEach(() => {
  root = document.createElement("div");
  document.body.append(root);
  i18n.loadAndActivate({ locale: "en", messages: {} });
});
afterEach(() => {
  dispose?.();
  root.remove();
});

/** Opens the page of a server the store has not seen yet */
async function open(id: string) {
  serverId = id;
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ApplicationsPage />
      </I18nProvider>
    ),
    root,
  );
  // the server's settings arrive and the page itself shows
  await vi.waitFor(() =>
    expect(root.querySelector('[data-testid="applications-page"]')).not.toBe(
      null,
    ),
  );
  await vi.waitFor(() => expect(formRequests.has(id)).toBe(true));
  return formRequests.get(id)!;
}

describe("applications page, opened directly", () => {
  it("shows that it is loading, not 'reviewers only', until the forms arrive", async () => {
    const forms = await open("OWNED");
    expect(root.querySelector('[data-testid="applications-loading"]')).not.toBe(
      null,
    );
    expect(root.textContent).not.toContain(NOT_REVIEWER);

    forms.resolve({ forms: [], manager: true, reviews: [] });
    await vi.waitFor(() =>
      expect(
        root.querySelector('[data-testid="applications-no-forms"]'),
      ).not.toBe(null),
    );
    expect(root.querySelector('[data-testid="applications-loading"]')).toBe(
      null,
    );
    expect(root.textContent).not.toContain(NOT_REVIEWER);
  });

  it("says 'reviewers only' once the forms show the reader reviews nothing", async () => {
    const forms = await open("MEMBER");
    expect(root.textContent).not.toContain(NOT_REVIEWER);

    forms.resolve({ forms: [], manager: false, reviews: [] });
    await vi.waitFor(() => expect(root.textContent).toContain(NOT_REVIEWER));
  });

  it("offers to try again when the forms could not be loaded", async () => {
    const forms = await open("BROKEN");
    forms.reject({ type: "InternalError" });
    await vi.waitFor(() =>
      expect(root.querySelector('[data-testid="applications-error"]')).not.toBe(
        null,
      ),
    );
    expect(root.textContent).not.toContain(NOT_REVIEWER);

    formRequests.delete("BROKEN");
    root
      .querySelector<HTMLButtonElement>(
        '[data-testid="applications-error"] button',
      )!
      .click();
    await vi.waitFor(() => expect(formRequests.has("BROKEN")).toBe(true));
    expect(root.querySelector('[data-testid="applications-loading"]')).not.toBe(
      null,
    );
    formRequests.get("BROKEN")!.resolve({
      forms: [],
      manager: true,
      reviews: [],
    });
    await vi.waitFor(() =>
      expect(
        root.querySelector('[data-testid="applications-no-forms"]'),
      ).not.toBe(null),
    );
  });
});

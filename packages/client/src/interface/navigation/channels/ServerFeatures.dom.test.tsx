/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// the server's switches, as the stores would answer
const [events, setEvents] = createSignal(false);
const [tournaments, setTournaments] = createSignal(false);
const [applications, setApplications] = createSignal(false);
const open = vi.fn(async () => undefined);
const [mine, setMine] = createSignal<unknown>(undefined);

vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal: vi.fn(), showError: vi.fn() }),
}));
vi.mock("@revolt/routing", () => ({
  useLocation: () => ({ pathname: "/server/S1/channel/C1" }),
  useNavigate: () => vi.fn(),
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({ appDrawer: () => undefined }),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("../../events/EventsLink", () => ({
  serverEventsOn: () => events(),
  EventsLink: () => (events() ? <a data-testid="events-link">Events</a> : null),
}));
vi.mock("../../tournaments/serverSettings", () => ({
  tournamentsOn: () => tournaments(),
}));
vi.mock("../../tournaments/TournamentsLink", () => ({
  TournamentsLink: () =>
    tournaments() ? <a data-testid="tournaments-link">Tournaments</a> : null,
}));
vi.mock("../../lobby/LobbyLink", () => ({
  lobbyRowShown: (server: any) => server.lobby?.enabled === true,
  LobbyLink: () => null,
}));
vi.mock("../../applications/store", () => ({
  applicationsOn: () => applications(),
  isReviewer: () => false,
  openForms: () => [],
  pendingCount: () => 0,
  serverFormList: () => ({ forms: [], manager: false, reviews: [] }),
}));
vi.mock("../../applications/useApply", () => ({ useApply: () => vi.fn() }));
vi.mock("../../tickets/useOpenTicket", () => ({
  useOpenTicket: () => ({ mine, open }),
}));

const { ServerFeatures } = await import("./ServerFeatures");

let dispose: (() => void) | undefined;
const [tickets, setTickets] = createSignal<{
  enabled: boolean;
  label?: string;
}>();

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  setEvents(false);
  setTournaments(false);
  setApplications(false);
  setTickets(undefined);
  setMine(undefined);
  open.mockClear();
  const server: any = {
    id: "S1",
    lobby: { enabled: false },
    get tickets() {
      return tickets();
    },
  };
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ServerFeatures server={server} />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
});
afterEach(() => dispose?.());

const section = () => document.querySelector('[data-testid="server-features"]');
const testId = (id: string) => document.querySelector(`[data-testid="${id}"]`);

describe("Server features section in the channel list", () => {
  it("is not there while every feature is off", () => {
    expect(section()).toBeNull();
  });

  it("appears with its heading as soon as one feature is turned on", () => {
    setTournaments(true);
    expect(section()).not.toBeNull();
    expect(section()!.textContent).toContain("Server features");
    expect(testId("tournaments-link")).not.toBeNull();
    expect(testId("events-link")).toBeNull();
  });

  it("holds every feature that is on, and goes once all are off", () => {
    setEvents(true);
    setApplications(true);
    expect(testId("events-link")).not.toBeNull();
    expect(testId("applications-link")!.textContent).toContain("Applications");
    setEvents(false);
    setApplications(false);
    expect(section()).toBeNull();
  });

  it("has a Tickets row that opens a ticket, under the server's own name", () => {
    setTickets({ enabled: true, label: "Ask the staff" });
    const row = testId("tickets-link") as HTMLButtonElement;
    expect(row.textContent).toContain("Ask the staff");
    row.click();
    expect(open).toHaveBeenCalledOnce();
  });

  it("says Your ticket while one is open", () => {
    setTickets({ enabled: true });
    expect(testId("tickets-link")!.textContent).toContain("Open a ticket");
    setMine({ id: "T1" });
    expect(testId("tickets-link")!.textContent).toContain("Your ticket");
  });
});

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = { configuration: { features: { teams: true } } };
const params: Record<string, string | undefined> = {};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/routing", () => ({ useParams: () => params }));
vi.mock("@revolt/ui", () => ({
  Header: (props: { children: unknown }) => (
    <header>{props.children as never}</header>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => null }));
vi.mock("./MyTeams", () => ({ MyTeams: () => <p data-testid="my-teams" /> }));
vi.mock("./TeamForm", () => ({
  TeamForm: () => <p data-testid="team-form" />,
}));
vi.mock("./TeamPage", () => ({
  TeamPage: () => <p data-testid="team-page" />,
}));

import { TeamRoute, TeamsHome } from "./TeamsRoutes";

let dispose: (() => void) | undefined;
const byTest = (id: string) => document.querySelector(`[data-testid="${id}"]`);

function show(page: () => unknown) {
  dispose = render(
    () => <I18nProvider i18n={i18n}>{page() as never}</I18nProvider>,
    document.body.firstElementChild as HTMLElement,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  client.configuration.features.teams = true;
  delete params.page;
  delete params.team;
  delete params.tab;
});
afterEach(() => dispose?.());

describe("Teams routes and features.teams", () => {
  it("open My teams and a team's page while Teams are on", () => {
    show(() => <TeamsHome />);
    expect(byTest("my-teams")).not.toBeNull();
    dispose?.();
    params.team = "T1";
    show(() => <TeamRoute />);
    expect(byTest("team-page")).not.toBeNull();
    expect(byTest("teams-off")).toBeNull();
  });

  it("show a not-available page on /teams and /team/<t> while Teams are off", () => {
    client.configuration.features.teams = false;
    show(() => <TeamsHome />);
    expect(byTest("my-teams")).toBeNull();
    expect(byTest("teams-off")?.textContent).toContain(
      "Teams aren't available here.",
    );
    dispose?.();
    params.team = "T1";
    params.tab = "edit";
    show(() => <TeamRoute />);
    expect(byTest("team-form")).toBeNull();
    expect(byTest("teams-off")).not.toBeNull();
  });

  it("are off when the config does not say", () => {
    delete (client.configuration.features as { teams?: boolean }).teams;
    show(() => <TeamsHome />);
    expect(byTest("teams-off")).not.toBeNull();
  });
});

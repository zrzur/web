import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let routes: Record<string, () => unknown> = {};
const raw = vi.fn(async (method: string, path: string) => {
  const route = routes[`${method} ${path}`];
  if (!route) throw { type: "NotFound" };
  return route();
});
const client = {
  api: { raw },
  user: { id: "ME" },
  configuration: { features: { autumn: { url: "https://media.test" } } },
  users: { getOrCreate: vi.fn() },
};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/routing", () => ({ useNavigate: () => vi.fn() }));
// Discover's own card, reduced to its name and its button
vi.mock("@revolt/app/interface/discover", () => ({
  ListingCard: (props: {
    listing: { id: string; name: string };
    action?: JSX.Element;
  }) => (
    <article data-card={props.listing.id}>
      <h3>{props.listing.name}</h3>
      {props.action}
    </article>
  ),
  PrimaryButton: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props} />
  ),
}));
vi.mock("@revolt/ui", () => ({
  Button: (props: { children?: JSX.Element }) => (
    <button type="button">{props.children}</button>
  ),
  TextField: () => <input />,
  FloatingSelect: (props: { children?: JSX.Element }) => (
    <select>{props.children}</select>
  ),
  MenuItem: (props: { children?: JSX.Element; value: string }) => (
    <option value={props.value}>{props.children}</option>
  ),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: () => <span />,
}));

import { TeamsDiscover, teamStanding } from "./TeamsDiscover";

const team = (id: string, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name: `Team ${id}`,
  tag: id,
  captain: "SOMEONE",
  games: [],
  languages: [],
  recruiting: { open: true, games: [], questions: [] },
  ...extra,
});

let dispose: (() => void) | undefined;
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
};
const button = (id: string) =>
  document.querySelector<HTMLButtonElement>(`[data-card="${id}"] button`);

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  routes = {};
});
afterEach(() => dispose?.());

describe("teamStanding", () => {
  it("knows your own teams, your invites and your applications", () => {
    const requests = [
      { team: "T3", kind: "Application" as const, status: "Pending" as const },
      { team: "T4", kind: "Invite" as const, status: "Pending" as const },
      { team: "T5", kind: "Application" as const, status: "Refused" as const },
    ];
    // the server sends `chat` only to members
    expect(teamStanding(team("T1", { chat: "C1" }), "ME", requests)).toBe(
      "member",
    );
    expect(teamStanding(team("T2", { captain: "ME" }), "ME", requests)).toBe(
      "member",
    );
    expect(teamStanding(team("T3"), "ME", requests)).toBe("applied");
    expect(teamStanding(team("T4"), "ME", requests)).toBe("invited");
    expect(teamStanding(team("T5"), "ME", requests)).toBe("none");
  });
});

describe("TeamsDiscover", () => {
  it("offers Apply only to teams you are not in", async () => {
    routes["get /discover/teams"] = () => ({
      teams: [
        team("T1", { captain: "ME", chat: "C1" }),
        team("T2", { chat: "C2" }),
        team("T3"),
        team("T6"),
      ],
    });
    routes["get /users/@me/team-requests"] = () => ({
      requests: [
        {
          _id: "R1",
          team: "T3",
          user: "ME",
          kind: "Application",
          status: "Pending",
        },
      ],
    });
    const Wrap = (props: { children: JSX.Element }) => <>{props.children}</>;
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <TeamsDiscover Grid={Wrap} Head={Wrap} />
        </I18nProvider>
      ),
      document.body.firstElementChild as HTMLElement,
    );
    await settle();
    // the captain and a member go to their team; nobody asks to join it
    expect(button("T1")?.textContent).toBe("Visit");
    expect(button("T2")?.textContent).toBe("Visit");
    expect(button("T3")?.textContent).toBe("Application sent");
    expect(button("T6")?.textContent).toBe("Apply to join");
  });
});

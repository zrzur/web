import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Route = () => unknown;
let routes: Record<string, Route> = {};
const raw = vi.fn(async (method: string, path: string) => {
  const route = routes[`${method} ${path}`];
  if (!route) throw { type: "NotFound" };
  return route();
});
const features: Record<string, unknown> = {
  autumn: { url: "https://media.test" },
  leagues: true,
  teams: true,
};
const client = { api: { raw }, configuration: { features } };
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
const navigate = vi.fn();
let params: { season?: string } = {};
vi.mock("@revolt/routing", () => ({
  useNavigate: () => navigate,
  useParams: () => params,
}));
vi.mock("@revolt/ui", () => ({
  Header: (props: { children?: JSX.Element }) => (
    <header>{props.children}</header>
  ),
  Button: (props: { children?: JSX.Element; onPress?: () => void }) => (
    <button type="button" onClick={() => props.onPress?.()}>
      {props.children}
    </button>
  ),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));
// the game's picture needs the instance: a plain mark here
vi.mock("../tournaments/GameArt", () => ({ GameArt: () => <i data-art /> }));

import { LeaguesRoute } from "./Leagues";

const SEASON = {
  _id: "S1",
  name: "Dota Spring",
  game: { id: "steam:570", name: "Dota 2" },
  region: "Mena",
  starts_at: "2026-12-01T00:00:00Z",
  ends_at: "2027-02-01T00:00:00Z",
  points: { first: 100, second: 70, top4: 50, top8: 30, played: 10 },
  best_results: 5,
  per_server: 2,
  min_entries: 4,
  prizes: [{ from: 1, to: 1, note: "To be decided" }],
  state: "Active",
};
const row = (rank: number, id: string, name: string, points: number) => ({
  rank,
  team: { _id: id, name, tag: id.toUpperCase() },
  points,
  counted: 1,
  played: 1,
  titles: rank === 1 ? 1 : 0,
  top4: rank <= 4 ? 1 : 0,
});

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const allByTest = (id: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
};
const show = () => {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <LeaguesRoute />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
};

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  raw.mockClear();
  navigate.mockReset();
  features.leagues = true;
  params = {};
  routes = {};
});
afterEach(() => dispose?.());

describe("Leagues", () => {
  it("lists the seasons by state and opens one", async () => {
    routes["get /leagues?state=Active"] = () => [SEASON];
    routes["get /leagues?state=Upcoming"] = () => [];
    show();
    await settle();
    const cards = allByTest("league-season");
    expect(cards).toHaveLength(1);
    expect(cards[0].textContent).toContain("Dota Spring");
    expect(cards[0].textContent).toContain("Dota 2");
    expect(cards[0].textContent).toContain("Middle East & North Africa");
    cards[0].click();
    expect(navigate).toHaveBeenCalledWith("/leagues/S1");

    byTest("leagues-tab-Upcoming")!.click();
    await settle();
    expect(byTest("leagues-empty")?.textContent).toContain(
      "No season is planned yet.",
    );
  });

  it("shows a season's table, its rules and its unpaid prizes", async () => {
    params = { season: "S1" };
    routes["get /leagues/S1?limit=50&offset=0"] = () => ({
      season: SEASON,
      rows: [row(1, "a", "Alpha", 50), row(2, "b", "Bravo", 35)],
      total: 3,
    });
    routes["get /leagues/S1?limit=50&offset=2"] = () => ({
      season: SEASON,
      rows: [row(3, "c", "Charlie", 25)],
      total: 3,
    });
    show();
    await settle();
    expect(byTest("league-name")?.textContent).toBe("Dota Spring");
    expect(byTest("league-state")?.textContent).toBe("Active");
    let rows = allByTest("league-row");
    expect(rows.map((r) => r.querySelector("bdi")?.textContent)).toEqual([
      "Alpha",
      "Bravo",
    ]);
    expect(rows[0].getAttribute("data-podium")).toBe("1");
    rows[0].querySelector("a")!.click();
    expect(navigate).toHaveBeenCalledWith("/team/a");

    // the next page
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Show more")!
      .click();
    await settle();
    rows = allByTest("league-row");
    expect(rows).toHaveLength(3);

    const rules = byTest("league-rules")!.textContent!;
    expect(rules).toContain("100 points");
    expect(rules).toContain("A team's best 5 results count, at most 2");
    expect(rules).toContain("at least 4 Zrzur teams");
    expect(byTest("league-prizes")?.textContent).toContain("To be decided");
    expect(byTest("league-prizes-note")?.textContent).toContain(
      "Nothing is paid out",
    );
  });

  it("says so when a season has no points yet, or leagues are off", async () => {
    params = { season: "S1" };
    routes["get /leagues/S1?limit=50&offset=0"] = () => ({
      season: { ...SEASON, prizes: [] },
      rows: [],
      total: 0,
    });
    show();
    await settle();
    expect(byTest("league-table-empty")).not.toBeNull();
    expect(byTest("league-prizes")?.textContent).toContain(
      "This season has no prizes.",
    );
    dispose?.();
    document.body.replaceChildren(document.createElement("div"));

    features.leagues = false;
    show();
    await settle();
    expect(byTest("leagues-off")).not.toBeNull();
  });
});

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
// Discover's own card, reduced to its parts
vi.mock("@revolt/app/interface/discover", () => ({
  ListingCard: (props: {
    listing: { id: string; name: string };
    action?: JSX.Element;
    art?: JSX.Element;
    icon?: JSX.Element;
    afterName?: JSX.Element;
    meta?: JSX.Element;
    marks?: JSX.Element;
    highlight?: boolean;
  }) => (
    <article
      data-card={props.listing.id}
      data-highlight={props.highlight ? "" : undefined}
    >
      <div data-art-slot>{props.art}</div>
      <div data-icon-slot>{props.icon}</div>
      <h3>
        {props.listing.name}
        {props.afterName}
      </h3>
      {props.meta}
      <div data-marks>{props.marks}</div>
      {props.action}
    </article>
  ),
  Meta: (props: { children?: JSX.Element }) => <div>{props.children}</div>,
  Pill: (props: { children?: JSX.Element; "data-testid"?: string }) => (
    <span data-testid={props["data-testid"]}>{props.children}</span>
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
    <div role="listbox">{props.children}</div>
  ),
  MenuItem: (props: { children?: JSX.Element; value: string }) => (
    <div role="option" data-value={props.value}>
      {props.children}
    </div>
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
  document.querySelector<HTMLButtonElement>(
    `[data-card="${id}"] button[data-standing]`,
  );
const card = (id: string) =>
  document.querySelector<HTMLElement>(`[data-card="${id}"]`)!;
(globalThis as Record<string, unknown>).floating = () => {};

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
    expect(button("T1")?.textContent).toBe("View team");
    expect(button("T2")?.textContent).toBe("View team");
    expect(button("T3")?.textContent).toBe("Application sent");
    expect(button("T6")?.textContent).toBe("Apply to join");
  });
});

describe("Discover team cards", () => {
  const mount = () => {
    const Wrap = (props: { children: JSX.Element }) => <>{props.children}</>;
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <TeamsDiscover Grid={Wrap} Head={Wrap} />
        </I18nProvider>
      ),
      document.body.firstElementChild as HTMLElement,
    );
  };

  it("draws a banner and a monogram for a team without either, never an empty box", async () => {
    routes["get /discover/teams"] = () => ({
      teams: [
        team("T1", { name: "night owls", tag_colour: "#1f6fd1", level: 2 }),
      ],
    });
    routes["get /users/@me/team-requests"] = () => ({ requests: [] });
    mount();
    await settle();
    const art = card("T1").querySelector("[data-team-art]")!;
    expect(art.getAttribute("data-team-art")).toBe("drawn");
    // the team's own colour, as its level allows
    expect((art as HTMLElement).style.getPropertyValue("--team-colour")).toBe(
      "#1f6fd1",
    );
    expect(card("T1").querySelector("img")).toBeNull();
    expect(card("T1").querySelector("[data-team-monogram]")?.textContent).toBe(
      "NO",
    );
    // the tag after the name, and Recruiting on the picture
    expect(card("T1").querySelector("h3 [data-team-tag]")?.textContent).toBe(
      "T1",
    );
    expect(
      card("T1").querySelector('[data-testid="team-card-recruiting"]'),
    ).not.toBeNull();
  });

  it("shows the banner and logo it has, and its own tone below the colour's level", async () => {
    routes["get /discover/teams"] = () => ({
      teams: [
        team("T2", {
          level: 1,
          tag_colour: "#1f6fd1",
          logo: { _id: "L1", tag: "icons" },
          banner: { _id: "B1", tag: "banners" },
        }),
      ],
    });
    routes["get /users/@me/team-requests"] = () => ({ requests: [] });
    mount();
    await settle();
    // level 1: no banner yet, and the colour is the team's tone
    const art = card("T2").querySelector<HTMLElement>("[data-team-art]")!;
    expect(art.getAttribute("data-team-art")).toBe("drawn");
    expect(art.style.getPropertyValue("--team-colour")).not.toBe("#1f6fd1");
    expect(
      card("T2").querySelector("[data-icon-slot] img")?.getAttribute("src"),
    ).toBe("https://media.test/icons/L1");
  });

  it("keeps one featured team in the wall, first, with its mark", async () => {
    routes["get /discover/teams"] = () => ({
      teams: [team("T3"), team("T4", { featured: true, level: 3 })],
    });
    routes["get /users/@me/team-requests"] = () => ({ requests: [] });
    mount();
    await settle();
    expect(
      document.querySelector('[data-testid="discover-teams-featured"]'),
    ).toBeNull();
    const cards = [...document.querySelectorAll("[data-card]")].map((el) =>
      el.getAttribute("data-card"),
    );
    expect(cards.indexOf("T4")).toBeLessThan(cards.indexOf("T3"));
    expect(card("T4").hasAttribute("data-highlight")).toBe(true);
    expect(card("T3").hasAttribute("data-highlight")).toBe(false);
    expect(
      card("T4").querySelector('[data-testid="team-card-featured"]'),
    ).not.toBeNull();
  });

  it("puts two or more featured teams in their own strip", async () => {
    routes["get /discover/teams"] = () => ({
      teams: [
        team("T3"),
        team("T4", { featured: true, level: 3 }),
        team("T5", { featured: true, level: 3 }),
      ],
    });
    routes["get /users/@me/team-requests"] = () => ({ requests: [] });
    mount();
    await settle();
    const strip = document.querySelector(
      '[data-testid="discover-teams-featured"]',
    )!;
    expect(strip.querySelector('[data-card="T4"]')).not.toBeNull();
    expect(strip.querySelector('[data-card="T5"]')).not.toBeNull();
    expect(strip.querySelector('[data-card="T3"]')).toBeNull();
  });
});

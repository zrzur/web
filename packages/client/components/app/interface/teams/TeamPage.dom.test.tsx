import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX, splitProps } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Route = (body?: unknown) => unknown;
let routes: Record<string, Route> = {};
const raw = vi.fn(async (method: string, path: string, body?: unknown) => {
  const route = routes[`${method} ${path}`];
  if (!route) throw { type: "NotFound" };
  return route(body);
});
const people: Record<
  string,
  { id: string; displayName: string; username?: string }
> = {
  ME: { id: "ME", displayName: "Maher" },
  CAP: { id: "CAP", displayName: "Sara" },
  CO: { id: "CO", displayName: "Omar" },
};
// a member of a server you share, not in the app's cache until asked
const LAYLA = { id: "FAR", displayName: "Layla", username: "layla" };
const queryMembers = vi.fn(async (name: string) => ({
  members: [],
  users: "layla".includes(name.toLowerCase()) ? [LAYLA] : [],
}));
const client = {
  api: { raw },
  user: people.ME,
  configuration: { features: { autumn: { url: "https://media.test" } } },
  users: {
    get: (id: string) => people[id],
    fetch: vi.fn(async () => undefined),
    getOrCreate: vi.fn(),
    toList: () => Object.values(people),
  },
  servers: {
    get: () => undefined,
    toList: () => [{ id: "S1", queryMembersExperimental: queryMembers }],
  },
};
vi.mock("@revolt/ui/components/features/profiles/AvatarDecoration", () => ({
  AvatarDecoration: (props: { children?: unknown }) => props.children,
}));
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/client/billing", () => ({ plusActive: () => false }));
const navigate = vi.fn();
vi.mock("@revolt/routing", () => ({ useNavigate: () => navigate }));
const openModal = vi.fn();
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal, closeAll: vi.fn() }),
}));

// the app's controls, as plain elements (the real ones need the whole UI kit)
vi.mock("@revolt/ui", () => ({
  Avatar: () => <i />,
  Header: (props: { children?: JSX.Element }) => (
    <header>{props.children}</header>
  ),
  Button: (props: {
    children?: JSX.Element;
    onPress?: () => void;
    isDisabled?: boolean;
    "data-testid"?: string;
  }) => (
    <button
      type="button"
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
  TextField: (props: {
    label?: string;
    value?: string;
    onInput?: (event: { currentTarget: HTMLInputElement }) => void;
    "data-testid"?: string;
  }) => {
    const [local] = splitProps(props, ["label", "value", "onInput"]);
    return (
      <label>
        {local.label}
        <input
          data-testid={props["data-testid"]}
          value={local.value ?? ""}
          onInput={(event) => local.onInput?.(event)}
        />
      </label>
    );
  },
  FloatingSelect: (props: { children?: JSX.Element }) => (
    <div role="listbox">{props.children}</div>
  ),
  // the overview's "Show this tag" row
  SettingsRow: (props: { children?: JSX.Element; action?: JSX.Element }) => (
    <div>
      {props.children}
      {props.action}
    </div>
  ),
  Toggle: () => <span />,
  MenuItem: (props: { children?: JSX.Element; value: string }) => (
    <div role="option" data-value={props.value}>
      {props.children}
    </div>
  ),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));

import { css } from "styled-system/css";

import {
  onTeamEvent,
  resetTeamTags,
  teamOfChat,
} from "@revolt/client/teamTags";

import { TeamPage } from "./TeamPage";

const TEAM = {
  _id: "T1",
  name: "Zrzur Falcons",
  tag: "ZRZ",
  description: "We play FC every evening.",
  games: ["EA SPORTS FC", "Rocket League"],
  region: "Levant",
  languages: ["ar", "en"],
  captain: "CAP",
  server: "HOME",
  home: { _id: "HOME", name: "Falcons HQ" },
  recruiting: {
    open: true,
    games: ["EA SPORTS FC"],
    note: "Need a keeper",
    questions: ["Which position?"],
  },
  record: { tournaments: 4, wins: 1, matches_won: 9, matches_lost: 3 },
  trophies: [
    {
      tournament: "TR1",
      server: "S1",
      placed: 1,
      at: 0,
      tournament_name: "Winter Cup",
    },
  ],
};
const MEMBERS = [
  { _id: { team: "T1", user: "CO" }, role: "CoCaptain", joined_at: 2 },
  { _id: { team: "T1", user: "CAP" }, role: "Captain", joined_at: 1 },
];

let dispose: (() => void) | undefined;
const text = () => document.body.textContent ?? "";
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
};

function show(tab?: "overview" | "manage") {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <TeamPage teamId="T1" tab={tab} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetTeamTags();
  raw.mockClear();
  queryMembers.mockClear();
  navigate.mockReset();
  routes = {
    "get /teams/T1": () => TEAM,
    "get /teams/T1/members": () => MEMBERS,
    "get /users/@me/team-requests": () => [],
    "get /teams/T1/requests?status=Pending": () => [],
  };
});
afterEach(() => dispose?.());

describe("TeamPage", () => {
  it("shows the team: name, tag, about, record, trophies and the roster", async () => {
    show();
    await settle();
    expect(byTest("team-name")?.textContent).toBe("Zrzur Falcons");
    expect(
      byTest("team-head")?.querySelector("[data-team-short-tag]")?.textContent,
    ).toBe("ZRZ");
    expect(byTest("team-description")?.textContent).toBe(
      "We play FC every evening.",
    );
    expect(byTest("team-games")?.textContent).toBe(
      "EA SPORTS FC · Rocket League",
    );
    expect(text()).toContain("Levant");
    expect(byTest("team-recruiting-note")?.textContent).toContain(
      "Need a keeper",
    );
    expect(byTest("team-record-tournaments")?.textContent).toBe("4");
    expect(byTest("team-record-wins")?.textContent).toBe("1");
    expect(byTest("team-trophies")?.textContent).toContain("Winter Cup");
    expect(byTest("team-trophies")?.textContent).toContain("Champion");
    // the captain first, then the co-captain
    const rows = [
      ...byTest("team-members")!.querySelectorAll("[data-member]"),
    ].map((row) => row.textContent);
    expect(rows[0]).toContain("Sara");
    expect(rows[0]).toContain("Captain");
    expect(rows[1]).toContain("Omar");
    expect(rows[1]).toContain("Co-captain");
    expect(byTest("team-member-count")?.textContent).toBe("2 of 10 members");
    // no "wear this tag" row: the tag beside names is the server tag now
    expect(byTest("team-wear")).toBeNull();
  });

  it("shows the team's league place and leads to the season", async () => {
    const features = client.configuration.features as Record<string, unknown>;
    features.leagues = true;
    features.teams = true;
    routes["get /teams/T1/leagues"] = () => [
      {
        season: "OLD",
        name: "Winter Season",
        game: { id: "steam:570", name: "Dota 2" },
        region: "Mena",
        state: "Closed",
        rank: 1,
        points: 300,
      },
      {
        season: "NOW",
        name: "Spring Season",
        game: { id: "steam:570", name: "Dota 2" },
        region: "Mena",
        state: "Active",
        rank: 2,
        points: 120,
      },
    ];
    try {
      show();
      await settle();
      const chip = byTest("team-league-chip");
      expect(chip?.textContent).toBe("#2 · Dota 2 league");
      expect(chip?.getAttribute("href")).toBe("/leagues/NOW");
      chip!.click();
      expect(navigate).toHaveBeenCalledWith("/leagues/NOW");
    } finally {
      delete features.leagues;
      delete features.teams;
    }
  });

  it("shows no league chip when leagues are off or the call fails", async () => {
    routes["get /teams/T1/leagues"] = () => {
      throw { type: "LeaguesDisabled" };
    };
    show();
    await settle();
    expect(byTest("team-name")?.textContent).toBe("Zrzur Falcons");
    expect(byTest("team-league-chip")).toBeNull();
    expect(raw.mock.calls.some((call) => call[1] === "/teams/T1/leagues")).toBe(
      false,
    );
  });

  it("asks the captain for a new home when the home server is gone", async () => {
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
    ];
    show();
    await settle();
    expect(byTest("team-no-home")).toBeNull();
    expect(byTest("team-home")?.textContent).toContain("Falcons HQ");
    dispose?.();
    document.body.replaceChildren(document.createElement("div"));

    // the server was deleted: `server` is gone and so is `home`
    routes["get /teams/T1"] = () => ({
      ...TEAM,
      server: undefined,
      home: undefined,
    });
    show();
    await settle();
    expect(byTest("team-no-home")?.textContent).toContain(
      "no home server any more",
    );
    byTest("team-pick-home")!.click();
    expect(navigate).toHaveBeenCalledWith("/team/T1/edit");
  });

  it("tells a member the captain picks the new home", async () => {
    routes["get /teams/T1"] = () => ({ ...TEAM, home: undefined });
    routes["get /teams/T1/members"] = () => [
      ...MEMBERS,
      { _id: { team: "T1", user: "ME" }, role: "Member", joined_at: 3 },
    ];
    show();
    await settle();
    expect(byTest("team-no-home")?.textContent).toContain(
      "The captain picks a new one",
    );
    expect(byTest("team-pick-home")).toBeNull();
  });

  it("offers Apply to an outsider and sends the answers", async () => {
    routes["post /teams/T1/apply"] = () => ({
      _id: "R1",
      team: "T1",
      user: "ME",
      kind: "Application",
      status: "Pending",
    });
    show();
    await settle();
    expect(byTest("team-tab-manage")).toBeNull();
    byTest("team-apply")!.click();
    await settle();
    const form = byTest("team-apply-form")!;
    expect(form.textContent).toContain("Which position?");
    const send = byTest("team-apply-send") as HTMLButtonElement;
    // the team's question needs an answer first
    expect(send.disabled).toBe(true);
    const answer = form.querySelector<HTMLInputElement>(
      "input[data-testid=team-apply-answer]",
    )!;
    answer.value = "Goalkeeper";
    answer.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await settle();
    send.click();
    await settle();
    expect(raw).toHaveBeenCalledWith("post", "/teams/T1/apply", {
      message: undefined,
      answers: ["Goalkeeper"],
    });
  });

  it("turns a pending invite into Join and Decline", async () => {
    routes["get /users/@me/team-requests"] = () => [
      {
        _id: "R2",
        team: "T1",
        user: "ME",
        kind: "Invite",
        by: "CAP",
        status: "Pending",
      },
    ];
    routes["post /team-requests/R2/accept"] = () => ({});
    show();
    await settle();
    expect(byTest("team-apply")).toBeNull();
    expect(byTest("team-decline")).not.toBeNull();
    byTest("team-join")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith(
      "post",
      "/team-requests/R2/accept",
      undefined,
    );
  });

  it("gives the captain Edit and Manage, with the level lock", async () => {
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
      { _id: { team: "T1", user: "CO" }, role: "Member", joined_at: 2 },
    ];
    show("manage");
    await settle();
    expect(byTest("team-edit")).not.toBeNull();
    expect(byTest("team-apply")).toBeNull();
    expect(byTest("team-tab-manage")?.getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(byTest("team-manage-members")).not.toBeNull();
    // a larger roster needs the team's 2 Wings: the lock opens the Wings window
    expect(byTest("team-level-lock")?.textContent).toContain("Needs 2 Wings");
    byTest("team-lock-give-wings")!.click();
    expect(openModal).toHaveBeenCalledWith(
      expect.objectContaining({ type: "supercharge_team" }),
    );
    expect(byTest("team-disband")).not.toBeNull();
    expect(byTest("team-applications-empty")).not.toBeNull();
  });

  it("offers the captaincy only to the home server's owner", async () => {
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
      { _id: { team: "T1", user: "CO" }, role: "Member", joined_at: 2 },
    ];
    const get = client.servers.get;
    try {
      show("manage");
      await settle();
      expect(byTest("team-hand-over")).toBeNull();
      dispose?.();
      // the server went to CO: they can take the team over
      client.servers.get = ((id: string) =>
        id === "HOME" ? { ownerId: "CO" } : undefined) as typeof get;
      show("manage");
      await settle();
      expect(byTest("team-hand-over")).not.toBeNull();
    } finally {
      client.servers.get = get;
    }
  });

  it("keeps the Overview and Manage tabs their height in the scrolling page", async () => {
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
    ];
    show("manage");
    await settle();
    const tabs = byTest("team-tab-manage")!.parentElement!;
    expect(tabs.getAttribute("role")).toBe("tablist");
    // a flex item with its own overflow shrinks to 0 in the Body: not this one
    expect(tabs.classList.contains(css({ flexShrink: 0 }))).toBe(true);
  });

  it("keeps each name beside its picture in both directions", async () => {
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
      { _id: { team: "T1", user: "CO" }, role: "Member", joined_at: 2 },
    ];
    routes["get /teams/T1/requests?status=Pending"] = () => [
      {
        _id: "R9",
        team: "T1",
        user: "CAP",
        kind: "Invite",
        by: "ME",
        status: "Pending",
      },
    ];
    show("manage");
    await settle();
    const names = [...document.querySelectorAll<HTMLElement>("[data-name]")];
    expect(names.length).toBeGreaterThan(2);
    for (const name of names) {
      // the row keeps the page's direction; only the name is isolated
      expect(name.hasAttribute("dir")).toBe(false);
      expect(name.querySelector("bdi")).not.toBeNull();
    }
    expect(
      byTest("team-sent-invites")?.querySelector("[data-name] bdi")
        ?.textContent,
    ).toBe("Sara");
  });

  it("finds people of your servers the app has not met yet", async () => {
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
    ];
    show("manage");
    await settle();
    const field = document.querySelector<HTMLInputElement>(
      "input[data-testid=team-invite-search]",
    )!;
    field.value = "lay";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await new Promise((done) => setTimeout(done, 300));
    await settle();
    expect(queryMembers).toHaveBeenCalledWith("lay");
    const row = document.querySelector("[data-invite-candidate=FAR]");
    expect(row?.textContent).toContain("Layla");
    expect(byTest("team-invite-none")).toBeNull();
  });

  it("leaves the page and forgets the team once it is disbanded", async () => {
    routes["get /teams/T1"] = () => ({ ...TEAM, captain: "ME", chat: "C1" });
    routes["get /teams/T1/members"] = () => [
      { _id: { team: "T1", user: "ME" }, role: "Captain", joined_at: 1 },
    ];
    routes["delete /teams/T1"] = () => ({});
    const heard: string[] = [];
    const stop = onTeamEvent((event) => heard.push(event.kind));
    show("manage");
    await settle();
    // the team chat is known as the team's while the team lives
    expect(teamOfChat(undefined, "C1")?._id).toBe("T1");
    const name = document.querySelector<HTMLInputElement>(
      "input[data-testid=team-disband-name]",
    )!;
    name.value = "Zrzur Falcons";
    name.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await settle();
    byTest("team-disband-confirm")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith("delete", "/teams/T1", {
      name: "Zrzur Falcons",
    });
    expect(navigate).toHaveBeenCalledWith("/teams", { replace: true });
    expect(heard).toContain("delete");
    expect(teamOfChat(undefined, "C1")).toBeUndefined();
    stop();
  });

  it("shows the server's answer when the team is gone", async () => {
    routes = {};
    show();
    await settle();
    expect(byTest("team-error")).not.toBeNull();
  });
});

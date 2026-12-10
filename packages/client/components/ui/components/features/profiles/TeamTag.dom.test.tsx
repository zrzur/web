import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.fn();
const client = { api: { raw }, configuration: { features: { teams: true } } };
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
// the app's floating layer (the team card); a stand-in here
const floating = vi.fn();
(globalThis as Record<string, unknown>).floating = floating;

import {
  installTeamCapture,
  noteUser,
  readTeamEvent,
  resetTeamTags,
  shownTeamOf,
} from "@revolt/client/teamTags";

import { TeamTag } from "./TeamTag";

const team = (tag: string, extra: object = {}) => ({
  _id: "T1",
  name: "Zrzur Falcons",
  tag,
  captain: "U1",
  games: [],
  languages: [],
  ...extra,
});

let dispose: (() => void) | undefined;
const tag = () => document.querySelector<HTMLElement>("[data-team-tag]");

function show(userId: string, dir: "rtl" | "ltr" = "ltr") {
  const root = document.body.firstElementChild as HTMLElement;
  root.setAttribute("dir", dir);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <p>
          <span>ماهر</span>
          <TeamTag userId={userId} />
        </p>
      </I18nProvider>
    ),
    root,
  );
}

const settle = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetTeamTags();
  raw.mockReset();
});
afterEach(() => dispose?.());

describe("TeamTag", () => {
  it("draws nothing while this Zrzur turns Teams off", async () => {
    client.configuration.features.teams = false;
    raw.mockResolvedValue(team("ZRZ"));
    noteUser("U1", { _id: "U1", username: "maher", shown_team: "T1" });
    show("U1");
    await settle();
    expect(tag()).toBeNull();
    expect(raw).not.toHaveBeenCalled();
    client.configuration.features.teams = true;
  });

  it("draws nothing for a person who shows no team", () => {
    noteUser("U1", { _id: "U1", username: "maher" });
    show("U1");
    expect(tag()).toBeNull();
    expect(raw).not.toHaveBeenCalled();
  });

  it("asks for the team once, then shows its tag", async () => {
    raw.mockResolvedValue(team("ZRZ"));
    noteUser("U1", { _id: "U1", username: "maher", shown_team: "T1" });
    noteUser("U2", { _id: "U2", username: "sara", shown_team: "T1" });
    show("U1");
    expect(tag()).toBeNull();
    await settle();
    expect(tag()?.textContent).toBe("ZRZ");
    expect(raw).toHaveBeenCalledTimes(1);
    expect(raw).toHaveBeenCalledWith("get", "/teams/T1", undefined);
  });

  it("reads left to right inside Arabic text and names the team", () => {
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      shown_team: team("ZRZ"),
    });
    show("U1", "rtl");
    const shown = tag()!;
    expect(shown.querySelector("bdi")?.getAttribute("dir")).toBe("ltr");
    expect(shown.getAttribute("aria-label")).toBe("Team Zrzur Falcons");
    // a button that opens the team's card
    expect(shown.tagName).toBe("BUTTON");
    expect(shown.getAttribute("aria-haspopup")).toBe("dialog");
    expect(floating).toHaveBeenCalled();
    // after the name, as Discord's server tags: "Maher [ZRZ]"
    expect(shown.previousElementSibling?.textContent).toBe("ماهر");
  });

  it("follows TeamUpdate, UserUpdate and TeamDelete", () => {
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      shown_team: team("ZRZ"),
    });
    show("U1");
    expect(tag()?.textContent).toBe("ZRZ");

    readTeamEvent({ type: "TeamUpdate", id: "T1", data: { tag: "FLC" } });
    expect(tag()?.textContent).toBe("FLC");

    readTeamEvent({
      type: "UserUpdate",
      id: "U1",
      data: {},
      clear: ["ShownTeam"],
    });
    expect(tag()).toBeNull();

    readTeamEvent({ type: "UserUpdate", id: "U1", data: { shown_team: "T1" } });
    expect(tag()?.textContent).toBe("FLC");

    readTeamEvent({ type: "TeamDelete", id: "T1" });
    expect(tag()).toBeNull();
    expect(shownTeamOf("U1")).toBeNull();
  });

  it("shows the tag the server copied onto the person at once", () => {
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      shown_team: { id: "T1", tag: "ZRZ" },
    });
    show("U1");
    expect(tag()?.textContent).toBe("ZRZ");
    expect(shownTeamOf("U1")).toBe("T1");
  });

  it("drops the tag when the person leaves the team", () => {
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      shown_team: team("ZRZ"),
    });
    show("U1");
    readTeamEvent({
      type: "TeamMemberUpdate",
      team: "T1",
      user: "U2",
      member: { team: "T1", user: "U2", role: "Member" },
    });
    expect(tag()?.textContent).toBe("ZRZ");
    readTeamEvent({ type: "TeamMemberUpdate", team: "T1", user: "U1" });
    expect(tag()).toBeNull();
  });

  it("colours the tag with the team's colour", () => {
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      shown_team: team("ZRZ", { tag_colour: "#55dcc8" }),
    });
    show("U1");
    expect(tag()?.style.getPropertyValue("--team-tag")).toBe("#55dcc8");
  });
});

describe("TeamTag, the server's team_tag", () => {
  it("draws the badge and the colour the server sends", () => {
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      team_tag: { team: "T1", tag: "ZRZ", badge: "crown", colour: "#e0195f" },
    });
    show("U1");
    expect(tag()?.textContent).toBe("ZRZ");
    expect(
      tag()
        ?.querySelector("[data-team-badge]")
        ?.getAttribute("data-team-badge"),
    ).toBe("crown");
    expect(tag()?.style.getPropertyValue("--team-tag")).toBe("#e0195f");
  });

  it("follows the team over an older copy on the person", async () => {
    // the team changed its tag since the copy was written
    raw.mockResolvedValue(
      team("FLCN", { tag_badge: "crown", tag_colour: "#1fb5a3" }),
    );
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      team_tag: { team: "T1", tag: "صقر", badge: "crown", colour: "#1fb5a3" },
    });
    show("U1", "rtl");
    // the copy fills the first moment
    expect(tag()?.textContent).toBe("صقر");
    await settle();
    expect(tag()?.textContent).toBe("FLCN");
    expect(raw).toHaveBeenCalledTimes(1);
  });

  it("draws the team's own logo or crest, not a ready-made badge", async () => {
    raw.mockResolvedValue(
      team("OWL", {
        tag_badge: "falcon",
        crest: { shape: "shield", symbol: "moon", colour: "violet" },
      }),
    );
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      team_tag: { team: "T1", tag: "OWL", badge: "falcon" },
    });
    show("U1");
    await settle();
    expect(tag()?.querySelector("[data-team-picture]")).not.toBeNull();
    expect(tag()?.querySelector("[data-team-badge]")).toBeNull();
  });

  it("shows nothing while the team is below the tag's level", () => {
    // the person wears the team, but the server shows no tag for it
    noteUser("U1", {
      _id: "U1",
      username: "maher",
      shown_team: "T1",
      team_tag: null,
    });
    show("U1");
    expect(tag()).toBeNull();
    expect(shownTeamOf("U1")).toBe("T1");
  });

  it("asks an older server's team for its level", async () => {
    raw.mockResolvedValue(team("ZRZ", { perks: { level: 0 } }));
    noteUser("U1", { _id: "U1", username: "maher", shown_team: "T1" });
    show("U1");
    await settle();
    expect(tag()).toBeNull();
  });

  it("follows a UserUpdate that changes the tag", () => {
    noteUser("U1", { _id: "U1", username: "maher", team_tag: null });
    show("U1");
    expect(tag()).toBeNull();
    readTeamEvent({
      type: "UserUpdate",
      id: "U1",
      data: { team_tag: { team: "T2", tag: "FLC", badge: "bolt" } },
    });
    expect(tag()?.textContent).toBe("FLC");
    readTeamEvent({
      type: "UserUpdate",
      id: "U1",
      data: {},
      clear: ["TeamTag"],
    });
    expect(tag()).toBeNull();
  });
});

describe("installTeamCapture", () => {
  it("reads shown_team from every user the client takes in", () => {
    const seen: string[] = [];
    const fake = {
      users: {
        getOrCreate: (id: string, _data?: unknown) => {
          seen.push(id);
          return { id };
        },
        hydrateIfNotHas: (id: string, _data?: unknown) => {
          seen.push(id);
          return undefined;
        },
      },
      events: { on: vi.fn() },
    };
    installTeamCapture(fake as never);
    // twice is still once
    installTeamCapture(fake as never);
    fake.users.getOrCreate("U1", { _id: "U1", shown_team: "T9" } as never);
    fake.users.hydrateIfNotHas("U2", { _id: "U2", shown_team: "T8" } as never);
    expect(seen).toEqual(["U1", "U2"]);
    expect(shownTeamOf("U1")).toBe("T9");
    expect(shownTeamOf("U2")).toBe("T8");
    expect(fake.events.on).toHaveBeenCalledTimes(1);
  });
});

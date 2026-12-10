import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.fn(async () => ({}));
const client = {
  api: { raw },
  user: { id: "ME", displayName: "Maher" },
  configuration: {
    features: { teams: true, autumn: { url: "https://media.test" } },
  },
};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
// the settings row and switch, reduced to what they show
vi.mock("@revolt/ui", () => ({
  SettingsRow: (props: {
    title: JSX.Element;
    description?: JSX.Element;
    control?: (ids: { labelId: string }) => JSX.Element;
    "data-testid"?: string;
  }) => (
    <div data-testid={props["data-testid"]}>
      <b>{props.title}</b>
      <p>{props.description}</p>
      {props.control?.({ labelId: "L" })}
    </div>
  ),
  Toggle: (props: {
    checked: boolean;
    disabled?: boolean;
    onChange?: (on: boolean) => void;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      disabled={props.disabled}
      onClick={() => props.onChange?.(!props.checked)}
    />
  ),
}));
(globalThis as Record<string, unknown>).floating = () => {};

import {
  resetTeamTags,
  setShownTeamOf,
  wornTagOf,
} from "@revolt/client/teamTags";
import type { Team } from "@revolt/client/teams";

import { TagPreview, WearRow, useTagWear } from "./TeamTagWear";

const team = (level: number, extra: Partial<Team> = {}): Team => ({
  _id: "T1",
  name: "Zrzur Falcons",
  tag: "ZRZ",
  tag_badge: "crown",
  tag_colour: "#e0195f",
  captain: "ME",
  games: [],
  languages: [],
  recruiting: { open: false, games: [], questions: [] },
  record: { tournaments: 0, wins: 0, matches_won: 0, matches_lost: 0 },
  trophies: [],
  level,
  ...extra,
});

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 3; i++) await new Promise((done) => setTimeout(done, 0));
};

function show(read: Team, onGiveWings = vi.fn()) {
  dispose = render(() => {
    const wear = useTagWear();
    return (
      <I18nProvider i18n={i18n}>
        <TagPreview team={wear.worn() === read._id ? read : undefined} />
        <WearRow
          team={read}
          worn={wear.worn() === read._id}
          onChange={(on) => void wear.wear(on ? read : null)}
          onGiveWings={onGiveWings}
        />
      </I18nProvider>
    );
  }, document.body.firstElementChild as HTMLElement);
  return onGiveWings;
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetTeamTags();
  setShownTeamOf("ME", null);
  raw.mockClear();
});
afterEach(() => dispose?.());

describe("Show this tag", () => {
  it("wears the tag and previews it after your name at once", async () => {
    show(team(2));
    const toggle = document.querySelector<HTMLButtonElement>("[role=switch]")!;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(
      byTest("team-tag-preview-live")!.querySelector("[data-team-tag]"),
    ).toBeNull();

    toggle.click();
    // on screen before the server answers
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    const pill = byTest("team-tag-preview-live")!.querySelector<HTMLElement>(
      "[data-team-tag]",
    )!;
    expect(pill.textContent).toBe("ZRZ");
    expect(
      pill.querySelector("[data-team-badge]")?.getAttribute("data-team-badge"),
    ).toBe("crown");
    // the name first, then the tag
    expect(pill.previousElementSibling?.textContent).toBe("Maher");
    expect(raw).toHaveBeenCalledWith("patch", "/users/@me", {
      shown_team: "T1",
    });
    await settle();
    expect(wornTagOf("ME")?.tag).toBe("ZRZ");

    toggle.click();
    expect(raw).toHaveBeenLastCalledWith("patch", "/users/@me", {
      remove: ["ShownTeam"],
    });
  });

  it("keeps the colour off when the team's limits leave it out", () => {
    // every look comes with the team's 2 Wings by default; a server may
    // still send limits without the colour
    show(team(1, { limits: { tag_colour: false } }));
    document.querySelector<HTMLButtonElement>("[role=switch]")!.click();
    const pill = byTest("team-tag-preview-live")!.querySelector<HTMLElement>(
      "[data-team-tag]",
    )!;
    expect(pill.style.getPropertyValue("--team-tag")).toBe("");
  });

  it("locks below the tag's level, with the way to give Wings", () => {
    const give = show(team(0));
    const toggle = document.querySelector<HTMLButtonElement>("[role=switch]")!;
    expect(toggle.disabled).toBe(true);
    expect(byTest("team-wear-locked")!.textContent).toContain("Needs 2 Wings");
    byTest("team-wear-give-wings")!.click();
    expect(give).toHaveBeenCalledTimes(1);
    expect(raw).not.toHaveBeenCalled();
  });

  it("goes back when the server says no", async () => {
    raw.mockRejectedValueOnce({ type: "TeamConflict", reason: "not_member" });
    show(team(3));
    const toggle = document.querySelector<HTMLButtonElement>("[role=switch]")!;
    toggle.click();
    await settle();
    expect(toggle.getAttribute("aria-checked")).toBe("false");
  });
});

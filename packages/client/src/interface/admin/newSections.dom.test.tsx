import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));
vi.mock("@revolt/ui/components/design/FloatingSelect", () => ({
  FloatingSelect: () => <span />,
}));
vi.mock("@revolt/ui/components/design/Menu", () => ({
  MenuItem: () => <span />,
}));
// the crest draws with the app's theme; here only its presence matters
vi.mock("@revolt/ui/components/features/profiles/TeamAvatar", () => ({
  TeamAvatar: (props: { team: { name: string } }) => (
    <span data-testid="team-crest">{props.team.name}</span>
  ),
}));

import { AnnouncementsSection } from "./announcementsView";
import { BetaSection } from "./betaView";
import { TeamsSection } from "./teamsView";

let dispose: (() => void) | undefined;

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
});

type Reply = (method: string, path: string, body?: unknown) => unknown;

function mount(
  answer: Reply,
  view: (api: never, go: (to: string) => void) => JSX.Element,
) {
  const calls: [string, string, unknown][] = [];
  const call = vi.fn(async (method: string, path: string, body?: unknown) => {
    calls.push([method, path, body]);
    return answer(method, path, body);
  });
  const stepUp = vi.fn(async () => ({ step_up_until: 0 }));
  const go = vi.fn();
  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        {view({ call, stepUp } as never, go)}
      </I18nProvider>
    ),
    root,
  );
  return { calls, go, stepUp };
}

const all = (id: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];
const one = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function type(input: HTMLElement, value: string) {
  (input as HTMLInputElement).value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

const TEAM = {
  _id: "T1",
  name: "Night Owls",
  tag: "OWL",
  logo: { _id: "L1" },
  crest: null,
  captain: "U1",
  member_count: 2,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-02T00:00:00Z",
};
const MEMBERS = [
  {
    team: "T1",
    user: "U1",
    role: "Captain",
    joined_at: "2026-11-01T00:00:00Z",
  },
  { team: "T1", user: "U2", role: "Member", joined_at: "2026-11-01T00:00:00Z" },
];

function teams(permissions: string[], path?: string[]) {
  return mount(
    (_, p) => {
      if (p.startsWith("/staff/teams/T1"))
        return { team: TEAM, members: MEMBERS };
      if (p.startsWith("/staff/teams")) return { teams: [TEAM], next: null };
      return undefined;
    },
    (api, go) => (
      <TeamsSection
        api={api}
        onEnded={() => undefined}
        permissions={permissions}
        path={path}
        go={go}
      />
    ),
  );
}

describe("Player teams", () => {
  it("lists teams with their crest, and a row opens the team", async () => {
    const { calls, go } = teams(["platform.servers.read"]);
    await vi.waitFor(() => expect(all("admin-team-row")).toHaveLength(1));
    expect(
      calls.some(([m, p]) => m === "get" && p.startsWith("/staff/teams")),
    ).toBe(true);
    expect(one("admin-team-row")!.textContent).toContain("Night Owls");
    expect(one("team-crest")).not.toBeNull();
    one("admin-team-row")!.click();
    expect(go).toHaveBeenCalledWith("teams/T1");
  });

  it("shows a team without change buttons to someone who may only read", async () => {
    teams(["platform.servers.read"], ["T1"]);
    await vi.waitFor(() => expect(one("admin-team")).not.toBeNull());
    expect(document.body.textContent).toContain("Night Owls");
    expect(one("admin-team-actions")).toBeNull();
  });

  it("renames a team with a reason and a fresh code", async () => {
    const { calls, stepUp } = teams(
      ["platform.servers.read", "platform.servers.restrict"],
      ["T1"],
    );
    await vi.waitFor(() => expect(one("admin-team-actions")).not.toBeNull());
    expect(one("admin-team-clear-logo")).not.toBeNull();
    expect(one("admin-team-disband")).not.toBeNull();
    one("admin-team-rename")!.click();
    const go = () => one("admin-confirm-go") as HTMLButtonElement;
    type(one("admin-confirm-code")!, "123456");
    // nothing changed yet: the button stays shut
    expect(go().disabled).toBe(true);
    type(one("admin-team-name")!, "Day Owls");
    type(one("admin-action-reason")!, "Name breaks the rules");
    expect(go().disabled).toBe(false);
    go().click();
    await vi.waitFor(() =>
      expect(
        calls.some(([m, p]) => m === "post" && p === "/staff/teams/T1/actions"),
      ).toBe(true),
    );
    expect(stepUp).toHaveBeenCalledWith("123456");
    const sent = calls.find(([, p]) => p === "/staff/teams/T1/actions")![2];
    expect(sent).toEqual({
      action: "rename",
      reason: "Name breaks the rules",
      name: "Day Owls",
    });
  });
});

const FEATURES = [
  {
    _id: "voice_v2",
    name: "New voice",
    description: "Better rooms",
    enabled: true,
    all_testers: false,
    updated_at: 0,
  },
];

function beta(permissions: string[], owner = false) {
  return mount(
    (_, p) => {
      if (p === "/staff/beta/features") return FEATURES;
      if (p.startsWith("/staff/beta/members")) return [];
      return undefined;
    },
    (api) => (
      <BetaSection
        api={api}
        onEnded={() => undefined}
        permissions={permissions}
        owner={owner}
      />
    ),
  );
}

describe("Beta features", () => {
  it("lists features read-only for settings.read", async () => {
    beta(["platform.settings.read"]);
    await vi.waitFor(() => expect(all("admin-beta-feature")).toHaveLength(1));
    expect(one("admin-beta-feature")!.textContent).toContain("New voice");
    expect(one("admin-beta-add")).toBeNull();
    expect(one("admin-beta-toggle")).toBeNull();
    expect(one("admin-beta-invite")).toBeNull();
  });

  it("offers changes to settings.manage and to the owner", async () => {
    beta(["platform.settings.manage"]);
    await vi.waitFor(() => expect(one("admin-beta-toggle")).not.toBeNull());
    expect(one("admin-beta-add")).not.toBeNull();
    expect(one("admin-beta-invite")).not.toBeNull();
    dispose?.();
    document.body.innerHTML = "";
    beta([], true);
    await vi.waitFor(() => expect(one("admin-beta-toggle")).not.toBeNull());
  });
});

function announcements(permissions: string[]) {
  return mount(
    (_, p) => (p.startsWith("/staff/notices") ? [] : []),
    (api, go) => (
      <AnnouncementsSection
        api={api}
        onEnded={() => undefined}
        permissions={permissions}
        go={go}
      />
    ),
  );
}

describe("Announcements: the Policies tab", () => {
  it("is hidden without a settings permission", async () => {
    announcements(["platform.support.manage"]);
    await vi.waitFor(() => expect(one("admin-announcements")).not.toBeNull());
    expect(one("admin-tab-policies")).toBeNull();
  });

  it("shows with settings.read", async () => {
    announcements(["platform.settings.read"]);
    await vi.waitFor(() => expect(one("admin-tab-policies")).not.toBeNull());
  });
});

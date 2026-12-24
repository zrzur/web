import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DiscordMoveSettings } from "../../../components/app/interface/settings/server/DiscordMoveSettings";
import { DiscordCard } from "../../../components/app/interface/settings/user/connections/DiscordCard";

import { DiscordMovePage } from "./DiscordMovePage";
import { MoveFromDiscordRow } from "./MoveFromDiscordRow";
import type { DiscordMove, DiscordMovePreview } from "./types";

// ---------------------------------------------------------- the server

type Answer = unknown | ((params: unknown) => unknown);
let routes: Record<string, Answer>;
let calls: { route: string; params: unknown }[];
let listeners: Set<(event: unknown) => void>;
let features: Record<string, unknown>;
const left = vi.fn();
const navigate = vi.fn();

const refusal =
  (type: string, more: object = {}) =>
  () => {
    throw { type, ...more };
  };
const client = {
  user: { id: "ME" },
  get configuration() {
    return { features };
  },
  servers: new Map(),
  proxyFile: (url: string) => url,
  events: {
    on: (_: string, listener: (event: unknown) => void) =>
      listeners.add(listener),
    off: (_: string, listener: (event: unknown) => void) =>
      listeners.delete(listener),
  },
  api: {
    raw: async (method: string, path: string, params?: unknown) => {
      const route = `${method} ${path}`;
      calls.push({ route, params });
      if (!(route in routes)) throw { type: "NotFound" };
      const answer = routes[route];
      return typeof answer === "function" ? answer(params) : answer;
    },
  },
};

vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/instance", () => ({ useInstance: () => ({}) }));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ pop: vi.fn() }) }));
vi.mock("@revolt/modal/modals/inviteLink", () => ({
  getInviteLink: (id: string) => `https://zrzur.test/invite/${id}`,
}));
vi.mock("@revolt/routing", () => ({
  useNavigate: () => navigate,
  useLocation: () => window.location,
}));
vi.mock("@revolt/i18n", () => ({
  useTime: () => (at: string) => ({ format: () => at.slice(0, 10) }),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: unknown }) => (
    <>{(props.error as { type?: string })?.type}</>
  ),
}));
vi.mock(
  "@revolt/app/interface/settings/user/connections/leaveForSignIn",
  () => ({ leaveForSignIn: (url: string) => left(url) }),
);
vi.mock(
  "../../../components/app/interface/settings/user/connections/leaveForSignIn",
  () => ({ leaveForSignIn: (url: string) => left(url) }),
);
vi.mock(
  "../../../components/app/interface/settings/user/connections/ServiceCards",
  () => {
    const Part = (props: { children?: JSX.Element }) => (
      <div>{props.children}</div>
    );
    return {
      Actions: Part,
      Body: Part,
      Consent: Part,
      ConsentTitle: Part,
      ErrorLine: Part,
      Note: Part,
      PolicyLink: Part,
      SignInStuck: () => null,
      UsTransfer: () => null,
    };
  },
);
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/ui", () => ({
  Button: (props: {
    children?: JSX.Element;
    onPress?: () => void;
    isDisabled?: boolean;
  }) => (
    <button disabled={props.isDisabled} onClick={() => props.onPress?.()}>
      {props.children}
    </button>
  ),
  Checkbox: (props: {
    children?: JSX.Element;
    onChange: (event: { currentTarget: HTMLInputElement }) => void;
  }) => (
    <label>
      <input
        type="checkbox"
        onChange={(event) =>
          props.onChange({ currentTarget: event.currentTarget })
        }
      />
      {props.children}
    </label>
  ),
  CircularProgress: () => <i data-spinner />,
  FloatingSelect: (props: { children?: JSX.Element }) => (
    <div>{props.children}</div>
  ),
  MenuItem: (props: { children?: JSX.Element }) => <div>{props.children}</div>,
  SettingsSection: (props: {
    title?: JSX.Element;
    description?: JSX.Element;
    children?: JSX.Element;
  }) => (
    <section>
      <h2>{props.title}</h2>
      {props.description}
      {props.children}
    </section>
  ),
  SettingsRow: (props: {
    title: JSX.Element;
    description?: JSX.Element;
    secondary?: JSX.Element;
    control?: (ids: { labelId: string }) => JSX.Element;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <div data-row>
      <button
        data-row-press
        disabled={props.disabled}
        onClick={() => props.onClick?.()}
      >
        {props.title}
      </button>
      {props.description}
      {props.secondary}
      {props.control?.({ labelId: "x" })}
    </div>
  ),
  SettingsStatus: (props: { children?: JSX.Element }) => (
    <em>{props.children}</em>
  ),
  TextField: (props: { label: string; value: string }) => (
    <input aria-label={props.label} value={props.value} />
  ),
  Toggle: (props: { checked: boolean; disabled?: boolean }) => (
    <input type="checkbox" checked={props.checked} disabled={props.disabled} />
  ),
}));

// ---------------------------------------------------------- the data

const move = (over: Partial<DiscordMove> = {}): DiscordMove => ({
  _id: "M1",
  guild_id: "9001",
  guild_name: "Arabic Gamers",
  role: "owner",
  manage_server: false,
  state: "reading",
  phase: "channels",
  progress: { done: 1, total: 2 },
  created_at: "2026-12-24T00:00:00Z",
  updated_at: "2026-12-24T00:00:00Z",
  bot_in_guild: true,
  ...over,
});
const preview = {
  name: "Arabic Gamers",
  structure: {
    channels: [{ key: "c1", name: "welcome" }],
    categories: [],
    roles: [
      { key: "r1", name: "Members" },
      { key: "r2", name: "Mods" },
      { key: "r3", name: "Admins" },
    ],
  },
  report: {
    channels: 1,
    categories: 0,
    roles: 3,
    skipped_channels: [],
    over_limit_channels: 0,
    over_limit_roles: 0,
    member_overrides: 0,
    unmatched_permissions: [],
  },
  groups: {
    channels: { count: 1, items: [{ id: "c1", name: "welcome" }] },
    roles: {
      count: 3,
      items: [
        { id: "r1", name: "Members" },
        { id: "r2", name: "Mods", moderation: true },
        { id: "r3", name: "Admins", held_back: true },
      ],
    },
    emoji: { count: 0, items: [] },
    stickers: { count: 0, items: [] },
    events: { count: 0, items: [] },
    look: { icon: true, banner: false, description: true },
    welcome: { welcome_screen: false, onboarding_questions: 0 },
    safety: { automod_rules: 0, read: false },
  },
  warnings: [],
} as unknown as DiscordMovePreview;

const BASE = "/servers/import/discord";

// ---------------------------------------------------------- helpers

let dispose: (() => void) | undefined;
const text = () => document.body.textContent ?? "";
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (entry) => entry.textContent?.trim() === name,
  )!;
const called = (route: string) => calls.find((call) => call.route === route);

async function show(view: () => JSX.Element, address = "/discord-move") {
  window.history.replaceState(null, "", address);
  dispose = render(
    () => <I18nProvider i18n={i18n}>{view()}</I18nProvider>,
    document.getElementById("root")!,
  );
  await settle();
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  sessionStorage.clear();
  routes = { [`get ${BASE}/moves`]: [] };
  calls = [];
  listeners = new Set();
  features = { discord_move: true, discord_move_carry_over: true };
  left.mockClear();
  navigate.mockClear();
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

// ---------------------------------------------------------- the tests

describe("where the server has no move", () => {
  beforeEach(() => void (features = {}));

  it("the create-server card shows no row", async () => {
    await show(() => (
      <MoveFromDiscordRow client={client as never} onClose={() => {}} />
    ));
    expect(document.querySelector("[data-flow-row]")).toBeNull();
  });

  it("the page says so and asks the server nothing", async () => {
    await show(
      () => <DiscordMovePage />,
      "/discord-move/return?code=c&state=s",
    );
    expect(text()).toContain("not switched on here yet");
    expect(calls).toEqual([]);
    expect(button("Sign in with Discord")).toBeUndefined();
  });
});

describe("the owner's way", () => {
  it("the row closes the card and opens the page", async () => {
    const onClose = vi.fn();
    await show(() => (
      <MoveFromDiscordRow client={client as never} onClose={onClose} />
    ));
    document.querySelector<HTMLElement>("[data-flow-row]")!.click();
    expect(navigate).toHaveBeenCalledWith("/discord-move");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("signs in at Discord with this page's origin", async () => {
    routes[`post ${BASE}/link/start`] = { url: "https://discord.test/a" };
    await show(() => <DiscordMovePage />);
    button("Sign in with Discord").click();
    await settle();
    expect(called(`post ${BASE}/link/start`)?.params).toEqual({
      origin: window.location.origin,
    });
    expect(left).toHaveBeenCalledWith("https://discord.test/a");
  });

  it("comes back, cleans the address, picks a server and adds the bot", async () => {
    routes[`post ${BASE}/link/finish`] = {
      discord_user: { id: "1", name: "maher" },
      guilds: [{ id: "9001", name: "Arabic Gamers", role: "owner" }],
      hidden: 2,
    };
    routes[`post ${BASE}/moves`] = {
      move: move({ state: "awaiting_bot" }),
      bot_url: "https://discord.test/bot",
    };
    await show(
      () => <DiscordMovePage />,
      "/discord-move/return?code=CODE&state=STATE",
    );
    expect(window.location.search).toBe("");
    expect(called(`post ${BASE}/link/finish`)?.params).toEqual({
      code: "CODE",
      state: "STATE",
    });
    document.querySelector<HTMLElement>("[data-move-guild]")!.click();
    await settle();
    expect(called(`post ${BASE}/moves`)?.params).toEqual({
      guild_id: "9001",
      origin: window.location.origin,
      manage_server: false,
    });
    expect(left).toHaveBeenCalledWith("https://discord.test/bot");
  });

  it("a no at Discord's sign-in reads nothing", async () => {
    await show(
      () => <DiscordMovePage />,
      "/discord-move/return?error=access_denied&state=s",
    );
    expect(text()).toContain("sign-in was cancelled");
    expect(called(`post ${BASE}/link/finish`)).toBeUndefined();
  });

  it("a sign-in that ran out says so", async () => {
    routes[`post ${BASE}/link/finish`] = refusal("LinkedSignInFailed");
    await show(
      () => <DiscordMovePage />,
      "/discord-move/return?code=c&state=s",
    );
    expect(text()).toContain("did not work or ran out");
  });

  it("a no to the bot ends the move this tab started", async () => {
    sessionStorage.setItem(
      "zrzur:discord-move:for",
      JSON.stringify({ at: Date.now(), value: "ME" }),
    );
    sessionStorage.setItem(
      "zrzur:discord-move:move",
      JSON.stringify({ at: Date.now(), value: { id: "M1", botUrl: "x" } }),
    );
    routes[`get ${BASE}/moves`] = () =>
      called(`post ${BASE}/moves/M1/cancel`)
        ? []
        : [move({ state: "awaiting_bot" })];
    routes[`post ${BASE}/moves/M1/cancel`] = move({ state: "cancelled" });
    await show(
      () => <DiscordMovePage />,
      "/discord-move/bot-return?error=access_denied",
    );
    expect(called(`post ${BASE}/moves/M1/cancel`)).toBeTruthy();
    expect(text()).toContain("The bot was not added");
  });

  it("a link someone sends cannot cancel a waiting move", async () => {
    routes[`get ${BASE}/moves`] = [move({ state: "awaiting_bot" })];
    routes[`post ${BASE}/moves/M1/cancel`] = move({ state: "cancelled" });
    await show(
      () => <DiscordMovePage />,
      "/discord-move/bot-return?error=access_denied",
    );
    expect(called(`post ${BASE}/moves/M1/cancel`)).toBeUndefined();
  });

  it("follows the move's events, then builds what was agreed", async () => {
    routes[`get ${BASE}/moves`] = [move()];
    routes[`post ${BASE}/moves/M1/build`] = move({ state: "building" });
    await show(() => <DiscordMovePage />);
    expect(text()).toContain("Reading your server");
    for (const listener of listeners) {
      listener({ type: "Message" });
      listener({
        type: "DiscordMoveUpdate",
        move: move({ _id: "OTHER", state: "failed" }),
      });
      listener({
        type: "DiscordMoveUpdate",
        move: move({ state: "preview_ready", preview }),
      });
    }
    await settle();
    // nothing is built before the rules are agreed to
    expect(button("Build the server").disabled).toBe(true);
    const rows = document.querySelectorAll<HTMLElement>("[data-row-press]");
    rows[rows.length - 1].click();
    button("Build the server").click();
    await settle();
    expect(called(`post ${BASE}/moves/M1/build`)?.params).toMatchObject({
      name: "Arabic Gamers",
      carry_over: true,
      // roles that moderate stay off unless switched on
      carry: [],
      into: null,
    });
    expect(text()).toContain("Building your server");
  });

  it("a stop at Discord's limit goes on from where it was", async () => {
    routes[`get ${BASE}/moves`] = [
      move({
        state: "failed",
        phase: "emoji",
        error: { code: "rate_limited", resumable: true },
      }),
    ];
    routes[`post ${BASE}/moves/M1/resume`] = move({ state: "building" });
    await show(() => <DiscordMovePage />);
    expect(text()).toContain("Discord asked Zrzur to slow down.");
    button("Try again").click();
    await settle();
    expect(text()).toContain("Building your server");
  });

  it("a move that waited too long can only start again", async () => {
    routes[`get ${BASE}/moves`] = [move()];
    await show(() => <DiscordMovePage />);
    for (const listener of listeners)
      listener({
        type: "DiscordMoveUpdate",
        move: move({
          state: "failed",
          error: { code: "expired", resumable: false },
        }),
      });
    await settle();
    expect(text()).toContain("ran out");
    button("Start again").click();
    await settle();
    expect(button("Sign in with Discord")).toBeTruthy();
  });
});

describe("server settings", () => {
  const server = { id: "S1", roles: new Map() } as never;

  it("offers the move for a server that was not moved", async () => {
    await show(() => <DiscordMoveSettings server={server} />);
    button("Move from Discord").click();
    expect(navigate).toHaveBeenCalledWith("/discord-move");
  });

  it("shows who moved it and saves one role; a refusal is said", async () => {
    const settings = {
      moved: true,
      verified_owner: true,
      guild_name: "Arabic Gamers",
      carry_over: true,
      carry_until: "2027-01-15T12:00:00.000Z",
      carry_open: true,
      roles: [
        { role: "R1", name: "Members", carry: true, held_back: false },
        { role: "R3", name: "Admins", carry: false, held_back: true },
      ],
    };
    routes["get /servers/S1/discord_roles"] = settings;
    routes["patch /servers/S1/discord_roles"] = refusal("NotOwner");
    await show(() => <DiscordMoveSettings server={server} />);
    expect(text()).toContain("Moved by the owner of that server.");
    expect(text()).toContain("Roles are given until 2027-01-15.");
    // a role with control can never be switched on
    expect(button("Admins").disabled).toBe(true);
    button("Members").click();
    await settle();
    expect(called("patch /servers/S1/discord_roles")?.params).toEqual({
      roles: { R1: false },
    });
    expect(text()).toContain("NotOwner");
  });
});

describe("the member's part, in Connections", () => {
  it("leaves for Discord only after agreeing", async () => {
    routes["post /users/@me/connections/discord/start"] = {
      url: "https://discord.test/link",
    };
    await show(() => (
      <DiscordCard connection={{ available: true }} onChange={() => {}} />
    ));
    button("Connect Discord").click();
    expect(button("Continue to Discord").disabled).toBe(true);
    document.querySelector<HTMLElement>("input[type=checkbox]")!.click();
    button("Continue to Discord").click();
    await settle();
    expect(left).toHaveBeenCalledWith("https://discord.test/link");
  });

  it("lists the roles brought to each moved server", async () => {
    routes["get /users/@me/discord_roles"] = [
      {
        server: "S1",
        server_name: "Arabic Gamers",
        guild_name: "Arabic Gamers",
        carry_over: true,
        carry_until: "2027-01-15T12:00:00.000Z",
        member: false,
        roles: [{ id: "R1", name: "Members", given: false }],
      },
    ];
    await show(() => (
      <DiscordCard
        connection={
          {
            available: true,
            account: { service: "discord", display_name: "maher" },
          } as never
        }
        onChange={() => {}}
      />
    ));
    expect(text()).toContain("Members");
    expect(text()).toContain("You get these roles when you join.");
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

/* ---------- the fake API: answers by method and path ---------- */

type Call = { method: string; path: string; body?: any };
const calls: Call[] = [];
let answer: (call: Call) => any = () => undefined;

const navigate = vi.fn();
const openModal = vi.fn();
const fake: any = {
  user: { id: "me" },
  configuration: { features: { tournaments: true } },
  api: {
    raw: vi.fn(async (method: string, path: string, body?: any) => {
      const call = { method, path, body };
      calls.push(call);
      const value = answer(call);
      if (value instanceof Error) throw value;
      return value;
    }),
  },
  events: { on: () => undefined, off: () => undefined },
  channels: { get: () => undefined },
  users: { get: () => undefined },
  servers: { get: () => undefined },
  uploadFile: vi.fn(async () => "file1"),
};

const params: Record<string, string> = {};
vi.mock("@revolt/client", () => ({
  useClient: () => () => fake,
  useApi: () => ({ ...fake.api, baseURL: "https://api.test" }),
  useClientLifecycle: () => ({ isLoggedIn: () => false }),
}));
vi.mock("@revolt/instance", () => ({
  useInstance: () => ({
    mediaUrl: "https://media.test",
    href: (p: string) => p,
  }),
}));
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal, isOpen: () => false }),
}));
vi.mock("@revolt/routing", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/" }),
  useParams: () => params,
  Navigate: () => null,
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({
    appDrawer: () => undefined,
    layout: { setNextPath: () => undefined },
  }),
}));
vi.mock("@revolt/rtc", () => ({
  useVoice: () => ({ channel: () => undefined, connect: vi.fn() }),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: any }) => (
    <span data-testid="translated-error">
      {props.error?.type ?? String(props.error)}
    </span>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/modal/modals/CropProcess", () => ({
  cropProcess: () => undefined,
}));
vi.mock("@revolt/ui/components/utils/files", () => ({
  // the app's picker: clears, then hands over the file, as the real one does
  FileInput: (props: any) => (
    <div data-testid="game-picture" data-file={String(props.file ?? "")}>
      <button
        type="button"
        data-testid="game-picture-pick"
        onClick={() => {
          props.onFiles(null);
          props.onFiles([new File(["x"], "game.png", { type: "image/png" })]);
        }}
      />
      <button
        type="button"
        data-testid="game-picture-clear"
        onClick={() => props.onFiles(null)}
      />
    </div>
  ),
}));
vi.mock("../events/MemberPicker", () => ({
  MemberPicker: (props: any) => <div data-testid={props.testId} />,
}));
vi.mock("@revolt/ui", () => {
  const Button = (props: any) => (
    <button
      type="button"
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  );
  return {
    Avatar: (props: any) => <span data-avatar={props.fallback} />,
    Button,
    Header: (props: any) => <header>{props.children}</header>,
    TextField: (props: any) => (
      <label>
        {props.label}
        <input
          data-testid={props["data-testid"] ?? props.testId}
          value={props.value ?? ""}
          onInput={(e) => props.onInput?.(e)}
        />
        <span>{typeof props.error === "string" ? props.error : ""}</span>
      </label>
    ),
    Toggle: (props: any) => (
      <input
        type="checkbox"
        checked={props.checked}
        onChange={() => props.onChange?.()}
      />
    ),
    DateTimeField: (props: any) => (
      <div data-testid={props.testId}>
        {props.label}
        <span>{typeof props.error === "string" ? props.error : ""}</span>
      </div>
    ),
    FloatingSelect: (props: any) => (
      <div
        data-testid={props["data-testid"]}
        data-value={props.value}
        onClick={(e) => {
          const value = (e.target as HTMLElement).dataset.value;
          if (value !== undefined)
            props.onChange?.({ currentTarget: { value, textContent: "" } });
        }}
      >
        {props.children}
      </div>
    ),
    Checkbox: (props: any) => (
      <input
        type="checkbox"
        data-testid={props["data-testid"]}
        checked={props.checked}
        onChange={(e) =>
          props.onChange?.({
            currentTarget: { checked: e.currentTarget.checked },
          })
        }
      />
    ),
    MenuItem: (props: any) => (
      <button type="button" data-value={props.value}>
        {props.children}
      </button>
    ),
    NumberStepper: (props: any) => (
      <label>
        {props.label}
        <input
          role="spinbutton"
          data-testid={props["data-testid"]}
          value={props.value ?? ""}
          onInput={(e) => {
            const text = e.currentTarget.value;
            props.onChange?.(text === "" ? undefined : Number(text));
          }}
        />
      </label>
    ),
    Segmented: (props: any) => (
      <div role="radiogroup" aria-label={props["aria-label"]}>
        {/* eslint-disable-next-line solid/prefer-for -- a fixed test double */}
        {props.options.map((option: any) => (
          <button
            type="button"
            role="radio"
            data-value={option.value}
            aria-checked={option.value === props.value}
            onClick={() => props.onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    ),
  };
});

/* ---------- fixtures ---------- */

const server: any = {
  id: "S1",
  name: "Srv",
  channels: [],
  orderedRoles: [],
  categories: [],
  permission: 2n ** 51n,
  havePermission: () => true,
};

function tournament(partial: any = {}): any {
  return {
    _id: "T1",
    server: "S1",
    creator: "me",
    name: "Winter Cup",
    game: { name: "Chess" },
    format: "SingleElimination",
    team_size: 1,
    max_participants: 8,
    registration_opens_at: "2026-12-01T10:00:00Z",
    registration_closes_at: "2026-12-30T10:00:00Z",
    starts_at: "2026-12-31T18:00:00Z",
    checkin_minutes: 30,
    best_of: { default: 1 },
    rules: "",
    region: "All",
    eligibility: {
      members_only: true,
      min_account_age_days: 0,
      approval_required: false,
    },
    public: true,
    referees: [],
    status: "Registration",
    no_show_minutes: 10,
    ...partial,
  };
}

function match(partial: any = {}): any {
  return {
    _id: "M1",
    tournament: "T1",
    bracket: "Winners",
    round: 1,
    position: 0,
    best_of: 3,
    a: "PA",
    b: "PB",
    status: "Running",
    ...partial,
  };
}

const participants: any[] = [
  {
    _id: "PA",
    tournament: "T1",
    name: "Alpha",
    captain: "me",
    members: ["me"],
    invited: [],
    status: "CheckedIn",
  },
  {
    _id: "PB",
    tournament: "T1",
    name: "Bravo",
    captain: "u2",
    members: ["u2"],
    invited: [],
    status: "CheckedIn",
  },
];

/* ---------- mounting ---------- */

let dispose: (() => void) | undefined;

beforeEach(async () => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  calls.length = 0;
  answer = () => undefined;
  navigate.mockClear();
  fake.configuration.features.tournaments = true;
  const { resetSettingsCache } = await import("./serverSettings");
  resetSettingsCache();
  const { forgetRunning } = await import("./tournamentApi");
  forgetRunning();
});
afterEach(() => dispose?.());

// the pages load once, up front: under a busy full run the first import
// alone can take longer than a test may
beforeAll(async () => {
  await Promise.all([
    import("./TournamentList"),
    import("./TournamentForm"),
    import("./EntryPanel"),
    import("./MatchView"),
    import("./MatchExtras"),
    import("./TournamentExtras"),
    import("./PublicTournament"),
    import("./Bracket"),
    import("./DiscoverTournaments"),
  ]);
}, 120_000);

function mount(view: () => JSX.Element) {
  dispose = render(
    () => <I18nProvider i18n={i18n}>{view()}</I18nProvider>,
    document.getElementById("root")!,
  );
}

const $ = (id: string) => document.querySelector(`[data-testid="${id}"]`);
const $$ = (id: string) =>
  Array.from(document.querySelectorAll(`[data-testid="${id}"]`));
const tick = () => new Promise((resolve) => setTimeout(resolve, 2));
/** Lets the fake API answer and Solid render (generous: the full suite is slow) */
const settle = async () => {
  for (let i = 0; i < 25; i++) await tick();
};
const type = (el: Element | null, value: string) => {
  (el as HTMLInputElement).value = value;
  el!.dispatchEvent(new InputEvent("input", { bubbles: true }));
};

/* ---------- the list ---------- */

describe("tournament list", () => {
  it("sorts tournaments into upcoming, live and finished", async () => {
    const all = [
      tournament({ _id: "a", name: "Open one" }),
      tournament({ _id: "b", name: "Live one", status: "Running" }),
      tournament({ _id: "c", name: "Old one", status: "Finished" }),
    ];
    // the list is read status by status
    answer = ({ path }) => {
      if (!path.startsWith("/servers/S1/tournaments?")) return undefined;
      const status = new URLSearchParams(path.split("?")[1]).get("status");
      return all.filter((item) => item.status === status);
    };
    const { TournamentList } = await import("./TournamentList");
    mount(() => <TournamentList server={server} />);
    await vi.waitFor(() => expect($$("tournament-card").length).toBe(1));
    const names = () => $$("tournament-card").map((card) => card.textContent);
    expect(names().join()).toContain("Open one");
    expect(names().join()).not.toContain("Live one");
    const live = Array.from(document.querySelectorAll('[role="tab"]')).find(
      (tab) => tab.textContent?.includes("Live"),
    ) as HTMLElement;
    live.click();
    expect(names().join()).toContain("Live one");
  });

  it("reads finished tournaments a page at a time", async () => {
    const page = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) =>
        tournament({
          _id: `f${String(from + i).padStart(3, "0")}`,
          name: `Old ${from + i}`,
          status: "Finished",
        }),
      );
    answer = ({ path }) => {
      if (!path.startsWith("/servers/S1/tournaments?")) return undefined;
      const query = new URLSearchParams(path.split("?")[1]);
      if (query.get("status") !== "Finished") return [];
      return query.get("before") ? page(50, 3) : page(0, 50);
    };
    const { TournamentList } = await import("./TournamentList");
    mount(() => <TournamentList server={server} />);
    await vi.waitFor(() =>
      expect($("tournaments-tab-finished")?.textContent).toContain("50+"),
    );
    ($("tournaments-tab-finished") as HTMLElement).click();
    await vi.waitFor(() => expect($("tournaments-more")).not.toBeNull());
    ($("tournaments-more") as HTMLElement).click();
    await vi.waitFor(() => expect($$("tournament-card").length).toBe(53));
    expect(
      calls.some(
        (c) => c.path.includes("status=Finished") && c.path.includes("before="),
      ),
    ).toBe(true);
    expect($("tournaments-more")).toBeNull();
    expect($("tournaments-tab-finished")?.textContent).not.toContain("+");
  });

  it("moves between the tabs with the arrow keys", async () => {
    answer = ({ path }) =>
      path.startsWith("/servers/S1/tournaments") ? [] : undefined;
    const { TournamentList } = await import("./TournamentList");
    mount(() => <TournamentList server={server} />);
    await settle();
    const first = $("tournaments-tab-upcoming") as HTMLElement;
    first.focus();
    first.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect($("tournaments-tab-live")!.getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(document.activeElement).toBe($("tournaments-tab-live"));
    expect($("tournaments-tab-live")!.getAttribute("aria-controls")).toBe(
      "tournaments-panel",
    );
    expect(
      document.getElementById("tournaments-panel")?.getAttribute("role"),
    ).toBe("tabpanel");
  });

  it("says so when there is nothing", async () => {
    answer = ({ path }) =>
      path.startsWith("/servers/S1/tournaments") ? [] : undefined;
    const { TournamentList } = await import("./TournamentList");
    mount(() => <TournamentList server={server} />);
    await settle();
    expect($("tournaments-empty")).not.toBeNull();
  });
});

/* ---------- the form ---------- */

describe("tournament form", () => {
  it("names what is missing and sends nothing", async () => {
    answer = ({ path }) =>
      path === "/servers/S1" ? { tournaments: { enabled: true } } : undefined;
    const { TournamentForm } = await import("./TournamentForm");
    mount(() => <TournamentForm server={server} />);
    await settle();
    ($("form-save") as HTMLElement).click();
    await settle();
    expect($("form-invalid")).not.toBeNull();
    expect(document.body.textContent).toContain("Give the tournament a name.");
    expect(document.body.textContent).toContain("Say which game is played.");
    expect(calls.some((c) => c.method === "post")).toBe(false);
  });

  it("locks the formats the server's level does not include", async () => {
    answer = ({ path }) =>
      path === "/servers/S1/perks"
        ? {
            level: 0,
            tournament_participants: 16,
            tournament_formats: ["SingleElimination", "RoundRobin"],
          }
        : path === "/servers/S1"
          ? { tournaments: { enabled: true } }
          : undefined;
    const { TournamentForm } = await import("./TournamentForm");
    mount(() => <TournamentForm server={server} />);
    await vi.waitFor(() =>
      expect($("format-DoubleElimination")!.getAttribute("aria-disabled")).toBe(
        "true",
      ),
    );
    const double = $("format-DoubleElimination")!;
    expect(double.querySelector('[data-testid="level-lock"]')).not.toBeNull();
    expect($("format-RoundRobin")!.getAttribute("aria-disabled")).toBe("false");
  });
});

describe("game picture", () => {
  it("uses the app's image picker: a new picture uploads, a clear removes it", async () => {
    const created = URL.createObjectURL;
    URL.createObjectURL = () => "blob:game";
    try {
      answer = ({ path }) =>
        path === "/servers/S1" ? { tournaments: { enabled: true } } : undefined;
      const { TournamentForm } = await import("./TournamentForm");
      mount(() => <TournamentForm server={server} />);
      await vi.waitFor(() => expect($("game-picture")).not.toBeNull());
      expect(document.querySelector('input[type="file"]')).toBeNull();
      ($("game-picture-pick") as HTMLElement).click();
      await vi.waitFor(() =>
        expect($("game-picture")!.getAttribute("data-file")).toBe("blob:game"),
      );
      expect(fake.uploadFile).toHaveBeenCalledWith(
        "icons",
        expect.any(File),
        "https://media.test",
      );
      // the clear before the file did not remove it
      await settle();
      expect($("game-picture")!.getAttribute("data-file")).toBe("blob:game");
      ($("game-picture-clear") as HTMLElement).click();
      await vi.waitFor(() =>
        expect($("game-picture")!.getAttribute("data-file")).toBe(""),
      );
    } finally {
      URL.createObjectURL = created;
    }
  });
});

describe("game catalogue", () => {
  const rocket = {
    id: "igdb:11198",
    name: "Rocket League",
    cover: "https://media.test/proxy?url=cover",
    source: "Igdb",
  };

  it("offers catalogue games while typing and keeps the one picked", async () => {
    answer = ({ path }) =>
      path === "/servers/S1"
        ? { tournaments: { enabled: true } }
        : path.startsWith("/games/search")
          ? [rocket]
          : undefined;
    const { TournamentForm } = await import("./TournamentForm");
    mount(() => <TournamentForm server={server} />);
    await vi.waitFor(() => expect($("field-game")).not.toBeNull());
    type($("field-game"), "rock");
    await vi.waitFor(() => expect($("game-result")).not.toBeNull());
    expect(calls.find((c) => c.path.startsWith("/games/search"))?.path).toBe(
      "/games/search?q=rock&limit=8",
    );
    ($("game-result") as HTMLElement).click();
    await settle();
    expect(($("field-game") as HTMLInputElement).value).toBe("Rocket League");
    expect($("game-picked")?.textContent).toContain("Rocket League");
    // typing another name lets go of the catalogue game
    type($("field-game"), "Rocket League 2");
    await settle();
    expect($("game-picked")).toBeNull();
  });

  it("keeps the name alone when the catalogue is off", async () => {
    answer = ({ path }) =>
      path === "/servers/S1"
        ? { tournaments: { enabled: true } }
        : path.startsWith("/games/search")
          ? Object.assign(new Error("off"), {
              type: "GameCatalogueUnavailable",
            })
          : undefined;
    const { TournamentForm } = await import("./TournamentForm");
    mount(() => <TournamentForm server={server} />);
    await vi.waitFor(() => expect($("field-game")).not.toBeNull());
    type($("field-game"), "Chess");
    await new Promise((resolve) => setTimeout(resolve, 400));
    await settle();
    expect($("game-result")).toBeNull();
    expect(($("field-game") as HTMLInputElement).value).toBe("Chess");
  });

  it("shows the catalogue's art, else the game's initials, never a generic icon", async () => {
    const { TournamentCard } = await import("./TournamentList");
    mount(() => (
      <div>
        <TournamentCard
          tournament={tournament({ game_ref: rocket })}
          href="/t/1"
        />
        <TournamentCard
          tournament={tournament({ game: { name: "Rocket League" } })}
          href="/t/2"
        />
      </div>
    ));
    const [art, initials] = $$("game-art");
    expect(art.querySelector("img")?.getAttribute("src")).toBe(rocket.cover);
    expect(initials.querySelector("img")).toBeNull();
    // no art: the game's colour and a controller icon (mocked as a span), no letters
    expect(initials.textContent).toBe("");
    expect(initials.firstElementChild).not.toBeNull();
    expect(initials.hasAttribute("data-initials")).toBe(true);
  });

  it("makes initials from letters, in any script", async () => {
    const { gameInitials, gameHue } = await import("./GameArt");
    expect(gameInitials("Rocket League")).toBe("RL");
    expect(gameInitials("Chess")).toBe("CH");
    expect(gameInitials("EA SPORTS FC 26")).toBe("ES");
    expect(gameInitials("كرة القدم")).toBe("كا");
    expect(gameInitials("  ")).toBe("?");
    expect(gameHue("Valorant")).toBe(gameHue(" valorant "));
    // the short names players use, and only curated hues
    expect(gameInitials("League of Legends")).toBe("LoL");
    expect(gameInitials("Counter-Strike 2")).toBe("CS2");
    expect(gameInitials("Valorant")).toBe("VAL");
    const { GAME_HUES } = await import("./GameArt");
    for (const game of ["Chess", "Some Indie Game", "لعبة"])
      expect(GAME_HUES).toContain(gameHue(game));
  });
});

/* ---------- register and check in ---------- */

describe("entry panel", () => {
  it("registers solo with one press at the top, no box", async () => {
    answer = ({ method, path }) =>
      method === "post" && path.endsWith("/register")
        ? { ...participants[0], status: "Registered" }
        : undefined;
    const onChanged = vi.fn();
    const { EntryAction, EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <>
        <EntryAction
          server={server}
          tournament={tournament()}
          participants={[]}
          now={Date.parse("2026-12-10T10:00:00Z")}
          onChanged={onChanged}
        />
        <EntryPanel
          server={server}
          tournament={tournament()}
          participants={[]}
          now={Date.parse("2026-12-10T10:00:00Z")}
          name={(id) => id}
          onChanged={onChanged}
          onOpenMatch={() => undefined}
        />
      </>
    ));
    // nothing to fill in: the box stays away
    expect($("entry-panel")).toBeNull();
    ($("register") as HTMLElement).click();
    await settle();
    expect(calls.find((c) => c.method === "post")?.path).toBe(
      "/servers/S1/tournaments/T1/register",
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it("joins a team only after the rules are accepted", async () => {
    answer = ({ method, path }) =>
      method === "post" && path.endsWith("/accept")
        ? { ...participants[1], members: ["u2", "me"] }
        : undefined;
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({ team_size: 2, rules_acceptance: true })}
        participants={[
          { ...participants[1], status: "Registered", invited: ["me"] },
        ]}
        now={Date.parse("2026-12-10T10:00:00Z")}
        name={(id) => id}
        onChanged={() => undefined}
        onOpenMatch={() => undefined}
      />
    ));
    await vi.waitFor(() => expect($("team-invite")).not.toBeNull());
    expect(($("team-accept") as HTMLButtonElement).disabled).toBe(true);
    ($("team-accept-rules") as HTMLInputElement).click();
    await settle();
    ($("team-accept") as HTMLButtonElement).click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/accept"))?.body).toEqual({
      accept_rules: true,
    });
  });

  it("hides invitations once registration is over", async () => {
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({ team_size: 2, status: "CheckIn" })}
        participants={[
          { ...participants[1], status: "Registered", invited: ["me"] },
        ]}
        now={Date.parse("2026-12-31T17:45:00Z")}
        name={(id) => id}
        onChanged={() => undefined}
        onOpenMatch={() => undefined}
      />
    ));
    await settle();
    expect($("team-invite")).toBeNull();
  });

  it("lets someone asked to be a substitute accept with the rules, or decline", async () => {
    answer = ({ method, path }) =>
      method === "post" && path.endsWith("/accept")
        ? { ...participants[1], substitutes: ["me"], invited_substitutes: [] }
        : undefined;
    const onChanged = vi.fn();
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({
          team_size: 2,
          status: "Running",
          rules_acceptance: true,
        })}
        participants={[
          {
            ...participants[1],
            members: ["u2", "u3"],
            status: "CheckedIn",
            invited_substitutes: ["me"],
          },
        ]}
        now={Date.parse("2026-12-31T19:00:00Z")}
        name={(id) => id}
        onChanged={onChanged}
        onOpenMatch={() => undefined}
      />
    ));
    await vi.waitFor(() => expect($("substitute-invite")).not.toBeNull());
    expect($("team-invite")).toBeNull();
    expect($("substitute-invite")!.textContent).toContain("substitutes");
    expect(($("team-accept") as HTMLButtonElement).disabled).toBe(true);
    ($("team-accept-rules") as HTMLInputElement).click();
    await settle();
    ($("team-accept") as HTMLButtonElement).click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/accept"))).toMatchObject({
      path: "/servers/S1/tournaments/T1/teams/PB/accept",
      body: { accept_rules: true },
    });
    expect(onChanged).toHaveBeenCalled();

    calls.length = 0;
    ($("team-decline") as HTMLButtonElement).click();
    await settle();
    expect(calls.find((c) => c.method === "delete")?.path).toBe(
      "/servers/S1/tournaments/T1/teams/PB/substitutes/me",
    );
  });

  it("declines a team invitation", async () => {
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({ team_size: 2 })}
        participants={[
          { ...participants[1], status: "Registered", invited: ["me"] },
        ]}
        now={Date.parse("2026-12-10T10:00:00Z")}
        name={(id) => id}
        onChanged={() => undefined}
        onOpenMatch={() => undefined}
      />
    ));
    await vi.waitFor(() => expect($("team-decline")).not.toBeNull());
    ($("team-decline") as HTMLButtonElement).click();
    await settle();
    expect(calls.find((c) => c.method === "delete")?.path).toBe(
      "/servers/S1/tournaments/T1/teams/PB/invites/me",
    );
  });

  it("lets the captain withdraw an invitation, to play or to stand by", async () => {
    const team = {
      ...participants[0],
      members: ["me"],
      status: "Pending",
      invited: ["u5"],
      substitutes: [],
      invited_substitutes: ["u6"],
    };
    const onChanged = vi.fn();
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({ team_size: 2 })}
        participants={[team]}
        entry={team}
        now={Date.parse("2026-12-10T10:00:00Z")}
        name={(id) => id}
        onChanged={onChanged}
        onOpenMatch={() => undefined}
      />
    ));
    await vi.waitFor(() => expect($("substitute-invited")).not.toBeNull());
    // the invitation takes one of the two seats
    expect($("substitutes")!.textContent).toContain("1 of 2");
    ($("team-withdraw-invite") as HTMLButtonElement).click();
    await settle();
    ($("substitute-withdraw") as HTMLButtonElement).click();
    await settle();
    const deletes = calls
      .filter((c) => c.method === "delete")
      .map((c) => c.path);
    expect(deletes).toEqual([
      "/servers/S1/tournaments/T1/teams/PA/invites/u5",
      "/servers/S1/tournaments/T1/teams/PA/substitutes/u6",
    ]);
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  it("asks the questions and the rules before it registers", async () => {
    answer = ({ method, path }) =>
      method === "post" && path.endsWith("/register")
        ? { ...participants[0], status: "Registered" }
        : undefined;
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({
          rules: "Be nice.",
          rules_acceptance: true,
          questions: [
            { id: "q1", label: "In-game name", required: true },
            { id: "q2", label: "Rank", required: false },
          ],
        })}
        participants={[]}
        now={Date.parse("2026-12-10T10:00:00Z")}
        name={(id) => id}
        onChanged={() => undefined}
        onOpenMatch={() => undefined}
      />
    ));
    const button = () => $("register") as HTMLButtonElement;
    expect(document.body.textContent).toContain("Rank (optional)");
    expect(button().disabled).toBe(true);
    type($("answer-q1"), "  Falcon ");
    expect(button().disabled).toBe(true);
    ($("accept-rules") as HTMLElement).click();
    expect(button().disabled).toBe(false);
    button().click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/register"))?.body).toEqual({
      answers: [{ question: "q1", value: "Falcon" }],
      accept_rules: true,
    });
  });

  it("offers check-in with a countdown while the window is open", async () => {
    answer = ({ method, path }) =>
      method === "post" && path.endsWith("/checkin")
        ? { ...participants[0], status: "CheckedIn" }
        : undefined;
    const { EntryAction } = await import("./EntryPanel");
    mount(() => (
      <EntryAction
        server={server}
        tournament={tournament({ status: "CheckIn" })}
        participants={[{ ...participants[0], status: "Registered" }]}
        entry={{ ...participants[0], status: "Registered" }}
        now={Date.parse("2026-12-31T17:45:00Z")}
        onChanged={() => undefined}
      />
    ));
    expect($("entry-line")?.textContent).toContain("15:00");
    ($("checkin-button") as HTMLElement).click();
    await settle();
    expect(calls.some((c) => c.path.endsWith("/checkin"))).toBe(true);
  });

  // B3: the server takes entries during the check-in, until
  // registration_closes_at
  it("lets someone register during the check-in", async () => {
    const { EntryAction } = await import("./EntryPanel");
    mount(() => (
      <EntryAction
        server={server}
        tournament={tournament({
          status: "CheckIn",
          registration_closes_at: "2026-12-31T18:00:00Z",
        })}
        participants={[participants[1]]}
        now={Date.parse("2026-12-31T17:45:00Z")}
        onChanged={() => undefined}
      />
    ));
    expect($("register")).not.toBeNull();
  });
});

/* ---------- report and dispute ---------- */

describe("match page", () => {
  const base = (m: any, extra: any = {}) => ({
    server,
    tournament: tournament({ status: "Running" }),
    match: m,
    participants,
    entry: participants[0],
    referee: false,
    organiser: false,
    now: Date.parse("2026-12-31T19:00:00Z"),
    name: (id?: string | null) =>
      participants.find((p) => p._id === id)?.name ?? "",
    userName: (id: string) => id,
    onChanged: () => undefined,
    ...extra,
  });

  it("checks the score before sending a report", async () => {
    answer = ({ path }) =>
      path.endsWith("/report") ? match({ status: "Running" }) : undefined;
    const { MatchView } = await import("./MatchView");
    mount(() => <MatchView {...base(match())} />);
    type($("report-score-a"), "1");
    type($("report-score-b"), "0");
    ($("report-send") as HTMLElement).click();
    await settle();
    expect($("report-problem")?.textContent).toContain("2 wins");
    expect(calls.some((c) => c.path.endsWith("/report"))).toBe(false);

    type($("report-score-a"), "2");
    ($("report-send") as HTMLElement).click();
    await settle();
    const sent = calls.find((c) => c.path.endsWith("/report"));
    expect(sent?.body).toMatchObject({ score_a: 2, score_b: 0 });
  });

  // B10: after a reload, "Change your report" starts from what you sent
  it("fills the form with your own last report", async () => {
    const { MatchView } = await import("./MatchView");
    const reported = match({
      reports: {
        a: {
          score_a: 2,
          score_b: 1,
          evidence: [],
          by: "me",
          at: "2026-12-31T19:00:00Z",
        },
      },
    });
    mount(() => <MatchView {...base(reported)} />);
    await settle();
    expect(($("report-score-a") as HTMLInputElement).value).toBe("2");
    expect(($("report-score-b") as HTMLInputElement).value).toBe("1");
  });

  it("lets a referee correct a decided match only while what it fed is open", async () => {
    const { MatchView } = await import("./MatchView");
    const done = match({
      status: "Done",
      winner: "PA",
      next_win: { match: "M2", slot: "A" },
      score_a: 2,
      score_b: 0,
    });
    mount(() => (
      <MatchView
        {...base(done, {
          referee: true,
          matches: [done, match({ _id: "M2", round: 2, status: "Done" })],
        })}
      />
    ));
    await settle();
    expect($("resolve-form")).toBeNull();
    dispose?.();
    mount(() => (
      <MatchView
        {...base(done, {
          referee: true,
          matches: [done, match({ _id: "M2", round: 2, status: "Pending" })],
        })}
      />
    ));
    await settle();
    // the viewer plays in it: the server would refuse (own_match)
    expect($("resolve-form")).toBeNull();
    dispose?.();
    mount(() => (
      <MatchView
        {...base(done, {
          referee: true,
          entry: undefined,
          matches: [done, match({ _id: "M2", round: 2, status: "Pending" })],
        })}
      />
    ));
    await settle();
    expect($("resolve-form")).not.toBeNull();
  });

  it("shows a dispute, and the referee can settle it with a reason", async () => {
    const disputed = match({
      status: "Disputed",
      reports: {
        a: {
          score_a: 2,
          score_b: 0,
          evidence: [],
          by: "me",
          at: "2026-12-31T19:00:00Z",
        },
        b: {
          score_a: 0,
          score_b: 2,
          evidence: [],
          by: "u2",
          at: "2026-12-31T19:01:00Z",
        },
      },
    });
    answer = ({ path }) =>
      path.endsWith("/resolve") ? { ...disputed, status: "Done" } : undefined;
    const { MatchView } = await import("./MatchView");
    mount(() => (
      <MatchView {...base(disputed, { referee: true, entry: undefined })} />
    ));
    expect($("match-disputed")).not.toBeNull();
    // each report says who it says won, never a bare "0–2"; the score
    // reads left to right in every language
    expect($("report-a")?.textContent).toContain("says Alpha won ⁦2–0⁩");
    expect($("report-b")?.textContent).toContain("says Bravo won ⁦2–0⁩");
    expect($("reports-differ")).not.toBeNull();
    type($("resolve-score-a"), "2");
    type($("resolve-score-b"), "1");
    ($("resolve-send") as HTMLElement).click();
    await settle();
    // no reason yet: nothing sent
    expect(calls.some((c) => c.path.endsWith("/resolve"))).toBe(false);
    type(
      $("resolve-reason")?.querySelector("input") ?? $("resolve-reason"),
      "Screenshot shows 2-1",
    );
    ($("resolve-send") as HTMLElement).click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/resolve"))?.body).toMatchObject({
      score_a: 2,
      score_b: 1,
      winner: "PA",
    });
  });

  it("shows the referee who settled a match, and why, from the log", async () => {
    const settled = match({
      status: "Done",
      result: { score_a: 1, score_b: 0, winner: "PA", decided: "Referee" },
    });
    answer = ({ path }) =>
      path.includes("/log")
        ? [
            {
              _id: "L1",
              tournament: "T1",
              actor: "ref1",
              action: "Resolve",
              target: "M1",
              reason: "The screenshot shows 13–10",
              at: "2026-12-31T19:30:00Z",
            },
          ]
        : undefined;
    const { MatchView } = await import("./MatchView");
    mount(() => (
      <MatchView {...base(settled, { referee: true, entry: undefined })} />
    ));
    await settle();
    expect($("match-settled")?.textContent).toContain("ref1");
    expect($("match-settled")?.textContent).toContain(
      "The screenshot shows 13–10",
    );
  });

  it("shows LIVE for a match in play", async () => {
    const { MatchView } = await import("./MatchView");
    mount(() => <MatchView {...base(match({ status: "Running" }))} />);
    expect($("match-status")?.textContent).toBe("Live");
  });
});

/* ---------- veto and league times ---------- */

describe("match extras", () => {
  const props = (m: any, extra: any = {}) => ({
    server,
    tournament: tournament({
      status: "Running",
      veto: { maps: ["Ascent", "Bind", "Haven", "Split"], bans: 2 },
    }),
    match: m,
    mySide: "a" as const,
    referee: false,
    now: Date.parse("2026-12-31T19:00:00Z"),
    sideName: (slot: string) => (slot === "a" ? "Alpha" : "Bravo"),
    onChanged: vi.fn(),
    ...extra,
  });

  it("lets the captain whose turn it is ban a map", async () => {
    answer = ({ path }) =>
      path.endsWith("/veto")
        ? match({ veto: [{ slot: "a", action: "Ban", map: "Bind" }] })
        : undefined;
    const { VetoPanel } = await import("./MatchExtras");
    const p = props(match({ status: "Ready", veto: [] }));
    mount(() => <VetoPanel {...p} veto={p.tournament.veto} />);
    expect($("veto-status")?.textContent).toContain("Your turn: ban a map.");
    const bind = $$("veto-map").find((el) =>
      el.textContent?.includes("Bind"),
    ) as HTMLButtonElement;
    expect(bind.disabled).toBe(false);
    bind.click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/veto"))?.body).toEqual({
      map: "Bind",
    });
    expect(p.onChanged).toHaveBeenCalled();
  });

  it("waits for the other side", async () => {
    const { VetoPanel } = await import("./MatchExtras");
    const waiting = props(
      match({
        status: "Ready",
        veto: [{ slot: "a", action: "Ban", map: "Bind" }],
      }),
    );
    mount(() => <VetoPanel {...waiting} veto={waiting.tournament.veto} />);
    expect($("veto-status")?.textContent).toContain("Waiting for Bravo");
    expect(
      $$("veto-map").every((el) => (el as HTMLButtonElement).disabled),
    ).toBe(true);
  });

  it("shows the series once the veto is over", async () => {
    const { VetoPanel } = await import("./MatchExtras");
    const over = props(
      match({
        status: "Running",
        best_of: 1,
        veto: [
          { slot: "a", action: "Ban", map: "Bind" },
          { slot: "b", action: "Ban", map: "Split" },
          { slot: "a", action: "Pick", map: "Haven" },
        ],
      }),
    );
    mount(() => <VetoPanel {...over} veto={over.tournament.veto} />);
    expect($("veto-series")?.textContent).toContain("1. Haven");
  });

  it("agrees to the other captain's proposed time", async () => {
    answer = ({ path }) =>
      path.endsWith("/schedule")
        ? match({ scheduled_at: "2027-01-02T18:00:00Z" })
        : undefined;
    const { SchedulePanel } = await import("./MatchExtras");
    const p = props(
      match({
        bracket: "League",
        status: "Pending",
        proposal: { at: "2027-01-02T18:00:00Z", slot: "b" },
      }),
      {
        tournament: tournament({
          status: "Running",
          format: "RoundRobin",
          round_days: 7,
          starts_at: "2026-12-31T00:00:00Z",
        }),
      },
    );
    mount(() => <SchedulePanel {...p} />);
    expect($("schedule-none")).not.toBeNull();
    expect($("schedule-proposal")?.textContent).toContain("Bravo proposed");
    ($("schedule-accept") as HTMLElement).click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/schedule"))?.body).toEqual({
      at: "2027-01-02T18:00:00.000Z",
    });
  });

  it("stays away from knockout matches", async () => {
    const { SchedulePanel } = await import("./MatchExtras");
    const p = props(match(), {
      tournament: tournament({ status: "Running", round_days: 7 }),
    });
    mount(() => <SchedulePanel {...p} />);
    expect($("schedule")).toBeNull();
  });
});

/* ---------- substitutes, MVP, the public page ---------- */

describe("substitutes", () => {
  it("lets the captain swap a substitute in", async () => {
    const team: any = {
      _id: "PA",
      tournament: "T1",
      name: "Alpha",
      captain: "me",
      members: ["me", "u5"],
      invited: [],
      substitutes: ["u9"],
      status: "Registered",
    };
    answer = ({ path }) =>
      path.endsWith("/swap")
        ? { ...team, members: ["me", "u9"], substitutes: ["u5"] }
        : undefined;
    const onChanged = vi.fn();
    const { EntryPanel } = await import("./EntryPanel");
    mount(() => (
      <EntryPanel
        server={server}
        tournament={tournament({ team_size: 2, status: "Running" })}
        participants={[team]}
        entry={team}
        now={Date.parse("2026-12-31T19:00:00Z")}
        name={(id) => id}
        onChanged={onChanged}
        onOpenMatch={() => undefined}
      />
    ));
    expect($("substitutes")?.textContent).toContain("Substitutes (1 of 2)");
    expect($$("substitute")).toHaveLength(1);
    const swap = () => $("swap-button") as HTMLButtonElement;
    expect(swap().disabled).toBe(true);
    ($("swap-out")!.querySelector('[data-value="u5"]') as HTMLElement).click();
    ($("swap-in")!.querySelector('[data-value="u9"]') as HTMLElement).click();
    expect(swap().disabled).toBe(false);
    swap().click();
    await settle();
    expect(calls.find((c) => c.path.endsWith("/swap"))).toMatchObject({
      path: "/servers/S1/tournaments/T1/teams/PA/swap",
      body: { out: "u5", in: "u9" },
    });
    expect(onChanged).toHaveBeenCalled();
  });
});

describe("MVP vote", () => {
  const players = [
    { ...participants[0], members: ["me"], status: "CheckedIn" },
    { ...participants[1], members: ["u2"], status: "Eliminated" },
  ];

  it("lets a player vote for someone else who played", async () => {
    answer = ({ method, path }) =>
      path.endsWith("/mvp")
        ? {
            counts: method === "post" ? [{ user: "u2", votes: 1 }] : [],
            mine: method === "post" ? "u2" : null,
            closes_at: "2027-01-03T18:00:00Z",
          }
        : undefined;
    const { MvpPanel } = await import("./TournamentExtras");
    mount(() => (
      <MvpPanel
        server={server}
        tournament={tournament({ status: "Finished" })}
        participants={players}
        now={Date.parse("2027-01-01T18:00:00Z")}
        userName={(id) => (id === "u2" ? "Bravo player" : id)}
      />
    ));
    await settle();
    expect($("mvp-closes")).not.toBeNull();
    // never yourself
    expect($$("mvp-vote")).toHaveLength(1);
    ($$("mvp-vote")[0] as HTMLElement).click();
    await settle();
    expect(calls.find((c) => c.method === "post")?.body).toEqual({
      user: "u2",
    });
    expect($("mvp-mine")?.textContent).toContain("Bravo player");
    expect($("mvp-tally")?.textContent).toContain("Bravo player");
    // one vote each: the choices are gone
    expect($("mvp-vote")).toBeNull();
  });

  it("names the MVP once the vote closed", async () => {
    answer = ({ path }) =>
      path.endsWith("/mvp")
        ? { counts: [], closes_at: "2027-01-03T18:00:00Z", mvp: "u2" }
        : undefined;
    const { MvpPanel } = await import("./TournamentExtras");
    mount(() => (
      <MvpPanel
        server={server}
        tournament={tournament({ status: "Finished", mvp: "u2" })}
        participants={players}
        now={Date.parse("2027-01-05T18:00:00Z")}
        userName={(id) => (id === "u2" ? "Bravo player" : id)}
      />
    ));
    await settle();
    expect($("mvp-winner")?.textContent).toContain("Bravo player");
    expect($("mvp-vote")).toBeNull();
  });
});

describe("public tournament page", () => {
  // B11: the facts say the final's best-of as the app does
  it("names the final's best-of next to the matches'", async () => {
    params.id = "T1";
    answer = ({ path }) =>
      path === "/discover/tournaments/T1"
        ? {
            tournament: tournament({ best_of: { default: 1, final: 3 } }),
            server_name: "Chess Club",
            entries: [],
            matches: [],
            standings: [],
          }
        : undefined;
    const { PublicTournamentPage } = await import("./PublicTournament");
    mount(() => <PublicTournamentPage />);
    await vi.waitFor(() => expect($("public-best-of")).not.toBeNull());
    expect($("public-best-of")?.textContent).toContain("Best of 1");
    expect($("public-best-of")?.textContent).toContain("Final: best of 3");
  });

  it("shows an archived tournament's group tables instead of a bracket", async () => {
    params.id = "T1";
    const row = (participant: string, wins: number) => ({
      participant,
      played: 1,
      wins,
      losses: 1 - wins,
      score_for: wins,
      score_against: 1 - wins,
    });
    answer = ({ path }) =>
      path === "/discover/tournaments/T1"
        ? {
            tournament: tournament({
              status: "Finished",
              format: "GroupsKnockout",
              archived: true,
              champion: "PA",
            }),
            server_name: "Chess Club",
            entries: [
              { _id: "PA", name: "Alpha", status: "CheckedIn" },
              { _id: "PB", name: "Bravo", status: "Eliminated" },
              { _id: "PC", name: "Charlie", status: "Eliminated" },
              { _id: "PD", name: "Delta", status: "Eliminated" },
            ],
            matches: [],
            standings: [
              [row("PA", 1), row("PB", 0)],
              [row("PC", 1), row("PD", 0)],
            ],
          }
        : undefined;
    const { PublicTournamentPage } = await import("./PublicTournament");
    mount(() => <PublicTournamentPage />);
    await vi.waitFor(() => expect($$("archived-table").length).toBe(2));
    expect($("bracket")).toBeNull();
    expect($("bracket-empty")).toBeNull();
    const tables = $$("archived-table");
    expect(tables[0].querySelector("h3")?.textContent).toBe("Group A");
    expect(tables[0].textContent?.indexOf("Alpha")).toBeLessThan(
      tables[0].textContent!.indexOf("Bravo"),
    );
    expect(tables[1].textContent?.indexOf("Charlie")).toBeLessThan(
      tables[1].textContent!.indexOf("Delta"),
    );
  });

  it("shows the bracket with entry names, signed out", async () => {
    params.id = "T1";
    answer = ({ path }) =>
      path === "/discover/tournaments/T1"
        ? {
            tournament: tournament({ status: "Running", champion: null }),
            server_name: "Chess Club",
            entries: [
              { _id: "PA", name: "Alpha", status: "CheckedIn" },
              { _id: "PB", name: "Bravo", status: "CheckedIn" },
            ],
            matches: [match({ round: 1, position: 0 })],
            standings: [],
          }
        : undefined;
    const { PublicTournamentPage } = await import("./PublicTournament");
    mount(() => <PublicTournamentPage />);
    await vi.waitFor(() => expect($("bracket")).not.toBeNull());
    expect(document.body.textContent).toContain("Chess Club");
    expect($("bracket")?.textContent).toContain("Alpha");
    expect($("public-sign-in")).not.toBeNull();
    expect(
      // one Button like the app's; it downloads the address it carries
      $("public-calendar")
        ?.closest("[data-calendar]")
        ?.getAttribute("data-calendar"),
    ).toBe("https://api.test/discover/tournaments/T1/calendar.ics");
  });

  it("counts the places as the tournament page does, without the waitlist", async () => {
    params.id = "T1";
    answer = ({ path }) =>
      path === "/discover/tournaments/T1"
        ? {
            tournament: tournament({ max_participants: 4 }),
            server_name: "Chess Club",
            entries: [
              { _id: "P1", name: "One", status: "Registered" },
              { _id: "P2", name: "Two", status: "Registered" },
              { _id: "P3", name: "Three", status: "Registered" },
              { _id: "P4", name: "Four", status: "Registered" },
              { _id: "P5", name: "Five", status: "Waitlisted" },
            ],
            matches: [],
            standings: [],
          }
        : undefined;
    const { PublicTournamentPage } = await import("./PublicTournament");
    mount(() => <PublicTournamentPage />);
    await vi.waitFor(() => expect($("public-places")).not.toBeNull());
    expect($("public-places")!.textContent).toBe("4 of 4 · 1 waiting");
  });

  it("reads the waitlist from its count, as the public page sends it", async () => {
    params.id = "T1";
    answer = ({ path }) =>
      path === "/discover/tournaments/T1"
        ? {
            tournament: tournament({
              max_participants: 2,
              participant_count: 2,
              creator: "",
              referees: undefined,
              commentary: { enabled: true },
            }),
            server_name: "Chess Club",
            entries: [
              { _id: "P1", name: "One", status: "Registered" },
              { _id: "P2", name: "Two", status: "Registered" },
            ],
            waitlisted: 3,
            matches: [],
            standings: [],
          }
        : undefined;
    const { PublicTournamentPage } = await import("./PublicTournament");
    mount(() => <PublicTournamentPage />);
    await vi.waitFor(() => expect($("public-places")).not.toBeNull());
    expect($("public-places")!.textContent).toBe("2 of 2 · 3 waiting");
  });

  it("says so when the tournament is not public", async () => {
    params.id = "nope";
    answer = () => new Error("NotFound");
    const { PublicTournamentPage } = await import("./PublicTournament");
    mount(() => <PublicTournamentPage />);
    await vi.waitFor(() =>
      expect($("public-tournament-missing")).not.toBeNull(),
    );
  });
});

describe("organiser tools", () => {
  it("shows an action's error next to that action", async () => {
    answer = ({ method, path }) =>
      method === "post" && path.endsWith("/approve")
        ? Object.assign(new Error("busy"), {
            type: "TournamentConflict",
            reason: "busy",
          })
        : undefined;
    const { OrganiserTools } = await import("./Organiser");
    mount(() => (
      <OrganiserTools
        server={server}
        tournament={tournament({
          eligibility: {
            members_only: true,
            min_account_age_days: 0,
            approval_required: true,
          },
        })}
        participants={[
          {
            _id: "PW",
            tournament: "T1",
            name: "Waiting",
            captain: "u3",
            members: ["u3"],
            invited: [],
            status: "Pending",
          },
        ]}
        onTournament={() => undefined}
        onParticipants={() => undefined}
      />
    ));
    await vi.waitFor(() => expect($("approve")).not.toBeNull());
    ($("approve") as HTMLButtonElement).click();
    await vi.waitFor(() => expect($("organiser-error")).not.toBeNull());
    expect($("approvals")!.contains($("organiser-error"))).toBe(true);
    expect($$("organiser-error").length).toBe(1);
    // the first import of the organiser's tools is slow while the whole
    // suite runs (it timed out at the default 5 s under load)
  }, 20_000);
});

describe("tournament log", () => {
  it("says machine reasons in words and reads older entries on demand", async () => {
    const entry = (i: number, extra: any = {}) => ({
      _id: `L${String(1000 - i).padStart(4, "0")}`,
      tournament: "T1",
      actor: "",
      action: "Seeds",
      at: "2026-12-10T10:00:00Z",
      ...extra,
    });
    const first = [
      entry(0, { action: "CheckIn", reason: "late" }),
      entry(1, { action: "Substitute", actor: "u1", reason: "joined u2" }),
      entry(2, { action: "Commentary", reason: "time_limit" }),
      ...Array.from({ length: 97 }, (_, i) => entry(i + 3)),
    ];
    answer = ({ path }) =>
      path.startsWith("/servers/S1/tournaments/T1/log")
        ? path.includes("before=")
          ? [entry(200, { action: "Create", actor: "u1" })]
          : first
        : undefined;
    const { TournamentLog } = await import("./Organiser");
    mount(() => (
      <TournamentLog
        server={server}
        tournament={tournament({ status: "Running" })}
        userName={(id) => (id === "u2" ? "Sam" : id)}
        targetName={() => undefined}
      />
    ));
    await vi.waitFor(() => expect($("log-more")).not.toBeNull());
    const text = $("tournament-log")!.textContent!;
    expect(text).toContain("the start moved back");
    expect(text).toContain("Sam joined as a substitute");
    expect(text).toContain("today's commentary time is used up");
    expect(text).not.toContain("time_limit");
    ($("log-more") as HTMLElement).click();
    await vi.waitFor(() =>
      expect($("tournament-log")!.textContent).toContain(
        "created the tournament",
      ),
    );
    expect(calls.some((c) => c.path.includes("before=L0901"))).toBe(true);
    expect($("log-more")).toBeNull();
  });
});

/* ---------- the bracket ---------- */

describe("bracket", () => {
  it("draws every round of a single elimination with its connectors", async () => {
    const list = [
      match({
        _id: "q1",
        round: 1,
        position: 0,
        a: "PA",
        b: "PB",
        status: "Done",
        result: { score_a: 2, score_b: 0, winner: "PA", decided: "Agreed" },
        next_win: { match: "f", slot: "a" },
      }),
      match({
        _id: "q2",
        round: 1,
        position: 1,
        a: null,
        b: null,
        status: "Pending",
        next_win: { match: "f", slot: "b" },
      }),
      match({
        _id: "f",
        round: 2,
        position: 0,
        a: "PA",
        b: null,
        status: "Pending",
      }),
    ];
    const { Bracket } = await import("./Bracket");
    mount(() => (
      <Bracket
        tournament={tournament({ status: "Running" })}
        matches={list}
        name={(id) => participants.find((p) => p._id === id)?.name ?? ""}
        mine="PA"
        hrefOf={(m) => `/m/${m._id}`}
        onOpen={() => undefined}
      />
    ));
    expect(document.querySelectorAll("svg path").length).toBe(2);
    expect(document.body.textContent).toContain("Alpha");
    expect(document.body.textContent).toContain("Final");
  });

  it("lists the rounds one under the other on a phone", async () => {
    // jsdom has no layout: a phone-wide part, and an observer that measures once
    const width = vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockReturnValue(327);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private run: () => void) {}
        observe() {
          this.run();
        }
        disconnect() {}
      },
    );
    try {
      const list = [
        match({ _id: "s1", round: 1, position: 0, a: "PA", b: "PB" }),
        match({ _id: "s2", round: 1, position: 1, a: null, b: null }),
        match({ _id: "f", round: 2, position: 0, a: null, b: null }),
      ];
      const { Bracket } = await import("./Bracket");
      mount(() => (
        <Bracket
          tournament={tournament({ status: "Running" })}
          matches={list}
          name={(id) => participants.find((p) => p._id === id)?.name ?? ""}
        />
      ));
      const rounds = document.querySelectorAll(
        "[data-testid=bracket-rounds] > section",
      );
      expect(rounds.length).toBe(2);
      expect(rounds[0].querySelector("h4")?.textContent).toBe("Semi-finals");
      expect(rounds[0].querySelectorAll("[data-flow]").length).toBe(2);
      expect(rounds[1].querySelector("h4")?.textContent).toBe("Final");
      expect(rounds[1].querySelectorAll("[data-flow]").length).toBe(1);
      // no sideways tree, no connectors
      expect(document.querySelectorAll("svg path").length).toBe(0);
    } finally {
      width.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("shows a league as a table", async () => {
    const list = [
      match({
        _id: "l1",
        bracket: "League",
        status: "Done",
        result: { score_a: 2, score_b: 1, winner: "PA", decided: "Agreed" },
      }),
    ];
    const { Bracket } = await import("./Bracket");
    mount(() => (
      <Bracket
        tournament={tournament({ format: "RoundRobin", status: "Running" })}
        matches={list}
        name={(id) => participants.find((p) => p._id === id)?.name ?? ""}
        hrefOf={(m) => `/m/${m._id}`}
        onOpen={() => undefined}
      />
    ));
    const rows = document.querySelectorAll("table tbody tr");
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain("Alpha");
  });
});

/* ---------- Discover ---------- */

describe("Discover tournaments", () => {
  it("shows the summary, featured first, and filters by game", async () => {
    answer = ({ path }) => {
      if (path === "/discover/tournaments/summary")
        return { starting_today: 2, open_registration: 5, live_now: 1 };
      if (path.startsWith("/discover/tournaments"))
        return path.includes("game=Chess")
          ? [
              {
                tournament: tournament({ _id: "c1", name: "Chess Night" }),
                server_name: "Board",
                registered: 3,
                featured: false,
              },
            ]
          : [
              {
                tournament: tournament({ _id: "x1", name: "Big Cup" }),
                server_name: "Arena",
                registered: 40,
                featured: true,
              },
              {
                tournament: tournament({ _id: "x2", name: "Small Cup" }),
                server_name: "Club",
                registered: 4,
                featured: false,
              },
            ];
      return undefined;
    };
    const { DiscoverTournaments } = await import("./DiscoverTournaments");
    mount(() => <DiscoverTournaments />);
    await settle();
    expect($("discover-summary")?.textContent).toContain("2 start today");
    expect($("discover-summary")?.textContent).toContain("1 live now");
    expect($("discover-featured")?.textContent).toContain("Big Cup");
    expect($("discover-list")?.textContent).toContain("Small Cup");
    expect($("discover-list")?.textContent).toContain("Club");

    vi.useFakeTimers();
    type($("discover-game"), "Chess");
    vi.advanceTimersByTime(400);
    vi.useRealTimers();
    await settle();
    expect(calls.some((c) => c.path.includes("game=Chess"))).toBe(true);
    expect($("discover-list")?.textContent).toContain("Chess Night");
  });

  it("says LIVE on a card only while a match of it is in play", async () => {
    answer = ({ path }) => {
      if (path === "/discover/tournaments/summary")
        return { starting_today: 0, open_registration: 0, live_now: 1 };
      if (!path.startsWith("/discover/tournaments")) return undefined;
      return [
        {
          tournament: tournament({
            _id: "r1",
            name: "Between Matches",
            status: "Running",
          }),
          server_name: "Club",
          registered: 4,
          featured: false,
          in_play: false,
        },
        {
          tournament: tournament({
            _id: "r2",
            name: "Playing Now",
            status: "Running",
          }),
          server_name: "Club",
          registered: 4,
          featured: false,
          in_play: true,
        },
      ];
    };
    const { DiscoverTournaments } = await import("./DiscoverTournaments");
    mount(() => <DiscoverTournaments />);
    await settle();
    const card = (name: string) =>
      [...document.querySelectorAll<HTMLElement>("a, article")].find(
        (el) =>
          el.textContent?.includes(name) &&
          el.querySelector('[data-testid="tournament-status"]'),
      )!;
    const status = (name: string) =>
      card(name).querySelector('[data-testid="tournament-status"]')!;
    expect(status("Between Matches").textContent).toContain("In progress");
    expect(status("Playing Now").textContent).not.toContain("In progress");
  });

  it("asks for the next page with the cursor the server sent", async () => {
    answer = ({ path }) => {
      if (path === "/discover/tournaments/summary")
        return { starting_today: 0, open_registration: 0, live_now: 0 };
      if (!path.startsWith("/discover/tournaments")) return undefined;
      return path.includes("after=CURSOR")
        ? {
            tournaments: [
              {
                tournament: tournament({ _id: "x3", name: "Late Cup" }),
                server_name: "Club",
                registered: 1,
                featured: false,
              },
            ],
          }
        : {
            tournaments: [
              {
                tournament: tournament({ _id: "x2", name: "Early Cup" }),
                server_name: "Club",
                registered: 4,
                featured: false,
              },
            ],
            next: "CURSOR",
          };
    };
    const { DiscoverTournaments } = await import("./DiscoverTournaments");
    mount(() => <DiscoverTournaments />);
    await vi.waitFor(() => expect($("discover-more")).not.toBeNull());
    ($("discover-more") as HTMLElement).click();
    await vi.waitFor(() =>
      expect($("discover-list")?.textContent).toContain("Late Cup"),
    );
    expect($("discover-list")?.textContent).toContain("Early Cup");
    expect($("discover-more")).toBeNull();
  });

  it("explains an empty result and clears the filters", async () => {
    answer = ({ path }) =>
      path.startsWith("/discover/tournaments/summary")
        ? { starting_today: 0, open_registration: 0, live_now: 0 }
        : path.startsWith("/discover/tournaments")
          ? []
          : undefined;
    const { DiscoverTournaments } = await import("./DiscoverTournaments");
    mount(() => <DiscoverTournaments />);
    await settle();
    expect($("discover-empty")?.textContent).toContain("No public tournaments");
  });
});

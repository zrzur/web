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

/**
 * Proposal 0007, "Server cost": the commentary room's on-air time and
 * close, the commentator's share quality, archived tournaments and the
 * listeners of a full room
 */

type Call = { method: string; path: string; body?: any };
const calls: Call[] = [];
let answer: (call: Call) => any = () => undefined;
const handlers: ((event: unknown) => void)[] = [];
const voiceRooms = new Map<string, any>();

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
  events: {
    on: (_: string, handler: (event: unknown) => void) =>
      handlers.push(handler),
    off: (_: string, handler: (event: unknown) => void) => {
      const index = handlers.indexOf(handler);
      if (index >= 0) handlers.splice(index, 1);
    },
  },
  channels: { get: (id: string) => voiceRooms.get(id) },
  users: { get: () => undefined, fetch: async () => undefined },
  servers: { get: () => undefined },
};
const emit = (event: unknown) => [...handlers].forEach((h) => h(event));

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
  useModals: () => ({ openModal: vi.fn(), isOpen: () => false }),
}));
vi.mock("@revolt/routing", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/" }),
  useParams: () => ({}),
  Navigate: () => null,
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({
    appDrawer: () => undefined,
    layout: { setNextPath: () => undefined },
  }),
}));
const voice = {
  channel: () => undefined as any,
  voiceOnly: () => false,
  connect: vi.fn(),
};
vi.mock("@revolt/rtc", () => ({ useVoice: () => voice }));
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
vi.mock("@revolt/ui", () => ({
  Button: (props: any) => (
    <button
      type="button"
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
  Header: (props: any) => <header>{props.children}</header>,
  TextField: (props: any) => (
    <input
      data-testid={props["data-testid"] ?? props.testId}
      value={props.value ?? ""}
      onInput={(e) => props.onInput?.(e)}
    />
  ),
  Toggle: (props: any) => (
    <input
      type="checkbox"
      id={props.id}
      checked={props.checked}
      onChange={() => props.onChange?.(!props.checked)}
    />
  ),
  DateTimeField: (props: any) => <div data-testid={props.testId} />,
  FloatingSelect: (props: any) => (
    <div data-testid={props["data-testid"]}>{props.children}</div>
  ),
  Checkbox: (props: any) => <input type="checkbox" checked={props.checked} />,
  MenuItem: (props: any) => <span>{props.children}</span>,
  NumberStepper: (props: any) => (
    <input
      role="spinbutton"
      data-testid={props["data-testid"]}
      value={props.value ?? ""}
    />
  ),
}));

/* ---------- fixtures ---------- */

const server: any = {
  id: "S1",
  name: "Srv",
  channels: [],
  orderedRoles: [],
  categories: [],
  permission: 0n,
  havePermission: () => false,
};

const HOUR = 60 * 60 * 1000;

function tournament(partial: any = {}): any {
  return {
    _id: "T1",
    server: "S1",
    creator: "boss",
    name: "Winter Cup",
    game: { name: "Chess" },
    format: "SingleElimination",
    team_size: 1,
    max_participants: 8,
    registration_opens_at: "2026-12-01T10:00:00Z",
    registration_closes_at: "2026-12-02T10:00:00Z",
    starts_at: "2026-12-03T18:00:00Z",
    checkin_minutes: 0,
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
    status: "Running",
    no_show_minutes: 10,
    ...partial,
  };
}

function onAir(commentary: any = {}) {
  return tournament({
    commentary: {
      enabled: true,
      commentators: ["me"],
      channel: "C1",
      ...commentary,
    },
  });
}

const free = { level: 0, limits: { tournament_commentary_hours: 3 } };
const levelThree = { level: 3, limits: { tournament_commentary_hours: 0 } };

/** The routes of a server whose running tournament has a commentary room */
function serve(t: any, perks: any = free) {
  answer = ({ method, path }) => {
    if (path === "/servers/S1") return { tournaments: { enabled: true } };
    if (path === "/servers/S1/perks") return perks;
    if (method === "get" && path.startsWith("/servers/S1/tournaments?"))
      return [t];
    if (method === "get" && path === "/servers/S1/tournaments/T1")
      return { tournament: t };
    return undefined;
  };
}

/* ---------- mounting ---------- */

let dispose: (() => void) | undefined;

beforeEach(async () => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  calls.length = 0;
  voiceRooms.clear();
  answer = () => undefined;
  const { resetSettingsCache } = await import("./serverSettings");
  resetSettingsCache();
  const { forgetRunning } = await import("./tournamentApi");
  forgetRunning();
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

beforeAll(async () => {
  await Promise.all([
    import("./CommentaryRoom"),
    import("./Commentary"),
    import("./TournamentDetail"),
    import("./TournamentForm"),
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
const settle = async () => {
  for (let i = 0; i < 25; i++) await new Promise((r) => setTimeout(r, 2));
};

const room: any = { id: "C1", serverId: "S1" };

/* ---------- the commentary room ---------- */

describe("commentary room on air", () => {
  it("shows the time on air and, on a free server, the time left", async () => {
    serve(
      onAir({
        on_air_since: new Date(Date.now() - HOUR).toISOString(),
        closes_at: new Date(Date.now() + 2 * HOUR).toISOString(),
      }),
    );
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-on-air")).not.toBeNull());
    expect($("commentary-on-air")!.textContent).toMatch(/On air 1:00:0\d/);
    expect($("commentary-time-left")!.textContent).toMatch(
      /1:59:5\d left today/,
    );
    expect($("commentary-closing")).toBeNull();
  });

  it("has no time left and no hint on Level 3", async () => {
    serve(
      onAir({ on_air_since: new Date(Date.now() - 5 * HOUR).toISOString() }),
      levelThree,
    );
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-on-air")).not.toBeNull());
    await settle();
    expect($("commentary-on-air")!.textContent).toMatch(/5:00:0\d/);
    expect($("commentary-time-left")).toBeNull();
    expect($("level-lock")).toBeNull();
  });

  it("shows the calm notice with the Level 3 hint ten minutes before the close", async () => {
    serve(
      onAir({
        on_air_since: new Date(
          Date.now() - 3 * HOUR + 8 * 60_000,
        ).toISOString(),
        closes_at: new Date(Date.now() + 8 * 60_000).toISOString(),
      }),
    );
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-closing")).not.toBeNull());
    expect($("commentary-closing")!.textContent).toContain(
      "The commentary closes in 8 minutes.",
    );
    expect($("commentary-closing")!.textContent).toContain(
      "On free servers the commentary runs up to 3 hours a day; Level 3 has no limit.",
    );
    expect(
      $("commentary-closing")!.querySelector('[data-testid="level-lock"]'),
    ).not.toBeNull();
  });

  it("counts the time left from the server's closes_at (the day's time)", async () => {
    serve(
      onAir({
        on_air_since: new Date(Date.now() - HOUR).toISOString(),
        closes_at: new Date(Date.now() + 6 * 60_000).toISOString(),
      }),
    );
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-closing")).not.toBeNull());
    expect($("commentary-time-left")!.textContent).toMatch(
      /[56]:\d\d left today/,
    );
    expect($("commentary-closing")!.textContent).toContain("6 minutes");
  });

  it("shows the notice when the server says the room is closing", async () => {
    serve(onAir({ on_air_since: new Date(Date.now() - HOUR).toISOString() }));
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-on-air")).not.toBeNull());
    await settle();
    expect($("commentary-closing")).toBeNull();
    emit({
      type: "TournamentCommentaryClosing",
      id: "T1",
      server: "S1",
      closes_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    });
    await vi.waitFor(() => expect($("commentary-closing")).not.toBeNull());
    expect($("commentary-closing")!.textContent).toContain("10 minutes");
  });

  it("says the commentary closed, and a commentator reopens it", async () => {
    const closed = onAir({
      on_air_since: new Date(Date.now() - 3 * HOUR).toISOString(),
      closed_at: new Date().toISOString(),
    });
    serve(closed);
    const base = answer;
    answer = (call) =>
      call.method === "post" &&
      call.path === "/servers/S1/tournaments/T1/commentary/open"
        ? onAir({ on_air_since: new Date().toISOString() })
        : base(call);
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-ended")).not.toBeNull());
    expect($("commentary-ended")!.textContent).toContain(
      "The commentary has closed",
    );
    expect($("commentary-used-up")!.textContent).toContain(
      "Today's commentary time is used up; it opens again tomorrow. Level 3 has no limit.",
    );
    expect(
      $("commentary-strip")!.querySelector('[data-testid="level-lock"]'),
    ).not.toBeNull();
    (($("commentary-reopen") as HTMLElement) ?? undefined).click();
    await vi.waitFor(() => expect($("commentary-on-air")).not.toBeNull());
    expect($("commentary-ended")).toBeNull();
    expect(
      calls.some(
        (c) =>
          c.method === "post" &&
          c.path === "/servers/S1/tournaments/T1/commentary/open",
      ),
    ).toBe(true);
  });

  it("says Zrzur is busy when the reopen is refused for that", async () => {
    serve(
      onAir({
        on_air_since: new Date(Date.now() - HOUR).toISOString(),
        closed_at: new Date().toISOString(),
      }),
    );
    const base = answer;
    answer = (call) =>
      call.method === "post" &&
      call.path === "/servers/S1/tournaments/T1/commentary/open"
        ? Object.assign(new Error("busy"), {
            type: "TournamentConflict",
            reason: "instance_busy",
          })
        : base(call);
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-reopen")).not.toBeNull());
    ($("commentary-reopen") as HTMLElement).click();
    await vi.waitFor(() => expect($("commentary-busy")).not.toBeNull());
    expect($("commentary-used-up")).toBeNull();
  });

  it("says the organisers switched it off, and offers no reopen", async () => {
    serve(
      onAir({
        on_air_since: undefined,
        closed_at: new Date().toISOString(),
        closed_reason: "Organiser",
      }),
    );
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-switched-off")).not.toBeNull());
    expect($("commentary-used-up")).toBeNull();
    expect($("commentary-busy")).toBeNull();
    expect($("commentary-reopen")).toBeNull();
  });

  it("offers no reopen to a listener", async () => {
    serve(
      tournament({
        commentary: {
          enabled: true,
          commentators: ["someone"],
          channel: "C1",
          closed_at: new Date().toISOString(),
        },
      }),
    );
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-ended")).not.toBeNull());
    await settle();
    expect($("commentary-reopen")).toBeNull();
  });

  it("stays away from other voice rooms and from servers that send no time", async () => {
    serve(onAir({ channel: "other" }));
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await settle();
    expect($("commentary-strip")).toBeNull();
    dispose?.();
    serve(onAir());
    mount(() => <CommentaryStrip channel={room} />);
    await settle();
    expect($("commentary-strip")).toBeNull();
  });
});

describe("commentary listener with the voice only", () => {
  afterEach(() => {
    voice.channel = () => undefined;
    voice.voiceOnly = () => false;
  });

  it("says Zrzur shows the voice only when the join answer had no video", async () => {
    voice.channel = () => room;
    voice.voiceOnly = () => true;
    serve(onAir({ on_air_since: new Date(Date.now() - HOUR).toISOString() }));
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() =>
      expect($("commentary-voice-only")?.textContent).toBe(
        "Zrzur is showing the voice only right now: too many people are watching.",
      ),
    );
  });

  it("says nothing with video, or in another room", async () => {
    voice.channel = () => ({ id: "other" });
    voice.voiceOnly = () => true;
    serve(onAir({ on_air_since: new Date(Date.now() - HOUR).toISOString() }));
    const { CommentaryStrip } = await import("./CommentaryRoom");
    mount(() => <CommentaryStrip channel={room} />);
    await vi.waitFor(() => expect($("commentary-strip")).not.toBeNull());
    expect($("commentary-voice-only")).toBeNull();
  });
});

describe("commentator share quality", () => {
  it("names 720p 30 FPS and what Level 3 gives on a free server", async () => {
    answer = ({ path }) =>
      path === "/servers/S1/perks"
        ? {
            level: 0,
            limits: { tournament_screen_quality: 720 },
            top: { tournament_screen_quality: 1080 },
          }
        : undefined;
    const { CommentaryShareQuality } = await import("./CommentaryRoom");
    mount(() => <CommentaryShareQuality cap={720} serverId="S1" />);
    await settle();
    const quality = $("commentary-share-quality")!;
    expect(quality.textContent).toContain("720p · 30 FPS");
    expect(quality.textContent).toContain("1080p · 60 FPS with Level 3");
    expect(quality.querySelector('[data-testid="level-lock"]')).not.toBeNull();
  });

  it("shows 1080p 60 FPS alone on Level 3", async () => {
    const { CommentaryShareQuality } = await import("./CommentaryRoom");
    mount(() => <CommentaryShareQuality cap={1080} serverId="S1" />);
    await settle();
    expect($("commentary-share-quality")!.textContent).toBe("1080p · 60 FPS");
    expect($("level-lock")).toBeNull();
  });
});

/* ---------- archived ---------- */

describe("archived tournament", () => {
  it("keeps the summary, standings, champion and trophies, without the bracket", async () => {
    answer = ({ method, path }) => {
      if (path === "/servers/S1/perks")
        return { level: 0, limits: { tournament_history_days: 90 } };
      if (method !== "get") return undefined;
      if (path === "/servers/S1/tournaments/T1")
        return {
          tournament: tournament({
            status: "Finished",
            archived: true,
            champion: "PB",
          }),
        };
      if (path.startsWith("/servers/S1/tournaments/T1/participants"))
        return [
          {
            _id: "PA",
            tournament: "T1",
            name: "Alpha",
            captain: "a",
            members: ["a"],
            invited: [],
            status: "Eliminated",
          },
          {
            _id: "PB",
            tournament: "T1",
            name: "Bravo",
            captain: "b",
            members: ["b"],
            invited: [],
            status: "CheckedIn",
          },
        ];
      // the matches, log and votes are gone; the final tables stay
      if (path === "/servers/S1/tournaments/T1/matches")
        return {
          matches: [],
          standings: [
            [
              {
                participant: "PB",
                played: 3,
                wins: 2,
                losses: 1,
                score_for: 4,
                score_against: 3,
              },
              {
                participant: "PA",
                played: 3,
                wins: 2,
                losses: 1,
                score_for: 5,
                score_against: 3,
              },
            ],
          ],
        };
      if (path.startsWith("/servers/S1/tournaments/T1/")) return [];
      return undefined;
    };
    const { TournamentDetail } = await import("./TournamentDetail");
    mount(() => <TournamentDetail server={server} tournamentId="T1" />);
    await vi.waitFor(() => expect($$("archived-row").length).toBe(2));
    expect($("tournament-champion")!.textContent).toContain("Bravo");
    expect($("tournament-archived")!.textContent).toContain("90 days");
    expect(
      $("tournament-archived")!.querySelector('[data-testid="level-lock"]'),
    ).not.toBeNull();
    const rows = $$("archived-row").map((row) => row.textContent);
    // the server's order (it put the champion first, head-to-head)
    expect(rows[0]).toContain("Bravo");
    expect(rows[0]).toContain("1");
    expect(rows[0]).toContain("2 W · 1 L");
    expect(rows[1]).toContain("Alpha");
    expect(rows[1]).toContain("2");
    expect($("archived-trophies")!.textContent).toContain("Bravo");
    expect($("tournament-tab-standings")).not.toBeNull();
    for (const gone of ["bracket", "matches", "log", "participants"])
      expect($(`tournament-tab-${gone}`)).toBeNull();
    expect($("bracket")).toBeNull();
    expect($("bracket-empty")).toBeNull();
    expect($("match-list")).toBeNull();
    expect($("tournament-error")).toBeNull();
  });

  it("shows each group's final table on its own", async () => {
    const row = (participant: string, wins: number) => ({
      participant,
      played: 2,
      wins,
      losses: 2 - wins,
      score_for: wins * 2,
      score_against: 2,
    });
    answer = ({ method, path }) => {
      if (method !== "get") return undefined;
      if (path === "/servers/S1/tournaments/T1")
        return {
          tournament: tournament({
            status: "Finished",
            format: "GroupsKnockout",
            archived: true,
            champion: "PD",
          }),
        };
      if (path === "/servers/S1/tournaments/T1/matches")
        return {
          matches: [],
          standings: [
            [row("PB", 2), row("PA", 1)],
            [row("PD", 2), row("PC", 0)],
          ],
        };
      if (path.startsWith("/servers/S1/tournaments/T1/participants"))
        return ["PA", "PB", "PC", "PD"].map((id, i) => ({
          _id: id,
          tournament: "T1",
          name: ["Alpha", "Bravo", "Charlie", "Delta"][i],
          captain: id,
          members: [id],
          invited: [],
          status: "Eliminated",
        }));
      if (path.startsWith("/servers/S1/tournaments/T1/")) return [];
      return undefined;
    };
    const { TournamentDetail } = await import("./TournamentDetail");
    mount(() => <TournamentDetail server={server} tournamentId="T1" />);
    await vi.waitFor(() => expect($$("archived-table").length).toBe(2));
    const [first, second] = $$("archived-table");
    expect(first.querySelector("h3")!.textContent).toBe("Group A");
    expect(second.querySelector("h3")!.textContent).toBe("Group B");
    const names = (table: Element) =>
      Array.from(table.querySelectorAll('[data-testid="archived-row"]')).map(
        (r) => r.querySelector(".name")!.textContent,
      );
    expect(names(first)).toEqual(["Bravo", "Alpha"]);
    expect(names(second)).toEqual(["Delta", "Charlie"]);
  });

  it("opens a match link of an archived tournament without an error", async () => {
    answer = ({ method, path }) =>
      method === "get" && path === "/servers/S1/tournaments/T1"
        ? {
            tournament: tournament({ status: "Finished", archived: true }),
          }
        : path.startsWith("/servers/S1/tournaments/T1/")
          ? []
          : undefined;
    const { TournamentDetail } = await import("./TournamentDetail");
    mount(() => (
      <TournamentDetail server={server} tournamentId="T1" matchId="M1" />
    ));
    await vi.waitFor(() => expect($("tournament-archived")).not.toBeNull());
    expect(document.body.textContent).not.toContain(
      "This match is not part of the tournament.",
    );
  });

  it("shows the bracket as before when archived is not sent", async () => {
    answer = ({ method, path }) =>
      method === "get" && path === "/servers/S1/tournaments/T1"
        ? { tournament: tournament({ status: "Finished" }) }
        : path.startsWith("/servers/S1/tournaments/T1/")
          ? []
          : undefined;
    const { TournamentDetail } = await import("./TournamentDetail");
    mount(() => <TournamentDetail server={server} tournamentId="T1" />);
    await vi.waitFor(() => expect($("tournament-tab-bracket")).not.toBeNull());
    expect($("tournament-archived")).toBeNull();
    expect($("tournament-tab-standings")).toBeNull();
  });
});

/* ---------- listeners ---------- */

describe("commentary listeners", () => {
  const listeners = (count: number) =>
    new Map(Array.from({ length: count }, (_, i) => [`u${i}`, {}]));

  it("says the room is full at 25 listeners on a free server", async () => {
    voiceRooms.set("C1", { id: "C1", voiceParticipants: listeners(26) });
    answer = ({ path }) =>
      path === "/servers/S1/perks"
        ? { level: 0, limits: { tournament_listeners: 25 } }
        : undefined;
    const { CommentaryBadge } = await import("./Commentary");
    mount(() => <CommentaryBadge tournament={onAir()} />);
    await vi.waitFor(() =>
      expect($("commentary-listen")!.textContent).toContain("Room full"),
    );
  });

  it("lets the 26th listener in on Level 3 (1000)", async () => {
    voiceRooms.set("C1", { id: "C1", voiceParticipants: listeners(26) });
    answer = ({ path }) =>
      path === "/servers/S1/perks"
        ? { level: 3, limits: { tournament_listeners: 1000 } }
        : undefined;
    const { CommentaryBadge } = await import("./Commentary");
    mount(() => <CommentaryBadge tournament={onAir()} />);
    await settle();
    expect($("commentary-listen")!.textContent).toContain("Listen");
    expect($("commentary-listen")!.textContent).not.toContain("Room full");
  });

  it("names 25 listeners and 1000 with Level 3 in the form", async () => {
    answer = ({ path }) =>
      path === "/servers/S1/perks"
        ? {
            level: 0,
            limits: { tournament_listeners: 25 },
            top: { tournament_listeners: 1000 },
          }
        : path === "/servers/S1"
          ? { tournaments: { enabled: true } }
          : undefined;
    const { TournamentForm } = await import("./TournamentForm");
    const manager = {
      ...server,
      permission: 2n ** 51n,
      havePermission: () => true,
    };
    mount(() => <TournamentForm server={manager} />);
    await settle();
    (document.getElementById("field-commentary") as HTMLInputElement).click();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        "The room holds 25 listeners.",
      ),
    );
    expect(document.body.textContent).toContain("1,000 with Level 3.");
  });
});

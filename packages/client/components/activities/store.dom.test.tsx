import { i18n } from "@lingui/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./place", async (real) => ({
  ...(await real<typeof import("./place")>()),
  activityZone: () => ({ scheme: "http", host: "localhost", port: "4000" }),
}));

vi.mock("./direct", () => ({ stopsDirectConnections: () => true }));

import { hearPage } from "./doings";
import { launch } from "./flow";
import * as place from "./place";
import {
  type Lent,
  attach,
  joinOwn,
  mine,
  openApp,
  problem,
  runningIn,
  session,
  speakThrough,
  take,
} from "./store";

const ME = "01ME0000000000000000000000";
const APP = "01APP000000000000000000000";
const TOKEN = "the-session-token-of-the-person";

const card = { app_id: APP, name: "Game", developer: "Dev" } as never;
const activity = (more: object = {}) =>
  ({
    _id: "S1",
    kind: "app",
    revision: 1,
    people: [ME],
    host: ME,
    app: {
      app_id: APP,
      name: "Game",
      developer: "Dev",
      known_as: { [ME]: { id: "77", name: "Ann" } },
    },
    ...more,
  }) as never;
const opened = (more: object = {}) =>
  ({
    session: activity(),
    open: `http://${APP.toLowerCase()}.localhost:4000/.zrzur/start?ticket=T`,
    person: "77",
    launch_token: "launch",
    allowed: [],
    ...more,
  }) as never;

function setup() {
  const listeners: Record<string, (e: unknown) => void> = {};
  const raw = vi.fn(async (method: string, path: string): Promise<unknown> => {
    if (method.toUpperCase() === "GET" && path.endsWith("/activities"))
      return { activities: {} };
    return {};
  });
  const channel = {
    id: "ROOM",
    name: "Living room",
    serverId: "SERVER",
    type: "TextChannel",
    isVoiceRoom: true,
  };
  let room: string | undefined = "ROOM";
  const lent = {
    client: {
      user: { id: ME, displayName: "Ann" },
      sessionId: TOKEN,
      api: { raw },
      channels: new Map([["ROOM", channel]]),
      servers: { toList: () => [] },
      events: {
        on: (n: string, f: never) => (listeners[n] = f),
        off: vi.fn(),
        send: vi.fn(),
      },
      on: vi.fn(),
      off: vi.fn(),
      configuration: { features: { room_apps: true } },
    },
    callRoom: () => room,
    language: () => "en",
    ask: vi.fn(async () => undefined),
    show: vi.fn(),
    say: vi.fn(),
    goTo: vi.fn(),
    call: vi.fn(),
    profile: vi.fn(),
  };
  const stop = attach(lent as unknown as Lent);
  return {
    raw,
    lent,
    stop,
    hangUp: () => (room = undefined),
    event: (e: unknown) => listeners.event(e),
  };
}
let s: ReturnType<typeof setup>;
beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  s = setup();
});
afterEach(() => {
  speakThrough(undefined);
  s.stop();
});
const left = () =>
  s.raw.mock.calls.some(
    ([m, p]) => m.toUpperCase() === "DELETE" && p.includes("ROOM"),
  );

describe("going in", () => {
  it("opens the page the server names, on the activities' place", () => {
    openApp("ROOM", card, opened());
    expect(session()?.page?.origin).toBe(
      `http://${APP.toLowerCase()}.localhost:4000`,
    );
    expect(mine()?._id).toBe("S1");
  });

  it.each([
    "https://evil.example/.zrzur/start?ticket=T",
    "http://other.localhost:4000/.zrzur/start?ticket=T",
    `http://${APP.toLowerCase()}.localhost:4001/.zrzur/start?ticket=T`,
    "javascript:alert(1)",
    `${location.origin}/`,
  ])("opens nothing at %s and gives the seat back", (open) => {
    openApp("ROOM", card, opened({ open }));
    expect(session()).toBeUndefined();
    expect(left()).toBe(true);
    expect(problem()?.what.type).toBe("Broken");
  });

  it("opens nothing when another app came back than was pressed", () => {
    openApp("ROOM", { ...(card as object), app_id: "X" } as never, opened());
    expect(session()).toBeUndefined();
    expect(left()).toBe(true);
  });

  it("opens nothing after the call was left", async () => {
    s.hangUp();
    openApp("ROOM", card, opened());
    expect(session()).toBeUndefined();
    s.raw.mockClear();
    await joinOwn("ROOM", "watch");
    expect(s.raw).not.toHaveBeenCalled();
  });

  it("offers no page where the server's place for them is not set", () => {
    expect(
      place.pageAddress("http://a.localhost:4000/x", "a", undefined, location),
    ).toBeUndefined();
  });
});

describe("following the server", () => {
  it("ends with the activity, and says so", () => {
    openApp("ROOM", card, opened());
    s.event({
      type: "RoomActivityUpdate",
      id: "ROOM",
      activity: null,
      now: Date.now(),
    });
    expect(session()).toBeUndefined();
    expect(problem()?.what).toEqual({ type: "Ended", name: "Game" });
  });

  it("ends when the server took the person out", () => {
    openApp("ROOM", card, opened());
    take("ROOM", activity({ people: ["SOMEONE"], revision: 2 }));
    expect(session()).toBeUndefined();
    expect(runningIn("ROOM")).toHaveLength(1);
  });

  it("does not go back to an older state", () => {
    openApp("ROOM", card, opened());
    take("ROOM", activity({ revision: 5 }));
    take("ROOM", activity({ revision: 4, people: [] }));
    expect(session()).toBeDefined();
  });

  it("knows nothing any more after signing out", () => {
    openApp("ROOM", card, opened());
    s.stop();
    expect(session()).toBeUndefined();
    expect(runningIn("ROOM")).toEqual([]);
  });
});

describe("what a page is told", () => {
  const look = (front: boolean, pressed: boolean) => () => ({ front, pressed });
  const ask = (cmd: string, args: object = {}, nonce = "n1") =>
    JSON.stringify([1, { cmd, nonce, args }]);

  it("never holds the session token or the account's own id", () => {
    const said: unknown[] = [];
    openApp("ROOM", card, opened());
    speakThrough((v) => said.push(v));
    hearPage(
      JSON.stringify([0, { v: 1, encoding: "json", client_id: APP }]),
      look(true, true),
    );
    for (const cmd of [
      "GET_CHANNEL",
      "GET_ACTIVITY_INSTANCE_CONNECTED_PARTICIPANTS",
      "GET_INSTANCE_CONNECTED_PARTICIPANTS",
      "GET_USER",
      "USER_SETTINGS_GET_LOCALE",
      "GET_SESSION_TOKEN",
      "GET_CHANNEL_PERMISSIONS",
    ])
      hearPage(
        ask(cmd, { id: ME, user_id: ME, channel_id: "ROOM" }),
        look(true, true),
      );
    expect(said.length).toBeGreaterThan(3);
    const all = JSON.stringify(said);
    expect(all).not.toContain(TOKEN);
    expect(all).not.toContain(ME);
  });

  it("gets no box without a press, or from out of sight", () => {
    openApp("ROOM", card, opened());
    speakThrough(() => undefined);
    hearPage(
      JSON.stringify([0, { v: 1, encoding: "json", client_id: APP }]),
      look(true, true),
    );
    const link = ask("OPEN_EXTERNAL_LINK", { url: "https://game.example/" });
    hearPage(link, look(true, false));
    hearPage(link, look(false, true));
    expect(s.lent.ask).not.toHaveBeenCalled();
    hearPage(link, look(true, true));
    expect(s.lent.ask).toHaveBeenCalledTimes(1);
  });
});

describe("the start card from a bot's answer", () => {
  const offers = (list: object) =>
    s.raw.mockImplementation(async (_, path) =>
      path.endsWith("/room_apps") ? list : [],
    );
  it("comes for the room of the call, and starts nothing", async () => {
    offers({ enabled: true, apps: [card] });
    await launch(APP, "ROOM");
    expect(s.lent.show).toHaveBeenCalledWith(
      expect.objectContaining({ view: "start", channel: "ROOM", card }),
    );
    expect(s.raw.mock.calls.every(([m]) => m.toUpperCase() === "GET")).toBe(
      true,
    );
  });
  it("joins the same one, and says when another is in the way", async () => {
    offers({ enabled: true, apps: [card], activity: activity() });
    await launch(APP, "ROOM");
    expect(s.lent.show).toHaveBeenCalledWith(
      expect.objectContaining({ join: "S1" }),
    );
    s.lent.show.mockClear();
    offers({
      enabled: true,
      apps: [card],
      activity: activity({ kind: "watch", app: undefined }),
    });
    await launch(APP, "ROOM");
    expect(s.lent.show).not.toHaveBeenCalled();
    expect(s.lent.say).toHaveBeenCalledTimes(1);
  });
  it("is not shown outside a call, nor where it is not offered", async () => {
    offers({ enabled: true, apps: [] });
    await launch(APP, "ROOM");
    s.hangUp();
    offers({ enabled: true, apps: [card] });
    await launch(APP, "ROOM");
    expect(s.lent.show).not.toHaveBeenCalled();
    expect(s.lent.say).toHaveBeenCalledTimes(2);
  });
});

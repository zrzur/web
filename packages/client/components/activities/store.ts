/**
 * What runs where, and the one activity this person is in. The server
 * decides everything; this follows its events and answers. Loaded only when
 * the server has activities on.
 */
import { batch, createRoot, createSignal } from "solid-js";

import { ReactiveMap } from "@solid-primitives/map";
import type { Channel, Client } from "@zrzur/sdk/solid";

import { type WatchStep, activityApi, errorType } from "./api";
import { type Box, type Place, type Refused, Bridge } from "./bridge";
import type { Json, Person } from "./known";
import { isChatPlace } from "./mayRun";
import { type PageAddress, activityZone, pageAddress } from "./place";
import type {
  ActivityKind,
  AppCard,
  Opened,
  RoomActivity,
  RoomActivityInfo,
} from "./types";
import type { BoxAnswers, BoxView } from "./views";

/** What the app lends to this part */
export type Lent = {
  client: Client;
  /** the voice room this person's call is in, once it is connected */
  callRoom(): string | undefined;
  language(): string;
  /** one of our boxes; undefined when it was closed without an answer */
  ask<V extends BoxView>(view: V): Promise<BoxAnswers[V["view"]] | undefined>;
  /** one of our boxes that nobody waits for */
  show(view: BoxView): void;
  /** a line at the bottom of the window */
  say(text: string): void;
  goTo(channel: string): void;
  /** join the call of this voice room */
  call(channel: string): void;
  profile(user: string): void;
};

export type Session = {
  channel: string;
  id: string;
  kind: ActivityKind;
  chat: boolean;
  /** the app of a developer's test, which only its testers see */
  test?: string;
  /** what is told to its page; none for "watch together" */
  bridge?: Bridge;
  page?: PageAddress;
};

/** Why something did not work, put into words by the screens */
export type Problem =
  | { type: string }
  | { type: "Flood" | "Silent" | "Broken" }
  | { type: "Ended"; name: string };

const make = () =>
  createRoot(() => ({
    session: createSignal<Session>(),
    loaded: createSignal(false),
    busy: createSignal<string>(),
    problem: createSignal<{ channel: string; what: Problem }>(),
    volume: createSignal(1),
    length: createSignal<{ id: string; ms: number }>(),
    failed: createSignal<string>(),
    seeking: createSignal<number>(),
    using: createSignal<Lent>(),
    line: createSignal(0),
  }));
const signals = make();

export const [session, setSession] = signals.session;
export const [loaded, setLoaded] = signals.loaded;
export const [busy, setBusy] = signals.busy;
export const [problem, setProblem] = signals.problem;
export const [volume, setVolume] = signals.volume;
export const [length, setLength] = signals.length;
export const [failed, setFailed] = signals.failed;
export const [seeking, setSeeking] = signals.seeking;

const rooms = new ReactiveMap<string, RoomActivity>();
const tests = new ReactiveMap<string, RoomActivity[]>();
const offers = new ReactiveMap<
  string,
  { own: ActivityKind[]; apps: boolean }
>();

let lent: Lent | undefined;
/** goes up with every session, so a late answer finds its page gone */
let turn = 0;
/** what was refused stays refused when the same activity is opened again */
let refusals: { id: string; refused: Refused } | undefined;
/** how our page is told; set while its frame stands (ActivityLayer.tsx) */
let post: ((value: Json) => void) | undefined;

export const currentTurn = () => turn;
/** Reactive: a screen may be drawn before this part follows the server */
const [using, setUsing] = signals.using;
export { using };
/** goes up with every new connection: what a screen shows is asked anew */
const [line, setLine] = signals.line;
export const speakThrough = (to: typeof post) => (post = to);
export const tellPage = (...values: (Json | undefined)[]) => {
  for (const v of values) if (v !== undefined) post?.(v);
};

const api = () => activityApi(lent!.client);
const myId = () => lent?.client.user?.id ?? "";
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

// ------------------------------------------------------------- the clock

let offset = 0;
let doubt = Infinity;
let learnt = 0;

/** The server's clock, as well as we know it */
export const serverNow = () => Date.now() + offset;

/** `took`: how long the answer needed; none: an event, of unknown age */
function learn(now: number, took?: number) {
  const unsure = took === undefined ? 1000 : took / 2 + 20;
  // clocks drift: what was learnt long ago counts less
  if (unsure > doubt + (Date.now() - learnt) / 1000) return;
  offset = now + (took === undefined ? 0 : took / 2) - Date.now();
  doubt = unsure;
  learnt = Date.now();
}

// ------------------------------------------------------------ what runs

export const isTest = (a: RoomActivity) => !!a.app?.test;

/** Everything that runs in a room, the tests this person may see last */
export function runningIn(channel: string): RoomActivity[] {
  const now = rooms.get(channel);
  return [...(now ? [now] : []), ...(tests.get(channel) ?? [])];
}

/** The activity this person is in, as the server said it last */
export function mine(): RoomActivity | undefined {
  const s = session();
  return s && runningIn(s.channel).find((a) => a._id === s.id);
}

/** What may be opened there; undefined until the server said it */
export const offeredIn = (channel: string) => offers.get(channel);

/**
 * Bots' activities and our drawing game need a place for their pages; a
 * build without one offers "watch together" alone.
 */
export const kindsHere = (own: ActivityKind[]) =>
  own.filter((kind) => kind === "watch" || !!activityZone());

export function mayOpenIn(channel: string) {
  const offer = offers.get(channel);
  if (!offer) return false;
  return kindsHere(offer.own).length > 0 || (offer.apps && !!activityZone());
}

/** Without what only those in it are told */
const isPartial = (a: RoomActivity) =>
  a.kind === "watch"
    ? !a.watch
    : a.kind === "app" && !Object.keys(a.app?.known_as ?? {}).length;

/** One activity, or that there is none, as the server says it */
export function take(channel: string, now: RoomActivity | null) {
  const s = session();
  const here = s?.channel === channel && !s.test;
  if (now) {
    const was = rooms.get(channel);
    if (was && was._id === now._id && now.revision < was.revision) return;
    const inside = here && s.id === now._id && now.people.includes(myId());
    // the same news once more for those outside
    if (inside && was?._id === now._id && isPartial(now)) return;
    rooms.set(channel, now);
  } else rooms.delete(channel);
  if (here) follow(s, now ?? undefined);
}

/** A developer's test: one for each app in a room */
export function takeTest(
  channel: string,
  app: string,
  now: RoomActivity | null,
) {
  const s = session();
  const here = s?.channel === channel && s.test === app;
  const all = tests.get(channel) ?? [];
  const was = all.find((a) => a.app?.app_id === app);
  if (now && was?._id === now._id) {
    if (now.revision < was.revision) return;
    if (here && now.people.includes(myId()) && isPartial(now)) return;
  }
  const rest = all.filter((a) => a.app?.app_id !== app);
  const next = now ? [...rest, now] : rest;
  if (next.length) tests.set(channel, next);
  else tests.delete(channel);
  if (here) follow(s, now ?? undefined);
}

/** The people as their page may know them, by number, in order */
export const knownPeople = (a: RoomActivity): Person[] =>
  a.people.flatMap((id) => {
    const p = a.app?.known_as?.[id];
    return p ? [{ id: p.id, name: p.name }] : [];
  });

function follow(s: Session, now: RoomActivity | undefined) {
  if (!now || now._id !== s.id || !now.people.includes(myId())) {
    const name = now?._id === s.id ? now.app?.name : lastName;
    end();
    if (name) setProblem({ channel: s.channel, what: { type: "Ended", name } });
    return;
  }
  lastName = now.app?.name;
  if (s.kind === "app" && s.bridge)
    tellPage(...s.bridge.setPeople(knownPeople(now)));
}
let lastName: string | undefined;

function takeInfo(channel: string, info: RoomActivityInfo, took: number) {
  learn(info.now, took);
  batch(() => {
    take(channel, info.activity ?? null);
    for (const a of info.tests ?? [])
      if (a.app) takeTest(channel, a.app.app_id, a);
    if (info.available)
      offers.set(channel, {
        own: info.available,
        apps: offers.get(channel)?.apps ?? false,
      });
  });
}

const timed = async <T>(work: Promise<T>): Promise<[T, number]> => {
  const since = performance.now();
  const answer = await work;
  return [answer, performance.now() - since];
};

const asked = new Map<string, Promise<void>>();

/** Ask again the next time: it may have changed since */
export const forgetRoom = (channel: string) => void asked.delete(channel);

/** What runs in this room and what may be opened there, once a connection */
export function fetchRoom(channel: string): Promise<void> {
  line();
  if (!using() || !lent) return Promise.resolve();
  const before = asked.get(channel);
  if (before) return before;
  const by = lent;
  const work = (async () => {
    const [room, apps] = await Promise.allSettled([
      timed(api().room(channel)),
      api().apps(channel),
    ]);
    if (lent !== by) return;
    const enabled = apps.status === "fulfilled" && !!apps.value.enabled;
    if (room.status === "fulfilled") {
      const [info, took] = room.value;
      takeInfo(channel, info, took);
      offers.set(channel, { own: info.available ?? [], apps: enabled });
    } else offers.set(channel, { own: [], apps: enabled });
    // no answer at all is asked again the next time
    if (
      room.status === "rejected" &&
      ["Unknown", "RateLimited"].includes(errorType(room.reason))
    )
      asked.delete(channel);
  })();
  asked.set(channel, work);
  return work;
}

// ------------------------------------------------------------- going in

/** Does the person stand where this runs? A voice room needs the call */
export function standsIn(channel: string) {
  const ch = lent?.client.channels.get(channel);
  if (!ch) return false;
  return isChatPlace(ch) || lent!.callRoom() === channel;
}

const placeOf = (ch: Channel, a: RoomActivity): Place =>
  ch.serverId
    ? {
        channel: ch.id,
        server: ch.serverId,
        name: ch.name ?? "",
        kind: a.place ? 0 : 2,
      }
    : {
        // its developer knows a private chat by a number of its own
        channel: a.app?.room ?? "",
        server: "",
        name: "",
        kind: ch.type === "Group" ? 3 : 1,
      };

function enter(channel: string, a: RoomActivity, more: Partial<Session>) {
  // in one at a time: the server took them out of the other
  end();
  turn++;
  if (more.bridge && refusals?.id === a._id)
    more.bridge.refused = refusals.refused;
  if (more.bridge) refusals = { id: a._id, refused: more.bridge.refused };
  lastName = a.app?.name;
  batch(() => {
    setLoaded(false);
    setLength(undefined);
    setFailed(undefined);
    setSeeking(undefined);
    setProblem(undefined);
    setSession({
      channel,
      id: a._id,
      kind: a.kind,
      chat: !!a.place,
      ...more,
    });
  });
}

/** The page goes, here; the server is not told */
export function end() {
  if (!session()) return;
  turn++;
  setSession(undefined);
}

/** Out of it, by the person's own press or because its page is gone */
export function leave(why?: Problem) {
  const s = session();
  if (!s) return;
  end();
  if (why) setProblem({ channel: s.channel, what: why });
  api()
    .leave(s.channel)
    .catch(() => undefined);
}

export const fail = (channel: string, e: unknown) =>
  setProblem({ channel, what: { type: errorType(e) } });

/** Start one of our own, or join it where it runs */
export async function joinOwn(channel: string, kind: "watch" | "draw") {
  if (!lent || busy() || !standsIn(channel)) return;
  const by = lent;
  setBusy(channel);
  setProblem(undefined);
  try {
    let answer: [RoomActivityInfo, number] | undefined;
    for (let tries = 0; !answer; tries++) {
      try {
        answer = await timed(api().join(channel, kind));
      } catch (e) {
        // the voice server says a moment later that the person is there
        if (errorType(e) !== "NotConnected" || tries >= 5) throw e;
        await pause(600);
      }
    }
    if (lent !== by) return;
    const [info, took] = answer;
    const a = info.activity;
    const gone = () =>
      void api()
        .leave(channel)
        .catch(() => undefined);
    // hung up meanwhile: nobody stays in without a page
    if (!a || !standsIn(channel)) return gone();
    if (a.kind === "watch") enter(channel, a, {});
    else {
      const page = pageAddress(info.open, "draw", activityZone(), location);
      if (!page) {
        gone();
        return void setProblem({ channel, what: { type: "Broken" } });
      }
      const name = by.client.user?.displayName ?? "";
      enter(channel, a, {
        page,
        bridge: new Bridge("draw", { id: "0", name }, undefined, by.language()),
      });
    }
    takeInfo(channel, info, took);
  } catch (e) {
    if (lent === by) fail(channel, e);
  } finally {
    setBusy(undefined);
  }
}

/** The person pressed Play: the page of a bot opens in this room or chat */
export function openApp(
  channel: string,
  card: AppCard,
  opened: Opened,
  custom?: string,
) {
  const a = opened.session;
  const app = a.app;
  const ch = lent?.client.channels.get(channel);
  const out = (type: string) => {
    api()
      .leave(channel)
      .catch(() => undefined);
    setProblem({ channel, what: { type } });
  };
  if (!lent || !ch || !standsIn(channel)) return out("NotConnected");
  const page =
    a.kind === "app" && app
      ? pageAddress(opened.open, app.app_id, activityZone(), location)
      : undefined;
  if (!page || !app || app.app_id !== card.app_id) return out("Broken");
  const launch: Record<string, Json> = {};
  if (custom) launch.custom_id = custom;
  if (opened.referrer_id) launch.referrer_id = opened.referrer_id;
  const bridge = new Bridge(
    app.app_id,
    { id: opened.person, name: app.known_as?.[myId()]?.name ?? "" },
    {
      launchToken: opened.launch_token,
      allowed: opened.allowed ?? [],
      place: placeOf(ch, a),
      referrer: opened.referrer ?? undefined,
      launch,
    },
    lent.language(),
  );
  bridge.setPeople(knownPeople(a));
  const test = app.test ? app.app_id : undefined;
  enter(channel, a, { page, bridge, test });
  if (test) takeTest(channel, app.app_id, a);
  else take(channel, a);
}

// ------------------------------------------------------- watch together

/** May this person change what plays? */
export const maySteer = () => {
  const a = mine();
  return !!a?.watch && (a.host === myId() || !a.watch.host_only);
};

/** One step for everybody; the answer is the new state */
export async function steer(step: WatchStep) {
  const s = session();
  if (!s || s.kind !== "watch") return;
  const now = turn;
  try {
    const [info, took] = await timed(api().steer(s.channel, step));
    if (turn !== now) return;
    setProblem(undefined);
    takeInfo(s.channel, info, took);
  } catch (e) {
    if (turn === now) fail(s.channel, e);
  } finally {
    if (turn === now && step.do !== "add") setSeeking(undefined);
  }
}

let rest: ReturnType<typeof setTimeout> | undefined;
/** The slider moves: everybody jumps once it rests */
export function seekTo(position_ms: number) {
  setSeeking(position_ms);
  clearTimeout(rest);
  const now = turn;
  rest = setTimeout(() => {
    if (turn === now) void steer({ do: "seek", position_ms });
  }, 300);
}

// ------------------------------------------------------------ the server

type Event = { type: string } & Record<string, unknown>;

function hear(e: Event) {
  const id = e.id as string;
  const now = (e.activity ?? null) as RoomActivity | null;
  switch (e.type) {
    case "RoomActivityUpdate":
      learn(e.now as number);
      take(id, now);
      break;
    case "RoomTestActivityUpdate":
      learn(e.now as number);
      takeTest(id, e.app_id as string, now);
      break;
  }
}

/** A sign of life from a chat so often; the server waits for 75 s */
const SIGN = 25_000;

/**
 * Follow this account's server.
 * @returns how to stop: signed out, or another account
 */
export function attach(to: Lent): () => void {
  detach();
  lent = to;
  setUsing(to);
  const { client } = to;
  const onEvent = (e: unknown) => hear(e as Event);
  // a new connection: what was heard before may be old
  const onReady = () => {
    asked.clear();
    rooms.clear();
    tests.clear();
    setLine((n) => n + 1);
    void back();
    void whatRuns(to);
  };
  client.events.on("event", onEvent);
  client.on("ready", onReady);
  const sign = setInterval(() => {
    const s = session();
    if (!s?.chat) return;
    try {
      client.events.send({
        type: "ActivityHere",
        channel: s.channel,
        session: s.id,
      } as never);
    } catch {
      // no connection: the next one asks whether the seat is still there
    }
  }, SIGN);
  void whatRuns(to);
  stop = () => {
    clearInterval(sign);
    client.events.off("event", onEvent);
    client.off("ready", onReady);
  };
  return detach;
}
let stop: (() => void) | undefined;

function detach() {
  stop?.();
  stop = undefined;
  end();
  batch(() => {
    rooms.clear();
    tests.clear();
    offers.clear();
    setProblem(undefined);
    setBusy(undefined);
  });
  asked.clear();
  refusals = undefined;
  doubt = Infinity;
  lent = undefined;
  setUsing(undefined);
}

/** What runs in the servers and chats, one question after the other */
async function whatRuns(by: Lent) {
  const { client } = by;
  const all: (() => Promise<{ activities?: Record<string, unknown> }>)[] = [
    ...client.servers.toList().map((s) => () => api().ofServer(s.id)),
    () => api().ofChats(),
  ];
  for (const ask of all) {
    if (lent !== by) return;
    try {
      const { activities } = await ask();
      if (lent !== by) return;
      batch(() => {
        for (const [id, a] of Object.entries(activities ?? {})) {
          const known = rooms.get(id);
          if (!known || known._id !== (a as RoomActivity)._id)
            take(id, a as RoomActivity);
        }
      });
    } catch {
      // off in this server, or an older one
    }
  }
}

/** After a new connection: is the seat still there? */
async function back() {
  const s = session();
  if (!s) return;
  const now = turn;
  try {
    const [info, took] = await timed(api().room(s.channel));
    if (turn !== now) return;
    takeInfo(s.channel, info, took);
    if (session() && !mine()) end();
  } catch {
    // asked again with the next connection
  }
}

/**
 * One of our boxes for a page. The bridge said it may come up; whatever
 * happens, it counts as closed afterwards.
 */
export async function boxFor<V extends BoxView>(
  box: Box,
  view: V,
): Promise<{ still: boolean; answer: BoxAnswers[V["view"]] | undefined }> {
  const now = turn;
  const s = session();
  const answer = await lent?.ask(view);
  const still = turn === now && session() === s;
  if (still) s?.bridge?.closed(box, answer === undefined);
  return { still, answer };
}

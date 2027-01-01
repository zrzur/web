/**
 * From a press to an open activity: the box that says who made it comes
 * before anything opens, and nothing opens that the person did not press.
 */
import { t } from "@lingui/core/macro";

import { activityApi, answeredBefore, asksNew, errorType } from "./api";
import { stopsDirectConnections } from "./direct";
import type { Came } from "./known";
import { hasFeature, mayRunIn } from "./mayRun";
import { activityZone } from "./place";
import {
  fail,
  fetchRoom,
  forgetRoom,
  joinOwn,
  openApp,
  runningIn,
  session,
  setProblem,
  standsIn,
  using,
} from "./store";
import type {
  ActivityKind,
  ActivityPermission,
  AppCard,
  RoomActivity,
} from "./types";
import { startProblem } from "./words";

const api = () => activityApi(using()!.client);

/** The app's test version beside its published one */
export const isBeside = (card: AppCard, test?: boolean) => !!test && !card.test;

/** The start card, with what was answered before */
export async function showStart(
  channel: string,
  card: AppCard,
  more: { join?: string; came?: Came; test?: boolean } = {},
) {
  const by = using();
  if (!by) return;
  const before = await api()
    .allowed()
    .then((all) => answeredBefore(all, card, isBeside(card, more.test)))
    .catch(() => undefined);
  if (using() !== by) return;
  const wanted = (card.permissions ?? []).map((p) => p.id);
  by.show({
    view: "start",
    channel,
    card: more.test ? { ...card, test: true } : card,
    asks: wanted.map((id) => ({
      id,
      on: !!before?.allowed?.includes(id),
    })),
    asking: asksNew(wanted, before?.asked),
    join: more.join,
    came: more.came ?? {},
  });
}

/**
 * Asks the server to let the person in and opens the page.
 * @param consents what they allowed in the box; none: as answered before
 * @returns why not; `asked`: a box took over
 */
export async function play(
  channel: string,
  card: AppCard,
  data: {
    consents?: ActivityPermission[];
    join?: string;
    came: Came;
    test?: boolean;
  },
  /** the box this was pressed in is gone */
  closed: () => boolean = () => false,
): Promise<{ done: true } | { error: string }> {
  const by = using();
  if (!by) return { error: "Unknown" };
  // before anybody is asked: the page is never loaded here
  if (!stopsDirectConnections()) return { error: "NoShield" };
  try {
    const r = await api().start(channel, card.app_id, {
      platform: "web",
      lang: by.language(),
      consents: data.consents,
      join: data.join,
      custom_id: data.came.custom,
      referrer_id: data.came.referrer,
      test: data.test || undefined,
    });
    if (using() !== by) return { done: true };
    if (r.result === "opened") {
      if (closed()) {
        // closed before the answer: nobody stays in without a page
        void api()
          .leave(channel)
          .catch(() => undefined);
        return { done: true };
      }
      openApp(channel, card, r, data.came.custom);
      by.goTo(channel);
      return { done: true };
    }
    if (!closed())
      by.show({
        view: "start",
        channel,
        card: { ...r.app, can_test: card.can_test },
        asks: (r.app.permissions ?? []).map(({ id }) => ({
          id,
          on: !!r.allowed?.includes(id),
        })),
        asking: true,
        join: data.join,
        came: data.came,
      });
    return { done: true };
  } catch (e) {
    return { error: errorType(e) };
  }
}

let coming = false;
/**
 * The activity a bot answered with, or its own command: the start card, for
 * the chat this was pressed in or else the voice room the person is in.
 * Nothing opens before Play there.
 */
export async function launch(app: string, pressedIn: string) {
  const by = using();
  if (!by || coming) return;
  const places = [pressedIn, by.callRoom()].filter(
    (id, i, all): id is string =>
      !!id &&
      all.indexOf(id) === i &&
      mayRunIn(by.client, by.client.channels.get(id)) &&
      standsIn(id),
  );
  if (!places.length || !activityZone())
    return by.say(
      activityZone() && hasFeature(by.client, "room_activity_chats")
        ? t`Open a chat or join a voice room where activities are switched on.`
        : startProblem(activityZone() ? "NotConnected" : "NotFound"),
    );
  coming = true;
  try {
    let type = "NotFound";
    for (const place of places) {
      const list = await api()
        .apps(place)
        .catch((e) => void (type = errorType(e)));
      if (using() !== by) return;
      const card = list?.apps?.find((a) => a.app_id === app);
      if (!list || !card) continue;
      if (card.platforms && !card.platforms.includes("web")) continue;
      const now = list.activity;
      const same = now?.kind === "app" && now.app?.app_id === app;
      // one of a chat that nobody is in does not stand in the way
      if (now && !same && now.people.length) {
        type = "AlreadyConnected";
        continue;
      }
      await showStart(place, card, { join: same ? now._id : undefined });
      return;
    }
    by.say(startProblem(type));
  } finally {
    coming = false;
  }
}

/** "Join" on what runs in the room: ours at once, a bot's by its card */
export async function joinRunning(
  channel: string,
  a: RoomActivity,
  came: Came = {},
) {
  const by = using();
  if (!by) return;
  if (!standsIn(channel))
    return void goInto({ channel, kind: a.kind, app: a.app?.app_id, came });
  if (a.kind !== "app") return startOwn(channel, a.kind, false);
  if (!a.app) return;
  try {
    const card = await api().card(a.app.app_id);
    await showStart(channel, card, {
      join: a._id,
      came,
      test: a.app.test,
    });
  } catch (e) {
    fail(channel, e);
  }
}

/** Who sees the person's address is said before the first video */
let noted = false;
export async function startOwn(
  channel: string,
  kind: "watch" | "draw",
  starts = true,
) {
  const by = using();
  if (!by) return;
  if (kind === "watch" && !noted) {
    if (!(await by.ask({ view: "watch_note", starts })) || using() !== by)
      return;
    noted = true;
  }
  await joinOwn(channel, kind);
  if (session()?.channel === channel) by.goTo(channel);
}

export type How = "runs" | "other" | "nothing";

/** Is what a link names what runs there? */
export function compare(
  kind: ActivityKind,
  app: string | undefined,
  now: RoomActivity[],
): How {
  if (
    now.some(
      (a) => a.kind === kind && (kind !== "app" || a.app?.app_id === app),
    )
  )
    return "runs";
  return now.some((a) => !a.app?.test) ? "other" : "nothing";
}

/** So long the call may take to stand */
const WAIT = 30_000;
let going = 0;

/**
 * To the room, into its call, and into what runs there. An invitation never
 * opens anything new, unless `start` was pressed.
 */
export async function goInto(to: {
  channel: string;
  kind: ActivityKind;
  app?: string;
  came: Came;
  /** nothing runs there any more: ask whether to open this */
  start?: AppCard;
}) {
  const by = using();
  if (!by) return;
  const turn = ++going;
  by.goTo(to.channel);
  if (!standsIn(to.channel)) by.call(to.channel);
  const until = Date.now() + WAIT;
  while (!standsIn(to.channel)) {
    if (Date.now() > until || turn !== going || using() !== by) return;
    await new Promise((done) => setTimeout(done, 300));
  }
  forgetRoom(to.channel);
  await fetchRoom(to.channel);
  if (turn !== going || using() !== by || session()?.channel === to.channel)
    return;
  const all = runningIn(to.channel);
  // they pressed "Start" on an invitation that was over
  if (to.start && !all.length)
    return showStart(to.channel, to.start, { came: to.came });
  if (compare(to.kind, to.app, all) === "runs") {
    const a = all.find(
      (a) =>
        a.kind === to.kind && (to.kind !== "app" || a.app?.app_id === to.app),
    )!;
    return joinRunning(to.channel, a, to.came);
  }
  setProblem({
    channel: to.channel,
    what: { type: all.length ? "AlreadyConnected" : "Gone" },
  });
}

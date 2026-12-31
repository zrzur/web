/**
 * What the app does when the page of an activity asks for something. The
 * bridge has decided already whether it may; here the server or the person
 * is asked, and the page gets the bridge's words. No answer carries more
 * than that: no session token, no id of an account the person did not
 * share, nothing of a chat.
 */
import { activityApi, errorStatus } from "./api";
import type { Do, Wish } from "./bridge";
import { WISH_COMMAND } from "./bridge";
import type { Came, Json, Person } from "./known";
import { playingAnswer } from "./known";
import { anywhereLink, inviteLink } from "./links";
import { fromData, madeAnew } from "./pictures";
import {
  type Session,
  boxFor,
  currentTurn,
  leave,
  mine,
  session,
  tellPage,
  using,
} from "./store";

/** The page is in front and the person pressed in it: the host looks */
export type Look = () => { front: boolean; pressed: boolean };

const running = () => {
  const s = session();
  const app = mine()?.app;
  return s?.kind === "app" && app
    ? { room: s.channel, session: s.id, app: app.app_id, name: app.name }
    : undefined;
};

/** The link into this room, where it is in a server */
export function linkHere(s: Session, came?: Came) {
  const ch = using()?.client.channels.get(s.channel);
  const app = s.kind === "app" ? mine()?.app?.app_id : undefined;
  return ch && inviteLink(location.origin, ch, s.kind, app, came);
}

/** One message of the page, as it came */
export function hearPage(raw: string, look: Look) {
  const s = session();
  const b = s?.bridge;
  if (!b) return;
  seen(s, look);
  const what = b.hear(raw);
  if (what) carryOut(s, what, look);
}

function seen(s: Session, look: Look) {
  const { front, pressed } = look();
  s.bridge!.front = front;
  // the browser only says "within the last seconds"
  s.bridge!.pressed = pressed ? performance.now() : undefined;
}

function carryOut(s: Session, what: Do, look: Look) {
  const b = s.bridge!;
  const api = activityApi(using()!.client);
  const turn = currentTurn();
  const still = () => currentTurn() === turn;
  switch (what.do) {
    case "send":
      return tellPage(what.value, ...b.firstNews());
    case "close":
      return leave();
    case "link":
      return void boxFor("link", { view: "link", url: what.url }).then((r) => {
        if (r.still) tellPage(b.linkAnswer(what.nonce, !!r.answer));
      });
    case "invite":
      tellPage(what.answer);
      return void boxFor("invite", {
        view: "share",
        what: "invite",
        words: null,
        link: linkHere(s),
      });
    case "token": {
      const at = running();
      if (!at) return;
      setTimeout(async () => {
        if (!still()) return;
        const token = await api
          .launchToken(at.room, at.app, at.session)
          .then((r) => r.launch_token)
          .catch(() => null);
        if (still()) tellPage(...b.tokenAnswer(what.nonce, token));
      }, what.wait);
      return;
    }
    case "ask": {
      const at = running();
      if (!at) return;
      return void boxFor("permissions", {
        view: "permissions",
        channel: at.room,
        app: at.app,
        session: at.session,
        permissions: what.permissions,
      }).then((r) => {
        if (r.still) tellPage(...b.askAnswer(what.nonce, r.answer ?? null));
      });
    }
    case "sign_in":
      return void signIn(s, what, look);
    case "check": {
      const at = running();
      if (!at) return;
      return void api
        .authenticate(at.room, at.app, at.session, what.token)
        .then((k) => ({
          token: what.token,
          user: k.user ?? null,
          scopes: k.scopes,
          until: k.expires_at,
          name: at.name,
        }))
        .catch(() => null)
        .then((owner) => {
          if (still()) tellPage(b.tokenChecked(what.nonce, owner));
        });
    }
    case "app":
      return void fulfil(s, what.nonce, what.wish, look);
  }
}

async function signIn(s: Session, what: Do & { do: "sign_in" }, look: Look) {
  const at = running();
  if (!at) return;
  const b = s.bridge!;
  const turn = currentTurn();
  const code = await (async (): Promise<
    { ok: string } | { error: string } | undefined
  > => {
    try {
      const r = await activityApi(using()!.client).authorize(at.room, at.app, {
        session: at.session,
        scopes: what.scopes,
        code_challenge: what.challenge ?? undefined,
        approve: false,
      });
      if (r.result === "code") return { ok: r.code };
    } catch (e) {
      return {
        error:
          errorStatus(e) === 400
            ? "A code_challenge is required"
            : "Something went wrong",
      };
    }
    if (currentTurn() !== turn) return undefined;
    // the page may have gone out of sight while the server was asked
    seen(s, look);
    const no = b.ask("sign_in");
    if (no) return { error: no };
    const r = await boxFor("sign_in", {
      view: "sign_in",
      channel: at.room,
      app: at.app,
      session: at.session,
      scopes: what.scopes,
      challenge: what.challenge,
    });
    if (!r.still) return undefined;
    return r.answer
      ? { ok: r.answer }
      : { error: "The person did not sign in" };
  })();
  if (code && currentTurn() === turn)
    tellPage(b.signInAnswer(what.nonce, code));
}

async function askFriends(): Promise<Person[] | null> {
  const at = running();
  if (!at) return null;
  try {
    const { friends } = await activityApi(using()!.client).friends(
      at.room,
      at.app,
      at.session,
    );
    return friends.map((f) => ({ id: f.id, name: f.name }));
  } catch {
    return null;
  }
}

/** Somebody came: are they a friend? Called about once a second */
export function friendsAgain() {
  const s = session();
  if (!s?.bridge?.friendsDue()) return;
  const turn = currentTurn();
  void askFriends().then((all) => {
    if (currentTurn() === turn) tellPage(...s.bridge!.friendsNews(all));
  });
}

async function fulfil(s: Session, nonce: string, wish: Wish, look: Look) {
  const b = s.bridge!;
  const turn = currentTurn();
  const cmd = WISH_COMMAND[wish.what];
  const answer = (said: { ok: Json } | { error: string }) => {
    if (currentTurn() === turn) tellPage(b.answer(cmd, nonce, said));
  };
  switch (wish.what) {
    case "show": {
      // The page hears what was taken. Whether a profile shows it is not
      // told; from here none does (only the desktop app reports activity).
      const app = running();
      return answer({
        ok:
          wish.playing && app
            ? playingAnswer(wish.playing, app.app, app.name)
            : null,
      });
    }
    case "friends": {
      const all = await askFriends();
      if (currentTurn() === turn) tellPage(b.friendsTold(nonce, all));
      return;
    }
    case "profile": {
      const user = Object.entries(mine()?.app?.known_as ?? {}).find(
        ([, p]) => p.id === wish.person,
      )?.[0];
      // it counts like a box that was closed: a page can't open many
      b.closed("profile", true);
      if (user) using()?.profile(user);
      return answer({ ok: { opened: !!user } });
    }
    case "picture": {
      const r = await boxFor("picture", {
        view: "picture",
        name: running()?.name ?? "",
      });
      return answer(
        r.answer
          ? { ok: { image_url: r.answer } }
          : { error: "No picture was chosen" },
      );
    }
    case "moment": {
      const bytes = fromData(wish.url);
      const picture = bytes && (await madeAnew(bytes));
      if (currentTurn() !== turn) return;
      if (!picture || !look().front) {
        b.closed("share", false);
        return answer({
          error:
            "This picture can't be shared: send it as a data URL (PNG, JPEG, WebP or GIF, up to 16 MB)",
        });
      }
      const r = await boxFor("share", {
        view: "share",
        what: "picture",
        words: null,
        picture,
        by: running()?.name,
      });
      return answer(
        r.answer ? { ok: null } : { error: "The person didn't share it" },
      );
    }
    case "share": {
      const app = running();
      const here = wish.link ? undefined : linkHere(s, wish.came);
      const link =
        here ??
        (app &&
          anywhereLink(
            location.origin,
            app.app,
            wish.came,
            wish.link ?? undefined,
          ));
      const r = await boxFor("share", {
        view: "share",
        what: "invite",
        words: wish.words,
        link,
        by: app?.name,
      });
      const did = !!r.answer;
      return answer({
        ok: { success: did, didCopyLink: false, didSendMessage: did },
      });
    }
  }
}

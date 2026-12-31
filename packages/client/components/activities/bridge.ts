/**
 * What an activity's page may ask the app: our own drawing game's, or a
 * bot's. It speaks the message shape of Discord's Embedded App SDK, so a
 * page made with that library works unchanged. The page is not trusted:
 * every message is judged here. It learns the names and numbers of the
 * people in it, the language, and what the person allowed. The same rules
 * and the same answers as the desktop app (`protocol-1.json`).
 *
 * No window and no server here: {@link Bridge.hear} says what is to be done.
 */
import {
  type Came,
  type Facts,
  type Json,
  type Person,
  type Playing,
  type VoiceFacts,
  isCustom,
  isId,
  memberOf,
  noFacts,
  plain,
  playingOf,
  userOf,
  voiceStateOf,
} from "./known";
import { MAX_MESSAGE } from "./pace";
import { type ActivityPermission, PERMISSIONS } from "./types";

/** After an answer, the next question of a page waits this long */
export const ASK_AGAIN = 3_000;
/** A fresh launch token at most this often */
const TOKEN_AGAIN = 5_000;
/** What the profile shows changes at most this often */
const SHOW_AGAIN = 500;
/** Who plays it too is asked of the server at most this often */
const FRIENDS_AGAIN = 60_000;
/** Signing in, and showing a token, at most this often */
const SIGN_AGAIN = 1_000;
/** So many times "no" to one kind of box, and it does not come again */
const REFUSALS = 2;
/** A profile has no answer: so many of them in a session */
export const PROFILES = 8;
/** A box follows from a press in the page not longer ago */
export const PRESS = 5_000;

const NO_PLACE =
  "Not allowed by the person: ask for place.read with ZRZUR_ASK_PERMISSIONS";
const NO_FRIENDS =
  "Not allowed by the person: ask for friends.read with ZRZUR_ASK_PERMISSIONS";
const TOO_SOON =
  "Too soon: wait for the answer before, and a few seconds after it";

/** A box of the app that a page may ask for */
export type Box =
  | "link"
  | "permissions"
  | "invite"
  | "sign_in"
  | "picture"
  | "share"
  | "profile";

/** How often each kind of box was refused */
export type Refused = Partial<Record<Box, number>>;

/** What the app does for a page; it answers with {@link Bridge.answer} */
export type Wish =
  | { what: "picture" }
  | { what: "moment"; url: string }
  | { what: "share"; words: string | null; came: Came; link: string | null }
  | { what: "friends" }
  | { what: "profile"; person: string }
  | { what: "show"; playing: Playing | null };

/** The command a wish answers */
export const WISH_COMMAND: Record<Wish["what"], string> = {
  picture: "INITIATE_IMAGE_UPLOAD",
  moment: "OPEN_SHARE_MOMENT_DIALOG",
  share: "SHARE_LINK",
  friends: "GET_RELATIONSHIPS",
  profile: "OPEN_USER_PROFILE",
  show: "SET_ACTIVITY",
};

export type Do =
  | { do: "send"; value: Json }
  /** the person decides, in the app's own box */
  | { do: "link"; nonce: string; url: string }
  /** a fresh launch token, not before `wait` is over */
  | { do: "token"; nonce: string | null; wait: number }
  | { do: "ask"; nonce: string; permissions: ActivityPermission[] }
  /** `answer` goes back at once: who is invited is never told */
  | { do: "invite"; answer: Json }
  | {
      do: "sign_in";
      nonce: string;
      scopes: string[];
      challenge: string | null;
    }
  /** whom this access token stands for */
  | { do: "check"; nonce: string; token: string }
  | { do: "app"; nonce: string; wish: Wish }
  | { do: "close" };

/** Whom an access token stands for, as the server says it */
export type TokenOwner = {
  token: string;
  user: Record<string, unknown> | null;
  scopes: string[];
  until: number;
  name: string;
};

/** The room, told only to a page that may know it */
export type Place = {
  /** of a private chat the number its developer knows, not the chat's id */
  channel: string;
  /** empty in a private chat: there is none */
  server: string;
  name: string;
  /** Discord's number: 0 text, 1 private chat, 2 voice, 3 group */
  kind: 0 | 1 | 2 | 3;
};

/** What a bot's page is given at the start, besides the person */
export type Seat = {
  launchToken: string;
  allowed: ActivityPermission[];
  place: Place;
  /** for the links they share */
  referrer?: string;
  /** by whose link and with which word the person came */
  launch?: Record<string, Json>;
};

type Args = Record<string, unknown>;

const isObject = (v: unknown): v is Args =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** An address a page may ask to open: http(s), a plain host, nothing hidden */
export function pageLink(url: unknown): string | undefined {
  if (typeof url !== "string" || url.length > 2048) return undefined;
  const rest = /^https?:\/\/([^/?#]*)/.exec(url);
  if (!rest?.[1] || /[@\\ %]/.test(rest[1])) return undefined;
  return /^[\x21-\x7e]+$/.test(url) ? url : undefined;
}

/**
 * What an activity may learn by signing in, from the names of Discord's
 * library: a list, or words in one text
 */
export function scopesOf(asked: unknown): string[] | undefined {
  const list =
    typeof asked === "string" && asked.length <= 1024
      ? asked.split(/\s+/).filter(Boolean)
      : Array.isArray(asked) && asked.every((s) => typeof s === "string")
        ? (asked as string[])
        : undefined;
  if (!list || list.length > 32) return undefined;
  const out = new Set<string>();
  for (const scope of list) {
    switch (scope) {
      case "identify":
        out.add("identify");
        break;
      case "guilds":
      case "servers.read":
        out.add("servers.read");
        break;
      // allowed on the start card and by `ZRZUR_ASK_PERMISSIONS`, or
      // without a meaning for somebody who is in the activity already
      case "rpc.voice.read":
      case "rpc.activities.write":
      case "activities.write":
      case "guilds.members.read":
      case "relationships.read":
      case "applications.commands":
      case "applications.entitlements":
        break;
      default:
        return undefined;
    }
  }
  if (!out.size) out.add("identify");
  return [...out].sort();
}

/** 32 bytes as base64url */
const isChallenge = (c: string) => /^[A-Za-z0-9_-]{43}$/.test(c);

const frame = (
  cmd: string,
  evt: string | null,
  data: Json,
  nonce: string | null,
): Json => [1, { cmd, evt, data, nonce }];

const news = (evt: string, data: Json) => frame("DISPATCH", evt, data, null);

const samePeople = (a: Person[], b: Person[]) =>
  a.length === b.length &&
  a.every((p, i) => p.id === b[i].id && p.name === b[i].name);

const sameVoice = (a: VoiceFacts | undefined, b: VoiceFacts) =>
  a?.muted === b.muted && a.deaf === b.deaf;

type Way = { busy: boolean; last: number | undefined };

export class Bridge {
  #people: Person[] = [];
  #asking = false;
  #asked: number | undefined;
  /**
   * The page is shown large and the person is in it; the app looks before
   * each message, the page has no say in it
   */
  front = false;
  /** when the person pressed in the page last */
  pressed: number | undefined;
  /** how often each kind of box was refused in this session */
  refused: Refused = {};
  #token = {
    used: false,
    last: undefined as number | undefined,
    fetching: false,
    hello: false,
  };
  #signing: Way = { busy: false, last: undefined };
  #checking: Way = { busy: false, last: undefined };
  #speaking = new Set<string>();
  #small = false;
  #smallTold = false;
  #hello = false;
  #events = new Set<string>();
  #facts: Facts = noFacts();
  /** who the person is on Zrzur, once they signed in to this page */
  #who: Record<string, Json> | undefined;
  /** a page that just subscribed hears how things are */
  #first: Json[] = [];
  #shown: number | undefined;
  /** friends who play it too and let that be known */
  #friends: { at: number; list: Person[] } | undefined;
  #friendsOld = false;

  constructor(
    private readonly app: string,
    private readonly me: Person,
    /** a bot's page; none: our own game */
    private readonly seat: Seat | undefined,
    private language: string,
    private readonly now: () => number = () => performance.now(),
    private readonly clock: () => number = () => Date.now(),
  ) {}

  #since(at: number | undefined) {
    return at === undefined ? Infinity : this.now() - at;
  }

  /** One at a time, and not faster than {@link SIGN_AGAIN} */
  #begin(way: Way) {
    if (way.busy || this.#since(way.last) < SIGN_AGAIN) return false;
    way.busy = true;
    way.last = this.now();
    return true;
  }

  may(permission: ActivityPermission) {
    return !!this.seat?.allowed.includes(permission);
  }

  // ------------------------------------------------------- the people

  #user(p: Person) {
    return userOf(p, this.#facts.faces);
  }

  #participants(): Json[] {
    return this.#people.map((p) => this.#user(p));
  }

  /** The person as the page knows them: signed in, or by their number */
  #myself() {
    return this.#who ?? this.#user(this.me);
  }

  #isMe(id: string) {
    return id === this.me.id || (!!this.#who && this.#who.id === id);
  }

  #voiceOf(id: string): Json | undefined {
    const voice = this.#facts.voice.get(id);
    const p = this.#people.find((p) => p.id === id);
    return voice && p && voiceStateOf(this.#user(p), p.name, voice);
  }

  #allVoice() {
    return [...this.#facts.voice.keys()]
      .map((id) => this.#voiceOf(id))
      .filter((v): v is Json => v !== undefined);
  }

  #myMember() {
    return memberOf(
      String(this.#myself().id ?? ""),
      this.seat?.place.server ?? "",
      this.#facts.nick,
    );
  }

  #myMemberNews(): Json {
    return { ...this.#myMember(), color_string: this.#facts.colour };
  }

  #isHere(f: Person) {
    return this.#people.some((p) => p.id === f.id);
  }

  /** `type` 1: a friend; 0: not told any more */
  #relationship(f: Person, here: boolean, type = 1): Json {
    return { type, user: this.#user(f), here };
  }

  /** Only whom the server named: it knows whether that friend allowed it */
  #relationships(): Json {
    return {
      relationships: (this.#friends?.list ?? []).map((f) =>
        this.#relationship(f, this.#isHere(f)),
      ),
    };
  }

  /** Who is in it now, when that is new to a page that listens */
  setPeople(people: Person[]): Json[] {
    if (samePeople(people, this.#people)) return [];
    const was = this.#people;
    this.#people = people;
    const wasHere = (f: Person) => was.some((p) => p.id === f.id);
    this.#friendsOld ||= people.some((p) => !wasHere(p));
    const out: Json[] = [];
    if (!this.#hello) return out;
    if (this.#events.has("ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE"))
      out.push(
        news("ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE", {
          participants: this.#participants(),
        }),
      );
    if (this.#events.has("RELATIONSHIP_UPDATE") && this.may("friends.read"))
      for (const f of this.#friends?.list ?? [])
        if (wasHere(f) !== this.#isHere(f))
          out.push(
            news("RELATIONSHIP_UPDATE", this.#relationship(f, this.#isHere(f))),
          );
    return out;
  }

  /** What the app knows now: what is new in it for a page that may know it */
  setFacts(now: Facts): Json[] {
    const was = this.#facts;
    this.#facts = now;
    const account = now.account;
    if (this.#who && account) {
      this.#who.username = account.username;
      this.#who.global_name = account.name;
      this.#who.avatar = account.avatar;
    }
    const out: Json[] = [];
    if (!this.#hello) return out;
    const tell = (evt: string, data: () => Json) => {
      if (this.#events.has(evt)) out.push(news(evt, data()));
    };
    if (
      was.faces.size !== now.faces.size ||
      [...now.faces].some((id) => !was.faces.has(id))
    )
      tell("ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE", () => ({
        participants: this.#participants(),
      }));
    if (
      this.#who &&
      (was.account?.username !== account?.username ||
        was.account?.name !== account?.name ||
        was.account?.avatar !== account?.avatar)
    )
      tell("CURRENT_USER_UPDATE", () => this.#myself());
    if (
      (was.nick !== now.nick || was.colour !== now.colour) &&
      this.may("place.read")
    )
      tell("CURRENT_GUILD_MEMBER_UPDATE", () => this.#myMemberNews());
    if (this.may("voice.read"))
      for (const [id, v] of now.voice) {
        if (sameVoice(was.voice.get(id), v)) continue;
        const state = this.#voiceOf(id);
        if (state !== undefined) tell("VOICE_STATE_UPDATE", () => state);
      }
    return out;
  }

  /** Who speaks now, by number, only those who may be told of */
  setSpeaking(now: ReadonlySet<string>): Json[] {
    const who = this.#hello && this.may("voice.read") ? now : new Set<string>();
    const channel_id = this.seat?.place.channel ?? "";
    const out: Json[] = [];
    const tell = (evt: string, ids: string[]) => {
      if (!this.#events.has(evt)) return;
      for (const user_id of ids.sort())
        out.push(news(evt, { channel_id, user_id }));
    };
    tell(
      "SPEAKING_START",
      [...who].filter((id) => !this.#speaking.has(id)),
    );
    tell(
      "SPEAKING_STOP",
      [...this.#speaking].filter((id) => !who.has(id)),
    );
    this.#speaking = new Set(who);
    return out;
  }

  // --------------------------------------------------------- the friends

  /** Ask the server again who of them is a friend, after somebody came? */
  friendsDue() {
    const due =
      this.#friendsOld &&
      this.#hello &&
      this.#events.has("RELATIONSHIP_UPDATE") &&
      this.may("friends.read") &&
      !!this.#friends &&
      this.#since(this.#friends.at) >= FRIENDS_AGAIN;
    if (due) this.#friendsOld = false;
    return due;
  }

  /** The answer to {@link friendsDue}; no answer changes nothing */
  friendsNews(all: Person[] | null): Json[] {
    if (!all || !this.may("friends.read")) return [];
    const was = this.#friends?.list ?? [];
    this.#friends = { at: this.now(), list: all };
    if (!this.#hello || !this.#events.has("RELATIONSHIP_UPDATE")) return [];
    const gone = was.filter((w) => !all.some((n) => n.id === w.id));
    const come = all.filter((n) => !was.some((w) => w.id === n.id));
    return [
      ...gone.map((f) => this.#relationship(f, this.#isHere(f), 0)),
      ...come.map((f) => this.#relationship(f, this.#isHere(f))),
    ].map((v) => news("RELATIONSHIP_UPDATE", v));
  }

  /** What the server said; null: no answer, or a no */
  friendsTold(nonce: string, all: Person[] | null): Json | undefined {
    this.#friends = all ? { at: this.now(), list: all } : undefined;
    // taken back while it was asked
    if (!this.may("friends.read")) {
      this.#friends = undefined;
      return this.#error("GET_RELATIONSHIPS", nonce, 4006, NO_FRIENDS);
    }
    return this.#friends
      ? this.answer("GET_RELATIONSHIPS", nonce, { ok: this.#relationships() })
      : this.answer("GET_RELATIONSHIPS", nonce, {
          error:
            "Friends can't be told now: go on without, and try again in a minute",
        });
  }

  // ------------------------------------------------------------ answers

  #error(cmd: string, nonce: string, code: number, message: string) {
    return this.#hello
      ? frame(cmd, "ERROR", { code, message }, nonce)
      : undefined;
  }

  /** What the app found; nothing for a page that has gone */
  answer(
    cmd: string,
    nonce: string,
    said: { ok: Json } | { error: string },
  ): Json | undefined {
    if ("error" in said) return this.#error(cmd, nonce, 4000, said.error);
    return this.#hello ? frame(cmd, null, said.ok, nonce) : undefined;
  }

  /** Right after an answer: how things are, for a page that subscribed */
  firstNews(): Json[] {
    const out = this.#first;
    this.#first = [];
    const layout = this.#layoutNews();
    return layout === undefined ? out : [...out, layout];
  }

  /** The person opened the link, or not */
  linkAnswer(nonce: string, opened: boolean) {
    return this.answer("OPEN_EXTERNAL_LINK", nonce, { ok: { opened } });
  }

  /** `token`: null when the session is over */
  tokenAnswer(nonce: string | null, token: string | null): Json[] {
    this.#token.fetching = false;
    this.#token.last = this.now();
    if (this.#token.hello) {
      this.#token.hello = false;
      if (token === null)
        return [[2, { code: 1000, message: "The session is over" }]];
      this.seat!.launchToken = token;
      return [this.#ready()];
    }
    // the page that asked has gone
    if (nonce === null || !this.#hello) return [];
    return [
      token === null
        ? frame(
            "ZRZUR_LAUNCH_TOKEN",
            "ERROR",
            { code: 4000, message: "The session is over" },
            nonce,
          )
        : frame("ZRZUR_LAUNCH_TOKEN", null, { launch_token: token }, nonce),
    ];
  }

  /** `allowed` is all they allow now; null: no change */
  askAnswer(nonce: string, allowed: ActivityPermission[] | null): Json[] {
    if (!this.seat) return [];
    const was = this.seat.allowed;
    const changed =
      !!allowed &&
      (allowed.length !== was.length || allowed.some((p) => !was.includes(p)));
    if (changed) this.seat.allowed = [...allowed];
    if (!this.#hello) return [];
    const data: Json = { permissions: [...this.seat.allowed] };
    const out = [frame("ZRZUR_ASK_PERMISSIONS", null, data, nonce)];
    if (changed && this.#events.has("ZRZUR_PERMISSIONS_UPDATE"))
      out.push(news("ZRZUR_PERMISSIONS_UPDATE", data));
    return out;
  }

  /** The code for the page's server, or why there is none */
  signInAnswer(nonce: string, code: { ok: string } | { error: string }) {
    this.#signing.busy = false;
    return this.answer(
      "AUTHORIZE",
      nonce,
      "ok" in code ? { ok: { code: code.ok } } : code,
    );
  }

  /** Whom the page's access token stands for; null: for nobody here */
  tokenChecked(nonce: string, owner: TokenOwner | null): Json | undefined {
    this.#checking.busy = false;
    if (!this.#hello) return undefined;
    if (!owner)
      return this.#error("AUTHENTICATE", nonce, 4009, "Invalid token");
    const u = owner.user;
    const text = (v: unknown) => (typeof v === "string" ? v : null);
    this.#who = u
      ? {
          id: text(u._id),
          username: text(u.username),
          global_name: text(u.display_name),
          discriminator: text(u.discriminator),
          avatar: isObject(u.avatar) ? text(u.avatar._id) : null,
          avatar_decoration_data: null,
          flags: 0,
          public_flags: 0,
          bot: false,
          // ours: which of the people in it this account is
          activity_user_id: this.me.id,
        }
      : undefined;
    const until = new Date(owner.until);
    return frame(
      "AUTHENTICATE",
      null,
      {
        access_token: owner.token,
        // it did not ask who it is: as in the list of people
        user: this.#myself(),
        // the name the page's library knows as well
        scopes: owner.scopes.flatMap((s) =>
          s === "servers.read" ? ["servers.read", "guilds"] : [s],
        ),
        expires: (Number.isNaN(until.getTime())
          ? new Date(0)
          : until
        ).toISOString(),
        application: {
          id: this.app,
          name: owner.name,
          description: "",
          icon: null,
          rpc_origins: [],
        },
      },
      nonce,
    );
  }

  setLanguage(language: string): Json[] {
    if (this.language === language) return [];
    this.language = language;
    return this.#hello && this.#events.has("ZRZUR_LANGUAGE_UPDATE")
      ? [news("ZRZUR_LANGUAGE_UPDATE", { language })]
      : [];
  }

  /** The page is shown large, or small beside something else */
  setSmall(small: boolean): Json[] {
    this.#small = small;
    const layout = this.#layoutNews();
    return layout === undefined ? [] : [layout];
  }

  /** Discord's `layout_mode`: 0 large, 1 small. A page starts from large */
  #layoutNews(): Json | undefined {
    if (
      this.#small === this.#smallTold ||
      !this.#hello ||
      !this.#events.has("ACTIVITY_LAYOUT_MODE_UPDATE")
    )
      return undefined;
    this.#smallTold = this.#small;
    return news("ACTIVITY_LAYOUT_MODE_UPDATE", {
      layout_mode: this.#small ? 1 : 0,
    });
  }

  // -------------------------------------------------------------- boxes

  /**
   * May this box come up now? From here on it counts as open.
   * @returns why not
   */
  ask(what: Box): string | undefined {
    if (this.#asking || this.#since(this.#asked) < ASK_AGAIN)
      return "Another question is open, or was a moment ago: ask again in a few seconds, from a press";
    if ((this.refused[what] ?? 0) >= (what === "profile" ? PROFILES : REFUSALS))
      return what === "profile"
        ? "Enough profiles for this session"
        : "The person said no: don't ask again in this session";
    if (!this.front)
      return "The activity is not in front: ask from a press in your page";
    // each box has its own press; only the first sign-in needs none
    const pressed =
      this.#since(this.pressed) < PRESS &&
      (this.#asked === undefined || this.pressed! > this.#asked);
    if (!pressed && !(what === "sign_in" && this.firstSignIn()))
      return "Ask from a press in your page, at most 5 seconds after it";
    this.#asking = true;
    return undefined;
  }

  /** No sign-in box came up yet: the first one may come by itself */
  firstSignIn() {
    return !this.#asking && this.#asked === undefined && !this.refused.sign_in;
  }

  /** The box is gone. `refused`: the person saw it and said no */
  closed(what: Box, refused: boolean) {
    this.#asking = false;
    this.#asked = this.now();
    if (refused) this.refused[what] = (this.refused[what] ?? 0) + 1;
  }

  // ----------------------------------------------------- what it is told

  /** One message, exactly as the page sent it */
  hear(raw: string): Do | undefined {
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      return undefined;
    }
    if (!Array.isArray(message) || !isObject(message[1])) return undefined;
    const d = message[1];
    switch (message[0]) {
      case 0:
        return this.#handshake(d);
      case 1:
        return this.#hello ? this.#command(d) : undefined;
      case 2:
        return { do: "close" };
      default:
        return undefined;
    }
  }

  #handshake(d: Args): Do | undefined {
    // a page that loaded itself anew starts from nothing
    this.#hello = false;
    this.#events.clear();
    this.#speaking.clear();
    this.#smallTold = false;
    this.#who = undefined;
    this.#first = [];
    const refused = (code: number, message: string): Do => ({
      do: "send",
      value: [2, { code, message }],
    });
    if (d.v !== 1)
      return refused(4004, "Invalid version: Zrzur speaks version 1");
    if (d.encoding !== "json")
      return refused(4005, "Invalid encoding: only json");
    if (d.client_id !== this.app)
      return refused(4000, "Invalid client id: use the id of your Zrzur bot");
    if (this.seat && this.#token.used) {
      this.#token.hello = true;
      return this.#fetch(null);
    }
    return { do: "send", value: this.#ready() };
  }

  /** Asks the app for a fresh token, one at a time */
  #fetch(nonce: string | null): Do | undefined {
    if (this.#token.fetching) return undefined;
    this.#token.fetching = true;
    const wait = Math.max(0, TOKEN_AGAIN - this.#since(this.#token.last));
    return { do: "token", nonce, wait };
  }

  #ready(): Json {
    this.#hello = true;
    this.#token.used = true;
    const zrzur: Record<string, Json> = {
      language: this.language,
      participants: this.#participants(),
    };
    if (this.seat) {
      zrzur.launch_token = this.seat.launchToken;
      zrzur.permissions = [...this.seat.allowed];
    }
    // its library takes neither a missing `config` nor an empty picture
    const { avatar: _none, ...user } = this.#user(this.me);
    return news("READY", {
      v: 1,
      config: {
        cdn_host: "",
        api_endpoint: "",
        environment: "production",
      },
      user,
      zrzur,
    });
  }

  #command(d: Args): Do | undefined {
    const bytes = (s: string) => new TextEncoder().encode(s).length;
    const text = (v: unknown) =>
      typeof v === "string" && v !== "" && v.length <= 64 && bytes(v) <= 64
        ? v
        : undefined;
    const cmd = text(d.cmd);
    const nonce = text(d.nonce);
    if (!cmd || !nonce) return undefined;
    const args: Args = isObject(d.args) ? d.args : {};
    const word = (key: string) =>
      typeof args[key] === "string" ? (args[key] as string) : undefined;
    const error = (code: number, message: string): Do => ({
      do: "send",
      value: frame(cmd, "ERROR", { code, message }, nonce),
    });
    const ok = (data: Json): Do => ({
      do: "send",
      value: frame(cmd, null, data, nonce),
    });
    const box = (what: Box, then: () => Do): Do => {
      const why = this.ask(what);
      return why === undefined ? then() : error(4000, why);
    };
    const app = (wish: Wish): Do => ({ do: "app", nonce, wish });

    // what our own game may ask too
    switch (cmd) {
      // the old name is what the library sent before 2.5
      case "GET_ACTIVITY_INSTANCE_CONNECTED_PARTICIPANTS":
      case "GET_INSTANCE_CONNECTED_PARTICIPANTS":
        return ok({ participants: this.#participants() });
      case "GET_PLATFORM_BEHAVIORS":
        return ok({ iosKeyboardResizesView: false });
      case "USER_SETTINGS_GET_LOCALE":
        return ok({ locale: this.language });
      case "ENCOURAGE_HW_ACCELERATION":
        return ok({ enabled: true });
      case "SET_ORIENTATION_LOCK_STATE":
      case "CAPTURE_LOG":
        return ok(null);
      case "SET_CONFIG":
        return ok({ use_interactive_pip: false });
      case "GET_CURRENT_USER":
        return ok(this.#myself());
      case "GET_USER": {
        // only somebody who is in it
        const id = word("id");
        if (id !== undefined && this.#who?.id === id) return ok(this.#myself());
        const p = this.#people.find((p) => p.id === id);
        return ok(p ? this.#user(p) : null);
      }
      case "SUBSCRIBE":
      case "UNSUBSCRIBE":
        return this.#subscribe(cmd, text(d.evt), args, ok, error);
    }

    const seat = this.seat;
    if (!seat) return this.#unknown(error);
    const place = seat.place;
    switch (cmd) {
      case "OPEN_EXTERNAL_LINK": {
        const url = pageLink(args.url);
        return url === undefined
          ? error(
              4000,
              "Invalid address: a whole one is needed, such as https://example.com/page",
            )
          : box("link", () => ({ do: "link", nonce, url }));
      }
      // who gets it is the person's choice and never told
      case "OPEN_INVITE_DIALOG":
      case "INVITE_USER_EMBEDDED":
        return box("invite", () => ({
          do: "invite",
          answer: frame(cmd, null, null, nonce),
        }));
      case "ZRZUR_LAUNCH_TOKEN":
        return this.#token.fetching ||
          this.#since(this.#token.last) < TOKEN_AGAIN
          ? error(4000, TOO_SOON)
          : this.#fetch(nonce);
      case "ZRZUR_ASK_PERMISSIONS": {
        const asked = args.permissions;
        if (
          !Array.isArray(asked) ||
          asked.length > PERMISSIONS.length ||
          !asked.every((p) => PERMISSIONS.includes(p as ActivityPermission))
        )
          return error(
            4000,
            "Invalid permissions: a list of voice.read, place.read, presence.write",
          );
        const permissions = PERMISSIONS.filter(
          (p) => asked.includes(p) && !this.may(p),
        );
        return permissions.length
          ? box("permissions", () => ({ do: "ask", nonce, permissions }))
          : ok({ permissions: [...seat.allowed] });
      }
      case "AUTHORIZE": {
        if (word("client_id") !== undefined && args.client_id !== this.app)
          return error(4007, "Invalid client id");
        const scopes = scopesOf(args.scope ?? args.scopes ?? []);
        if (!scopes)
          return error(
            4002,
            "Invalid scope: identify and guilds can be asked for here",
          );
        const challenge = args.code_challenge ?? null;
        const method = args.code_challenge_method ?? null;
        if (
          challenge !== null &&
          (typeof challenge !== "string" ||
            !isChallenge(challenge) ||
            (method !== null && method !== "S256"))
        )
          return error(4000, "code_challenge must be one of S256");
        return this.#begin(this.#signing)
          ? { do: "sign_in", nonce, scopes, challenge: challenge as string }
          : error(4000, TOO_SOON);
      }
      case "AUTHENTICATE": {
        const token = word("access_token");
        if (!token || !/^[\x21-\x7e]{1,512}$/.test(token))
          return error(4009, "Invalid token");
        return this.#begin(this.#checking)
          ? { do: "check", nonce, token }
          : error(4000, TOO_SOON);
      }
      case "GET_CHANNEL":
        if (!this.may("place.read")) return error(4006, NO_PLACE);
        // no other room is told of, not even that it exists
        if (word("channel_id") !== place.channel)
          return error(4005, "Invalid channel");
        return ok({
          id: place.channel,
          guild_id: place.server || null,
          name: place.name,
          type: place.kind,
          topic: this.#facts.topic,
          voice_states: this.may("voice.read") ? this.#allVoice() : [],
          messages: [],
        });
      case "GET_CHANNEL_PERMISSIONS":
        if (!this.may("place.read")) return error(4006, NO_PLACE);
        // text: more than a number of the page's language holds
        return ok({ permissions: this.#facts.rights.toString() });
      case "GET_CHANNELS":
      case "GET_GUILD":
      case "GET_CURRENT_USER_GUILD_MEMBER":
      case "GET_GUILD_MEMBER":
        if (!this.may("place.read")) return error(4006, NO_PLACE);
        // no other server is told of, not even that it exists
        if (
          (word("guild_id") ?? place.server) !== place.server ||
          (cmd === "GET_GUILD" && !place.server)
        )
          return error(4003, "Invalid guild");
        return ok(this.#ofPlace(cmd, word("user_id")));
      case "GET_CONTEXT":
        return ok({
          surface: {
            type: place.kind,
            channel_id: place.channel,
            guild_id: place.server || null,
          },
          launch: seat.launch ?? {},
          platform: "web",
        });
      case "GET_RELATIONSHIPS":
        if (!this.may("friends.read")) return error(4006, NO_FRIENDS);
        return this.#friends && this.#since(this.#friends.at) < FRIENDS_AGAIN
          ? ok(this.#relationships())
          : app({ what: "friends" });
      // nothing is for sale: a shop of the page is empty, the game goes on
      case "GET_SKUS_EMBEDDED":
      case "GET_SKUS":
        return ok({ skus: [] });
      case "GET_ENTITLEMENTS_EMBEDDED":
      case "GET_ENTITLEMENTS":
        return ok({ entitlements: [] });
      // a clear no: an empty answer could pass for a purchase
      case "START_PURCHASE":
        return error(
          4000,
          "Nothing is for sale on Zrzur: getSkus() is empty, hide the shop then",
        );
      case "GET_QUEST_ENROLLMENT_STATUS": {
        const quest = word("quest_id");
        return quest === undefined || quest.length > 64
          ? error(4000, "quest_id is missing")
          : ok({ quest_id: quest, is_enrolled: false, enrolled_at: null });
      }
      case "QUEST_START_TIMER":
        return ok({ success: false });
      // the seat at the service lasts as long as the session
      case "REQUEST_PROXY_TICKET_REFRESH":
        return ok({ ticket: "not-needed" });
      case "SET_ACTIVITY": {
        if (!this.may("presence.write"))
          return error(
            4006,
            "Not allowed by the person: ask for presence.write with ZRZUR_ASK_PERMISSIONS",
          );
        const playing = playingOf(args.activity, this.clock());
        if (playing === undefined)
          return error(4000, "Invalid activity: details and state are texts");
        if (this.#since(this.#shown) < SHOW_AGAIN)
          return error(
            4000,
            "Too soon: change the activity at most twice a second",
          );
        this.#shown = this.now();
        return app({ what: "show", playing });
      }
      case "INITIATE_IMAGE_UPLOAD":
        return box("picture", () => app({ what: "picture" }));
      case "OPEN_SHARE_MOMENT_DIALOG": {
        const url = word("mediaUrl");
        return !url || url.length > MAX_MESSAGE
          ? error(4000, "mediaUrl is missing")
          : box("share", () => app({ what: "moment", url }));
      }
      case "SHARE_LINK": {
        const words = word("message") ?? "";
        const custom = word("custom_id") || undefined;
        // one its server made, with a title and a picture
        const link = word("link_id") || null;
        if (link !== null && !isId(link))
          return error(
            4000,
            "link_id is the id of a link made with POST /bots/<bot>/room_app_links",
          );
        if (
          [...words].length > 1000 ||
          (custom !== undefined && !isCustom(custom))
        )
          return error(
            4000,
            "message has at most 1000 letters; custom_id 1 to 64 of A-Z a-z 0-9 . _ ~ -",
          );
        const came: Came = { custom, referrer: seat.referrer };
        return box("share", () =>
          app({ what: "share", words: plain(words, 1000), came, link }),
        );
      }
      case "OPEN_USER_PROFILE": {
        const id = word("user_id");
        const person =
          id === undefined
            ? undefined
            : this.#isMe(id)
              ? this.me.id
              : this.#people.find((p) => p.id === id)?.id;
        return person === undefined
          ? error(4010, "Invalid user: only people in the activity")
          : box("profile", () => app({ what: "profile", person }));
      }
      default:
        return this.#unknown(error);
    }
  }

  #unknown(error: (code: number, message: string) => Do) {
    return error(
      4002,
      "Invalid command: Zrzur doesn't have it. Go on without; the guide Coming from Discord lists all",
    );
  }

  /** The room they are in and its server, and no word of the others */
  #ofPlace(cmd: string, user: string | undefined): Json {
    const place = this.seat!.place;
    switch (cmd) {
      case "GET_CHANNELS":
        return {
          channels: [{ id: place.channel, name: place.name, type: place.kind }],
        };
      case "GET_GUILD":
        return {
          id: place.server,
          name: this.#facts.serverName,
          icon_url: null,
          vanity_url_code: null,
        };
      case "GET_CURRENT_USER_GUILD_MEMBER":
        return this.#myMember();
      default: {
        if (user !== undefined && this.#isMe(user)) return this.#myMember();
        const p = this.#people.find((p) => p.id === user);
        return p ? memberOf(p.id, place.server, p.name) : null;
      }
    }
  }

  // ------------------------------------------------------------- events

  #subscribe(
    cmd: string,
    evt: string | undefined,
    args: Args,
    ok: (data: Json) => Do,
    error: (code: number, message: string) => Do,
  ): Do {
    if (evt === undefined || !this.#offers(evt))
      return error(
        4004,
        "Invalid event: Zrzur doesn't have it. Go on without; the guide Coming from Discord lists all",
      );
    if (cmd === "UNSUBSCRIBE") {
      this.#events.delete(evt);
      return ok({ evt });
    }
    const why = this.#mayHear(evt, args);
    if (why) return error(...why);
    this.#events.add(evt);
    const tell = (data: Json) => this.#first.push(news(evt, data));
    switch (evt) {
      case "VOICE_STATE_UPDATE":
        this.#allVoice().forEach(tell);
        break;
      case "ORIENTATION_UPDATE":
        tell({ screen_orientation: 1 });
        break;
      case "THERMAL_STATE_UPDATE":
        tell({ thermal_state: 0 });
        break;
      case "ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE":
        tell({ participants: this.#participants() });
        break;
      case "CURRENT_USER_UPDATE":
        tell(this.#myself());
        break;
      case "CURRENT_GUILD_MEMBER_UPDATE":
        tell(this.#myMemberNews());
        break;
    }
    return ok({ evt });
  }

  /** The events there are; our own games hear fewer */
  #offers(evt: string) {
    switch (evt) {
      case "ZRZUR_PERMISSIONS_UPDATE":
      case "ZRZUR_LANGUAGE_UPDATE":
      case "ACTIVITY_LAYOUT_MODE_UPDATE":
      case "ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE":
        return true;
      // the last three never come here; a page may wait for them all the same
      case "SPEAKING_START":
      case "SPEAKING_STOP":
      case "VOICE_STATE_UPDATE":
      case "CURRENT_USER_UPDATE":
      case "CURRENT_GUILD_MEMBER_UPDATE":
      case "RELATIONSHIP_UPDATE":
      case "ORIENTATION_UPDATE":
      case "THERMAL_STATE_UPDATE":
      case "ENTITLEMENT_CREATE":
      case "ACTIVITY_JOIN":
      case "QUEST_ENROLLMENT_STATUS_UPDATE":
        return !!this.seat;
      default:
        return false;
    }
  }

  #mayHear(evt: string, args: Args): [number, string] | undefined {
    const place = this.seat?.place;
    switch (evt) {
      case "SPEAKING_START":
      case "SPEAKING_STOP":
      case "VOICE_STATE_UPDATE":
        if (!this.may("voice.read"))
          return [
            4006,
            "Not allowed by the person: ask for voice.read with ZRZUR_ASK_PERMISSIONS",
          ];
        // this room, or none said: the same
        return (args.channel_id ?? place?.channel) === place?.channel
          ? undefined
          : [4005, "Invalid channel: only the room of the activity"];
      case "CURRENT_USER_UPDATE":
        return this.#who
          ? undefined
          : [4006, "Sign the person in first, with identify"];
      case "CURRENT_GUILD_MEMBER_UPDATE":
        if (!this.may("place.read")) return [4006, NO_PLACE];
        return (args.guild_id ?? place?.server) === place?.server
          ? undefined
          : [4003, "Invalid guild"];
      case "RELATIONSHIP_UPDATE":
        return this.may("friends.read") ? undefined : [4006, NO_FRIENDS];
      default:
        return undefined;
    }
  }
}

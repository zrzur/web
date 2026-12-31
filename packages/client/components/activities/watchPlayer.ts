/**
 * The player of "watch together": one video, kept at the moment the server
 * names, the way the desktop app does it. It decides nothing: play, pause
 * and the end are told to the app, which asks the server.
 *
 * YouTube's player stays on YouTube's own origin and is believed only when
 * a message comes from that frame and that origin; a file plays from the
 * file server in a plain `<video>`.
 */
import type { WatchState } from "./types";

const YT = "https://www.youtube-nocookie.com";
const DAY = 86_400;

export type On = {
  id: string;
  youtube: boolean;
  /** a video id, or the file's address */
  address: string;
  playing: boolean;
  /** seconds */
  pos: number;
};

export type Said =
  | { t: "length"; id: string; ms: number }
  | { t: "play" | "pause"; ms: number }
  | { t: "ended" | "failed"; id: string };

const plainId = (id: string) => /^[A-Za-z0-9_-]{11}$/.test(id);

/** `<id>/<name>` on the file server and nothing else */
export function plainPath(media: string) {
  const [id, name, ...rest] = media.split("/");
  return (
    !rest.length &&
    /^[A-Za-z0-9_-]+$/.test(id) &&
    !!name &&
    name !== "." &&
    name !== ".." &&
    /^[A-Za-z0-9\-_.~%!*'()+,;=:@&$]+$/.test(name)
  );
}

/** The moment everybody is at, by the server's clock */
export const momentOf = (w: WatchState, serverNow: number) =>
  w.position_ms + (w.playing ? Math.max(0, serverNow - w.at) : 0);

/** What the player is given; undefined: nothing is on, or nothing we play */
export function onOf(
  w: WatchState,
  serverNow: number,
  files: string | undefined,
): On | undefined {
  const c = w.current;
  if (!c) return undefined;
  let address: string;
  if (c.source === "youtube") {
    if (!plainId(c.media)) return undefined;
    address = c.media;
  } else {
    if (!files || !plainPath(c.media)) return undefined;
    address = `${files.replace(/\/+$/, "")}/attachments/${c.media}`;
  }
  return {
    id: c._id,
    youtube: c.source === "youtube",
    address,
    playing: w.playing,
    pos: momentOf(w, serverNow) / 1000,
  };
}

type State = "play" | "pause" | "wait" | "end" | "none";
type Player = {
  time(): number;
  state(): State;
  length(): number;
  /** seconds that count as the same moment */
  near: number;
  play(): void;
  pause(): void;
  seek(s: number): void;
  volume(v: number): void;
  rate?(r: number): void;
  gone(): void;
};

export class WatchPlayer {
  #on: (On & { since: number }) | undefined;
  #player: Player | undefined;
  #may = false;
  #volume = 1;
  readonly #timer: ReturnType<typeof setInterval>;

  // per video: what was told, what the player was last asked, how long it
  // needs to jump
  #told: { length?: number; end?: boolean } = {};
  #asked = "";
  #askedAt = -9;
  #settled = false;
  #lead = 0;
  #jumpAt = -9;
  #jumps = 0;
  #wrong = 0;
  #seen = -9;

  constructor(
    private readonly place: HTMLElement,
    private readonly say: (said: Said) => void,
    private readonly now: () => number = () => performance.now() / 1000,
  ) {
    this.#timer = setInterval(() => this.tick(), 250);
    document.addEventListener("visibilitychange", this.#sight);
  }

  gone() {
    clearInterval(this.#timer);
    document.removeEventListener("visibilitychange", this.#sight);
    this.#player?.gone();
    this.#player = undefined;
    this.#on = undefined;
  }

  // the browser stops a video of a covered page, and goes on with it
  // afterwards: neither is the person's doing
  #sight = () => {
    this.#seen = this.now();
    this.#settled = false;
    this.#asked = "";
    this.#wrong = 1;
    this.#jumps = 0;
    this.#jumpAt = -9;
    if (!document.hidden) this.tick();
  };
  #engines() {
    return document.hidden || this.now() - this.#seen < 2;
  }

  #target() {
    const on = this.#on!;
    return on.pos + (on.playing ? this.now() - on.since : 0);
  }

  set(on: On | undefined, more: { may: boolean; lang: string }) {
    this.#may = more.may;
    const before = this.#on;
    this.#on = on && { ...on, since: this.now() };
    if (!this.#on || before?.id !== this.#on.id) {
      this.#player?.gone();
      this.#player = undefined;
      this.#told = {};
      this.#asked = "";
      this.#askedAt = -9;
      this.#settled = false;
      this.#lead = 0;
      this.#jumpAt = -9;
      this.#jumps = 0;
      this.#wrong = 0;
      if (this.#on)
        this.#player = this.#on.youtube
          ? this.#youtube(this.#on.id, this.#on.address, more.lang)
          : this.#file(this.#on.id, this.#on.address);
    } else if (
      before.playing !== this.#on.playing ||
      Math.abs(
        before.pos +
          (before.playing ? this.#on.since - before.since : 0) -
          this.#on.pos,
      ) > 0.3
    ) {
      this.#settled = false;
      this.#wrong = 1;
      this.#jumps = 0;
      this.#jumpAt = -9;
      this.#told.end = false;
      this.#asked = "";
    }
    this.tick();
  }

  volume(v: number) {
    this.#volume = Math.min(1, Math.max(0, v));
    this.#player?.volume(this.#volume);
  }

  #ask(what: "play" | "pause") {
    if (this.#asked === what && this.now() - this.#askedAt <= 2) return;
    this.#asked = what;
    this.#askedAt = this.now();
    this.#player![what]();
  }

  tick() {
    const on = this.#on;
    const player = this.#player;
    if (!on || !player) return;
    const now = this.now();
    player.volume(this.#volume);
    const st = player.state();
    const len = player.length();
    const want = this.#target();
    const t = player.time();
    const quiet = now - Math.max(this.#askedAt, on.since) > 1.5;
    const ms = (s: number) => Math.round(Math.max(0, s) * 1000);
    if (len > 0 && len <= DAY && this.#told.length !== len) {
      this.#told.length = len;
      this.say({ t: "length", id: on.id, ms: ms(len) });
    }
    if (on.playing && (st === "end" || (len && want > len + 1))) {
      if (!this.#told.end) {
        this.#told.end = true;
        this.say({ t: "ended", id: on.id });
      }
      return;
    }
    if (on.playing) {
      if (st === "play") {
        this.#settled = true;
        const off = want - t;
        if (Math.abs(off) <= player.near) {
          this.#wrong = 0;
          this.#jumps = 0;
          player.rate?.(1);
        } else if (player.rate && Math.abs(off) < 1.5)
          player.rate(off > 0 ? 1.06 : 0.94);
        // twice in a row, so one late answer of the player moves nothing
        else if (
          ++this.#wrong >= 2 &&
          now - this.#jumpAt > 2 + this.#jumps * 3
        ) {
          // it needs a while to jump: the next time a little further
          if (now - this.#jumpAt < 12)
            this.#lead = Math.min(3, Math.max(0, this.#lead + off * 0.8));
          this.#jumpAt = now;
          this.#jumps++;
          this.#wrong = 0;
          player.rate?.(1);
          player.seek(Math.max(0, want + this.#lead));
        }
      } else if (st === "pause" && document.hidden) {
        // it waits until it is seen
      } else if (
        st === "pause" &&
        this.#settled &&
        quiet &&
        !this.#engines() &&
        len - t > 1.5
      ) {
        // the person stopped the video itself
        this.#settled = false;
        if (this.#may) this.say({ t: "pause", ms: ms(t) });
        else this.#ask("play");
      } else if (st !== "wait") this.#ask("play");
    } else if (st === "pause") {
      this.#settled = true;
      if (Math.abs(want - t) > 0.5 && now - this.#jumpAt > 1) {
        this.#jumpAt = now;
        player.seek(want);
      }
    } else if (st === "play") {
      if (this.#settled && quiet && !this.#engines()) {
        this.#settled = false;
        if (this.#may) this.say({ t: "play", ms: ms(t) });
        else this.#ask("pause");
      } else this.#ask("pause");
    }
  }

  #youtube(id: string, address: string, lang: string): Player {
    const { now } = this;
    const f = document.createElement("iframe");
    let st = -1;
    let at = 0;
    let atSince = now();
    let length = 0;
    let ready = false;
    let silent = -1;
    const post = (value: object) =>
      f.contentWindow?.postMessage(
        JSON.stringify({ ...value, id: 1, channel: "widget" }),
        YT,
      );
    const send = (func: string, ...args: unknown[]) =>
      post({ event: "command", func, args });
    const q = new URLSearchParams({
      enablejsapi: "1",
      origin: location.origin,
      widget_referrer: location.origin,
      autoplay: this.#on!.playing ? "1" : "0",
      controls: "0",
      disablekb: "1",
      fs: "0",
      rel: "0",
      playsinline: "1",
      iv_load_policy: "3",
      hl: lang,
      start: String(Math.floor(this.#target())),
    });
    f.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation",
    );
    f.allow = "autoplay; encrypted-media";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.title = "YouTube";
    f.src = `${YT}/embed/${address}?${q}`;
    const hear = (e: MessageEvent) => {
      if (
        e.source !== f.contentWindow ||
        e.origin !== YT ||
        typeof e.data !== "string"
      )
        return;
      let m: { event?: string; info?: unknown } | null;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!m) return;
      if (m.event === "onError") return this.say({ t: "failed", id });
      if (!ready) {
        ready = true;
        send("addEventListener", "onError");
        send("addEventListener", "onStateChange");
      }
      if (m.event === "onStateChange" && typeof m.info === "number")
        st = m.info;
      if (!m.info || typeof m.info !== "object") return;
      const i = m.info as Record<string, unknown>;
      if (typeof i.playerState === "number") st = i.playerState;
      if (typeof i.currentTime === "number") {
        at = i.currentTime;
        atSince = now();
      }
      if (typeof i.duration === "number") length = i.duration;
    };
    window.addEventListener("message", hear);
    const hello = setInterval(
      () => (ready ? clearInterval(hello) : post({ event: "listening" })),
      250,
    );
    this.place.append(f);
    const states: Record<number, State> = {
      0: "end",
      1: "play",
      2: "pause",
      3: "wait",
    };
    return {
      time: () => at + (st === 1 ? Math.min(now() - atSince, 1) : 0),
      state: () => (ready ? (states[st] ?? "none") : "wait"),
      length: () => length,
      near: 0.4,
      play: () => send("playVideo"),
      pause: () => send("pauseVideo"),
      seek: (s) => {
        send("seekTo", s, true);
        at = s;
        atSince = now();
      },
      volume: (v) => {
        const n = Math.round(v * 100);
        if (!ready || n === silent) return;
        silent = n;
        send(n ? "unMute" : "mute");
        send("setVolume", n);
      },
      gone: () => {
        clearInterval(hello);
        window.removeEventListener("message", hear);
        f.remove();
      },
    };
  }

  #file(id: string, address: string): Player {
    const v = document.createElement("video");
    v.src = address;
    v.playsInline = true;
    v.preload = "auto";
    v.disablePictureInPicture = true;
    v.onerror = () => this.say({ t: "failed", id });
    v.onclick = () => {
      if (this.#may && this.#on)
        this.say({
          t: this.#on.playing ? "pause" : "play",
          ms: Math.round(Math.max(0, v.currentTime) * 1000),
        });
    };
    this.place.append(v);
    return {
      time: () => v.currentTime,
      state: () =>
        v.ended
          ? "end"
          : v.readyState < 2 || v.seeking
            ? "wait"
            : v.paused
              ? "pause"
              : v.readyState < 3
                ? "wait"
                : "play",
      length: () => (Number.isFinite(v.duration) ? v.duration : 0),
      near: 0.08,
      play: () => void v.play().catch(() => undefined),
      pause: () => v.pause(),
      seek: (s) => {
        v.currentTime = s;
      },
      volume: (x) => {
        v.volume = x;
        v.muted = !x;
      },
      rate: (r) => {
        if (v.playbackRate !== r) v.playbackRate = r;
      },
      gone: () => {
        v.onerror = null;
        v.pause();
        v.removeAttribute("src");
        v.load();
        v.remove();
      },
    };
  }
}

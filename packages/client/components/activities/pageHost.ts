/**
 * The frame the page of an activity runs in.
 *
 * What keeps it in:
 * - it is on an origin of its own (place.ts), so the browser separates it
 *   from the app: no storage, no cookie, no DOM of ours;
 * - `sandbox` leaves it scripts, its own storage, forms inside it and the
 *   mouse pointer. No top navigation, no windows, no dialogs, no downloads;
 * - `allow` gives it sound and a gamepad, and says no to all others that
 *   would ask the person or leave the frame;
 * - a message counts only when it comes from this very frame AND from the
 *   origin it was opened at, is a text, and is within the pace (pace.ts);
 * - what we say goes to that one origin, never to "*".
 */
import type { Json } from "./known";
import { Gate } from "./pace";
import type { PageAddress } from "./place";

export const SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-pointer-lock";

const DENIED = [
  "fullscreen",
  "picture-in-picture",
  "camera",
  "microphone",
  "display-capture",
  "geolocation",
  "clipboard-read",
  "clipboard-write",
  "payment",
  "publickey-credentials-get",
  "storage-access",
];
export const ALLOW = [
  "autoplay",
  "gamepad",
  ...DENIED.map((name) => `${name} 'none'`),
].join("; ");

export type Heard = {
  /** one message, as it was sent, not read yet */
  message(raw: string): void;
  loaded(): void;
  /** far too many messages: the page is closed */
  flood(): void;
};

export class PageHost {
  readonly frame: HTMLIFrameElement;
  readonly #gate: Gate;
  #over = false;

  constructor(
    private readonly at: PageAddress,
    private readonly heard: Heard,
    title: string,
    now: () => number = () => performance.now(),
  ) {
    if (at.origin === location.origin)
      throw new Error("Activities never run on the app's own origin");
    this.#gate = new Gate(now);
    const frame = document.createElement("iframe");
    // before the address: they hold for what is loaded after them
    frame.setAttribute("sandbox", SANDBOX);
    frame.setAttribute("allow", ALLOW);
    // the service lets itself be framed by the app alone and has to see which
    // app it is: the origin, never the address of a room
    frame.referrerPolicy = "origin";
    frame.title = title;
    frame.addEventListener("load", this.#load);
    frame.src = at.start;
    this.frame = frame;
    window.addEventListener("message", this.#hear);
  }

  #load = () => {
    if (!this.#over) this.heard.loaded();
  };

  #hear = (e: MessageEvent) => {
    const page = this.frame.contentWindow;
    if (this.#over || !page || e.source !== page) return;
    // the frame may have gone elsewhere meanwhile
    if (e.origin !== this.at.origin || typeof e.data !== "string") return;
    switch (this.#gate.pass(e.data.length)) {
      case "taken":
        this.heard.message(e.data);
        break;
      case "flood":
        this.heard.flood();
    }
  };

  post(value: Json) {
    if (!this.#over)
      this.frame.contentWindow?.postMessage(value, this.at.origin);
  }

  /** The page is not reachable by mouse, touch or keys while a box is open */
  hold(held: boolean) {
    if (this.frame.inert === held) return;
    this.frame.inert = held;
    this.frame.style.pointerEvents = held ? "none" : "";
    if (held) this.frame.blur();
  }

  gone() {
    this.#over = true;
    window.removeEventListener("message", this.#hear);
    this.frame.removeEventListener("load", this.#load);
    this.frame.remove();
  }
}

/** A press counts for so long (as in the browser) */
const OWN = 5_000;

/**
 * Did the person press in the page just now? The page's own word does not
 * count, and a frame of another origin shows its presses to nobody. The
 * browser says that somebody pressed somewhere in this window; when it was
 * not in the app itself, it was in the frame that has the keys. A press in
 * the app within the last five seconds hides one in the page: then the
 * answer is no, and the page has to ask after the next press.
 */
export class Presses {
  #own = -Infinity;
  constructor(private readonly now: () => number = () => performance.now()) {
    for (const type of ["pointerdown", "keydown", "touchstart"])
      window.addEventListener(type, this.#mine, true);
  }
  #mine = () => {
    this.#own = this.now();
  };
  inPage(frame: HTMLIFrameElement) {
    const active = (navigator as { userActivation?: { isActive: boolean } })
      .userActivation?.isActive;
    return (
      active === true &&
      document.activeElement === frame &&
      this.now() - this.#own > OWN
    );
  }
  gone() {
    for (const type of ["pointerdown", "keydown", "touchstart"])
      window.removeEventListener(type, this.#mine, true);
  }
}

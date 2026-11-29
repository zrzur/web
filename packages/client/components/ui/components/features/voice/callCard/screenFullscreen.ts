/**
 * A shared screen on the whole screen: only its tile (the picture, its name
 * and its stream controls), not the call around it nor the app. Escape, or
 * the same button, leaves it (the browser's own full screen).
 *
 * Owner, 2026-11-29: in a direct message call and on a stage the shared
 * screen stayed a small tile; the only full screen button took the whole
 * call with it.
 *
 * Later the same day: "I click it and nothing happens". A browser or app
 * that refuses full screen to a page (an embedded browser, some webviews
 * and phones), or never answers, left the click without any effect. The
 * tile then fills the window instead: the same picture, Escape or the same
 * button takes it back.
 */

type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/** Marks the tile filling the window */
const FILLED = "data-screen-filled";
/** Told when a tile fills the window or stops (full screen has its own event) */
const FILL_EVENT = "zrzur-screen-fill";
/** How long a browser may take to answer before the window is filled */
const ANSWER_MS = 500;

/** iPhone Safari has no element full screen, only the video's own player */
function videoFullscreen(video: HTMLVideoElement | undefined) {
  const player = (video as WebkitVideo | undefined)?.webkitEnterFullscreen;
  if (!player) return false;
  player.call(video);
  return true;
}

/** Above everything, the whole window, whatever size the call gave the tile */
function ensureFillStyle() {
  if (typeof document === "undefined" || document.getElementById(FILL_EVENT))
    return;
  const style = document.createElement("style");
  style.id = FILL_EVENT;
  style.textContent = `[${FILLED}]{position:fixed!important;inset:0!important;z-index:2147483000!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;border-radius:0!important;background:#000!important}[${FILLED}] video{width:100%!important;height:100%!important;object-fit:contain!important}`;
  document.head.append(style);
}

/** The tile filling the window now, and how Escape takes it back */
let filled:
  | { tile: HTMLElement; doc: Document; onKey: (e: KeyboardEvent) => void }
  | undefined;

function fill(tile: HTMLElement, doc: Document) {
  unfill();
  ensureFillStyle();
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    unfill();
  };
  tile.setAttribute(FILLED, "");
  doc.addEventListener("keydown", onKey as EventListener);
  filled = { tile, doc, onKey };
  doc.dispatchEvent(new Event(FILL_EVENT));
}

function unfill() {
  if (!filled) return;
  const { tile, doc, onKey } = filled;
  filled = undefined;
  tile.removeAttribute(FILLED);
  doc.removeEventListener("keydown", onKey as EventListener);
  doc.dispatchEvent(new Event(FILL_EVENT));
}

const isFilled = (tile: Element) => filled?.tile === tile;

/** Put the tile on the whole screen, or take it back */
export function toggleScreenFullscreen(
  tile: HTMLElement,
  video: HTMLVideoElement | undefined,
  doc: Document = document,
) {
  if (isFilled(tile)) return unfill();
  if (doc.fullscreenElement === tile) {
    void doc.exitFullscreen().catch(() => undefined);
    return;
  }
  // refused or unanswered: the phone's own player, else the whole window
  const instead = () => {
    if (doc.fullscreenElement === tile) return;
    if (!videoFullscreen(video)) fill(tile, doc);
  };
  if (!doc.fullscreenEnabled || !tile.requestFullscreen) return instead();
  const wait = setTimeout(instead, ANSWER_MS);
  tile.requestFullscreen().then(
    () => clearTimeout(wait),
    () => {
      clearTimeout(wait);
      instead();
    },
  );
}

/**
 * Follow whether the tile is the full-screen one (the browser leaves it on
 * Escape by itself) or fills the window; returns the stop. A tile that goes
 * away while on the whole screen takes the full screen with it (a share
 * that ended left an empty black screen).
 */
export function watchScreenFullscreen(
  tile: () => Element | undefined,
  onChange: (fullscreen: boolean) => void,
  doc: Document = document,
) {
  const check = () => {
    const element = tile();
    onChange(
      !!element && (doc.fullscreenElement === element || isFilled(element)),
    );
  };
  doc.addEventListener("fullscreenchange", check);
  doc.addEventListener(FILL_EVENT, check);
  return () => {
    doc.removeEventListener("fullscreenchange", check);
    doc.removeEventListener(FILL_EVENT, check);
    const element = tile();
    if (element && isFilled(element)) unfill();
    if (element && doc.fullscreenElement === element)
      void doc.exitFullscreen().catch(() => undefined);
  };
}

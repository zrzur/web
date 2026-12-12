import { createSignal } from "solid-js";

/**
 * What the desktop overlay asks of the call right now, shared between the
 * part that hears its actions (OverlayWorker) and the part that reads the
 * call (OverlayFeed, loaded with LiveKit).
 */

/** Stills wanted: cameras, screens (only while a widget shows them) */
export const [overlayWants, setOverlayWants] = createSignal({
  camera: false,
  screen: false,
});

/** Someone's screen the person chose to watch in the overlay (tile ids) */
export const [overlayWatched, setOverlayWatched] = createSignal<
  ReadonlySet<string>
>(new Set());

/** The overlay's name for a camera or a screen in the call */
export const overlayTileId = (identity: string, source: string) =>
  `${identity}:${source}`;

/** Largest still sent to the overlay (the app refuses bigger ones) */
export const OVERLAY_FRAME_MAX = 60_000;

/** A still every this many ms: cameras, screens */
export const OVERLAY_FRAME_MS = { camera: 200, screen: 250 };

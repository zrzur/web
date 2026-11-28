/**
 * A shared screen on the whole screen: only its tile (the picture, its name
 * and its stream controls), not the call around it nor the app. Escape, or
 * the same button, leaves it (the browser's own full screen).
 *
 * Owner, 2026-11-29: in a direct message call and on a stage the shared
 * screen stayed a small tile; the only full screen button took the whole
 * call with it.
 */

type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/** iPhone Safari has no element full screen, only the video's own player */
function videoFullscreen(video: HTMLVideoElement | undefined) {
  (video as WebkitVideo | undefined)?.webkitEnterFullscreen?.();
}

/** Put the tile on the whole screen, or take it back */
export function toggleScreenFullscreen(
  tile: HTMLElement,
  video: HTMLVideoElement | undefined,
  doc: Document = document,
) {
  if (doc.fullscreenElement === tile) {
    void doc.exitFullscreen().catch(() => undefined);
    return;
  }
  if (!doc.fullscreenEnabled || !tile.requestFullscreen) {
    videoFullscreen(video);
    return;
  }
  void tile.requestFullscreen().catch(() => videoFullscreen(video));
}

/**
 * Follow whether the tile is the full-screen one (the browser leaves it on
 * Escape by itself); returns the stop. A tile that goes away while on the
 * whole screen takes the full screen with it (a share that ended left an
 * empty black screen).
 */
export function watchScreenFullscreen(
  tile: () => Element | undefined,
  onChange: (fullscreen: boolean) => void,
  doc: Document = document,
) {
  const check = () => onChange(!!tile() && doc.fullscreenElement === tile());
  doc.addEventListener("fullscreenchange", check);
  return () => {
    doc.removeEventListener("fullscreenchange", check);
    const element = tile();
    if (element && doc.fullscreenElement === element)
      void doc.exitFullscreen().catch(() => undefined);
  };
}

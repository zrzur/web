/**
 * Can this browser keep a page of somebody else from making direct
 * connections (WebRTC)? Those would show the person's internet address to
 * whoever wrote the page. The pages come with `Connection-Allowlist`, which
 * Chromium follows from version 152; no other browser has it yet, and
 * `webrtc 'block'` of the page policy is followed by none. (Our own games
 * and the desktop app, which has a lock of its own, do not ask this.)
 */
const SINCE = 152;

export function stopsDirectConnections(agent: string = navigator.userAgent) {
  // Chrome, Edge, Brave, Opera …; Chrome on an iPhone is Safari ("CriOS")
  const version = /\bChrome\/(\d+)/.exec(agent)?.[1];
  return version !== undefined && Number(version) >= SINCE;
}

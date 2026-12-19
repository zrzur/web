/**
 * Sign-ins the desktop app started (Steam, Twitch, GitHub, Battle.net):
 * the services send people back to this web app, because they take only
 * web addresses. The server marks such a sign-in's `state` with `d.`; the
 * return page then hands the answer on to the app instead of finishing it
 * here (the browser may not even be signed in).
 */

/** The mark the server puts in front of a desktop sign-in's state */
export const DESKTOP_STATE = "d.";

/**
 * The app link that carries this return on, or undefined when the return
 * is not one the desktop started
 * @param pathname `/connections/<service>/return`
 * @param search The query exactly as the service sent it
 */
export function desktopReturnTarget(
  pathname: string,
  search: string,
): string | undefined {
  if (!/^\/connections\/[a-z]{2,24}\/return$/.test(pathname)) return;
  const state = new URLSearchParams(search).get("state");
  if (!state?.startsWith(DESKTOP_STATE)) return;
  return `zrzur://app${pathname}${search}`;
}

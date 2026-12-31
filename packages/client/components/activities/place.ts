/**
 * Where the pages of activities live: a domain of their own, one host for
 * each activity (`https://<app>.<domain>`), never a host of the app. Its
 * name comes from the build or the container (`VITE_SANDBOX_DOMAIN`), the
 * same value the page policy allows frames from (docker/csp.js). Without it
 * no page of an activity can be opened here, and none is offered.
 */

/** The app's own domains never host a game (as in docker/csp.js) */
const FORBIDDEN_DOMAINS = ["zrzur.com", "zrzur.cc"];
const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

export type Zone = { scheme: "http" | "https"; host: string; port: string };

/** Lower-case labels and an optional port, nothing else; `localhost` is http */
export function readZone(value: unknown): Zone | undefined {
  const domain = typeof value === "string" ? value.trim() : "";
  const match = /^([a-z0-9.-]+)(?::([0-9]{1,5}))?$/.exec(domain);
  if (!match) return undefined;
  const [, host, port = ""] = match;
  const labels = host.split(".");
  if (!labels.every((label) => LABEL.test(label))) return undefined;
  if (labels.length < 2 && host !== "localhost") return undefined;
  if (FORBIDDEN_DOMAINS.some((f) => host === f || host.endsWith(`.${f}`)))
    return undefined;
  const local = host === "localhost" || host.endsWith(".localhost");
  return { scheme: local ? "http" : "https", host, port };
}

/** The zone this build is made for */
export const activityZone = () =>
  readZone(import.meta.env?.VITE_SANDBOX_DOMAIN);

/** A page to open: its address and the only origin it may speak from */
export type PageAddress = { start: string; origin: string };

/**
 * The address the server gave, if it is the start of this very activity on
 * its own host. The page gets `allow-same-origin` for its own storage, so an
 * address of the app itself is never taken, whatever the server says.
 * @param app `draw`, or the id of the bot
 */
export function pageAddress(
  open: unknown,
  app: string,
  zone: Zone | undefined,
  own: { origin: string; hostname: string },
): PageAddress | undefined {
  if (typeof open !== "string" || !zone) return undefined;
  let url: URL;
  try {
    url = new URL(open);
  } catch {
    return undefined;
  }
  const label = app.toLowerCase();
  if (
    !LABEL.test(label) ||
    url.protocol !== `${zone.scheme}:` ||
    url.hostname !== `${label}.${zone.host}` ||
    url.port !== zone.port ||
    url.username ||
    url.password ||
    url.pathname !== "/.zrzur/start"
  )
    return undefined;
  // cookies do not look at the port: another name is needed, not only another
  // origin
  if (url.origin === own.origin || url.hostname === own.hostname)
    return undefined;
  return { start: url.href, origin: url.origin };
}

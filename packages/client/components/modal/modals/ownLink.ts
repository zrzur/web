import { isSharePath } from "../../../src/interface/events/eventLinks";

import { isInviteCode } from "./inviteLink";

/**
 * One of Zrzur's own invite or bot links, as the app should show it: a server
 * card or a bot card, never a website preview. `path` is where it leads in
 * the app (a bot link keeps the permissions it asks for).
 */
export type OwnLink =
  | { kind: "invite"; code: string; path: string }
  | { kind: "bot"; id: string; permissions?: number; path: string }
  /** An event: by its address in the app, or by its share link (`share`) */
  | {
      kind: "event";
      server?: string;
      id?: string;
      share?: string;
      path: string;
    }
  /** A gift link (P7-14): `/gift/{code}` on the app */
  | { kind: "gift"; code: string; path: string };

export type OwnLinkOptions = {
  /** Short invite origin (VITE_INVITE_ORIGIN); zrzur.cc is always known */
  inviteOrigin?: string;
  /** Origins the app itself runs on (the instance, the open page) */
  appOrigins?: (string | undefined)[];
};

/** The short domain every Zrzur build knows, whatever it is configured with */
const SHORT_ORIGIN = "https://zrzur.cc";

/** Zrzur's own web apps, stable and beta */
const APP_ORIGINS = ["https://app.zrzur.com", "https://beta.zrzur.com"];

/** A bot, server or event id: a ULID (Crockford base 32, upper case) */
const RE_BOT_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** A gift code: 16 letters without 0/O/1/I/l (as the server makes them) */
const RE_GIFT_CODE = /^[2-9A-HJKMNP-Za-hjkmnp-z]{16}$/;

/**
 * Top-level pages of the app. When the app is its own short origin, these
 * are pages and not invite codes.
 */
const APP_PAGES = new Set([
  "app",
  "auth",
  "b",
  "bot",
  "channel",
  "check",
  "confirm-change",
  "connections",
  "create",
  "delete",
  "designs",
  "dev",
  "developers",
  "discover",
  "friends",
  "gift",
  "home",
  "i",
  "invite",
  "login",
  "oauth2",
  "pwa",
  "resend",
  "reset",
  "server",
  "settings",
  "verify",
  "you",
]);

type Base = { host: string; path: string[] };

/** Host without a leading `www.` or a trailing dot, lower case */
function plainHost(host: string): string {
  return host
    .toLowerCase()
    .replace(/\.(?=:|$)/, "")
    .replace(/^www\./, "");
}

function baseOf(origin: string | undefined): Base | undefined {
  const raw = origin?.trim();
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    return {
      host: plainHost(url.host),
      path: url.pathname.split("/").filter(Boolean),
    };
  } catch {
    return undefined;
  }
}

function botLink(id: string, query: URLSearchParams): OwnLink | null {
  if (!RE_BOT_ID.test(id)) return null;
  const asked = query.get("permissions");
  const permissions = asked && /^\d+$/.test(asked) ? Number(asked) : 0;
  return Number.isSafeInteger(permissions) && permissions > 0
    ? {
        kind: "bot",
        id,
        permissions,
        path: `/bot/${id}?permissions=${permissions}`,
      }
    : { kind: "bot", id, path: `/bot/${id}` };
}

/** An event's share link: `/e/<name>-<code>` (the name may be Arabic) */
function eventShareLink(raw: string): OwnLink | null {
  let share: string;
  try {
    share = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return isSharePath(share)
    ? { kind: "event", share, path: `/e/${encodeURIComponent(share)}` }
    : null;
}

function inviteLink(code: string): OwnLink | null {
  return isInviteCode(code)
    ? { kind: "invite", code, path: `/invite/${code}` }
    : null;
}

/**
 * Whether `href` is one of our own invite or bot links, in any form we hand
 * out, and what it points at. Strict: only the hosts and paths that really
 * lead to an invite or a bot; anything else (lookalike hosts, extra path
 * segments, malformed codes) returns null and stays a normal link.
 *
 * - short origin (zrzur.cc, or VITE_INVITE_ORIGIN): `/{code}`, `/b/{botId}`
 * - app origins (app/beta.zrzur.com, the instance, the open page):
 *   `/invite/{code}`, `/bot/{botId}`, `/b/{botId}`, each optionally under
 *   `/i/{host}` for one of our hosts
 * - a bot link's `?permissions=` rides along
 */
export function parseOwnLink(
  href: string | URL,
  options: OwnLinkOptions = {},
): OwnLink | null {
  let url: URL;
  try {
    url = typeof href === "string" ? new URL(href) : href;
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;

  const host = plainHost(url.host);
  const segments = url.pathname.split("/").filter(Boolean);
  // no empty segments (`//`); a single trailing slash is noted
  const clean = `/${segments.join("/")}`;
  if (url.pathname !== clean && url.pathname !== `${clean}/`) return null;
  const trailingSlash = url.pathname !== clean;

  const inviteOrigin =
    "inviteOrigin" in options
      ? options.inviteOrigin
      : (import.meta.env?.VITE_INVITE_ORIGIN as string | undefined);
  const appOrigins = [
    ...APP_ORIGINS,
    ...(options.appOrigins ??
      (typeof window !== "undefined" ? [window.location.origin] : [])),
  ];
  const appHosts = new Set(
    appOrigins.map((origin) => baseOf(origin)?.host).filter(Boolean),
  );

  // short form: {origin}/{code} and {origin}/b/{id}
  for (const base of [baseOf(SHORT_ORIGIN), baseOf(inviteOrigin)]) {
    if (!base || base.host !== host) continue;
    if (!base.path.every((segment, i) => segments[i] === segment)) continue;
    const rest = segments.slice(base.path.length);
    if (rest.length === 2 && rest[0] === "b") {
      const bot = botLink(rest[1], url.searchParams);
      if (bot) return bot;
    }
    if (rest.length === 2 && rest[0] === "e" && !trailingSlash) {
      const event = eventShareLink(rest[1]);
      if (event) return event;
    }
    if (
      rest.length === 1 &&
      !trailingSlash &&
      // the app as its own short origin: its pages are not codes
      !(appHosts.has(host) && APP_PAGES.has(rest[0].toLowerCase()))
    ) {
      const invite = inviteLink(rest[0]);
      if (invite) return invite;
    }
  }

  // app forms
  if (!appHosts.has(host)) return null;
  let rest = segments;
  if (rest[0] === "i") {
    const prefixed = rest[1] ? plainHost(rest[1]) : "";
    if (prefixed !== host && !appHosts.has(prefixed)) return null;
    rest = rest.slice(2);
  }
  // an event of a server: /server/{id}/events/{id}
  if (
    rest.length === 4 &&
    rest[0] === "server" &&
    rest[2] === "events" &&
    RE_BOT_ID.test(rest[1]) &&
    RE_BOT_ID.test(rest[3])
  ) {
    return {
      kind: "event",
      server: rest[1],
      id: rest[3],
      path: `/server/${rest[1]}/events/${rest[3]}`,
    };
  }
  if (rest.length !== 2) return null;
  if (rest[0] === "e") return eventShareLink(rest[1]);
  if (rest[0] === "invite") return inviteLink(rest[1]);
  if (rest[0] === "gift" && !trailingSlash && RE_GIFT_CODE.test(rest[1])) {
    return { kind: "gift", code: rest[1], path: `/gift/${rest[1]}` };
  }
  if (rest[0] === "bot" || rest[0] === "b") {
    return botLink(rest[1], url.searchParams);
  }
  return null;
}

/**
 * Zrzur's own pages, named one by one. Not every subdomain: the CDN and the
 * media proxy serve what people upload or link, and the API answers with
 * data, so links there keep the usual warning.
 */
const OWN_HOSTS = new Set([
  "zrzur.com",
  "www.zrzur.com",
  "app.zrzur.com",
  "beta.zrzur.com",
  "developers.zrzur.com",
  "discover.zrzur.com",
  "docs.zrzur.com",
  "status.zrzur.com",
]);

/**
 * One of Zrzur's own pages (the website, the apps, the docs). Only over
 * https, and never with a user name or password in the link.
 */
export function isOwnDomain(href: string | URL): boolean {
  let url: URL;
  try {
    url = typeof href === "string" ? new URL(href) : href;
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  // a page that grants access always shows the warning first
  if (isSensitivePath(url.pathname)) return false;
  const host = url.hostname.toLowerCase();
  // zrzur.cc is the invite domain: its invite and bot links are known
  // (parseOwnLink) and open in the app; any other path there is not ours to
  // vouch for, and keeps the warning
  return OWN_HOSTS.has(host);
}

/**
 * App pages that hand out access (signing Zrzur Voice in, authorising an
 * app): a link in a message never opens them directly. They open from the
 * program that asked, or by typing the address, so nobody is walked into
 * approving someone else's request by one click in a chat.
 */
const SENSITIVE_PATHS = [/^\/voice-sign-in(\/|$)/i, /^\/oauth2?(\/|$)/i];

function isSensitivePath(path: string) {
  const pathname = path.split(/[?#]/)[0];
  return SENSITIVE_PATHS.some((pattern) => pattern.test(pathname));
}

/**
 * Where one of our links leads inside the app (a path of this app), or null
 * when it isn't a page of the app (the website, a file on the CDN, another
 * site). Invite and bot links in every form, and any page of the app's own
 * origins, open here instead of in the browser.
 */
export function inAppPath(
  href: string | URL,
  options: OwnLinkOptions = {},
): string | null {
  const own = parseOwnLink(href, options);
  if (own) return own.path;
  let url: URL;
  try {
    url = typeof href === "string" ? new URL(href) : href;
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const origins = [
    ...APP_ORIGINS,
    ...(options.appOrigins ??
      (typeof window !== "undefined" ? [window.location.origin] : [])),
  ].filter(Boolean);
  if (!origins.includes(url.origin)) return null;
  // "//host/…" is a protocol-relative address, not a path of this app
  if (url.pathname.startsWith("//")) return null;
  if (isSensitivePath(url.pathname)) return null;
  return `${url.pathname}${url.search}${url.hash}` || "/";
}

/**
 * The browser tab (proposal 0041): its app address is `/browse` (the start
 * page) or `/browse/<page>`, where <page> is the web address in base64url,
 * so any address (slashes, query, #) fits in one part of the path and the
 * tab bar, split view and the parts keep it like any place.
 *
 * Only http and https pages; the app's own address is not one of them (it
 * opens in the app). The desktop app checks the same again (browser.rs).
 */

/** Typed words are searched here (Maher, 2026-12-13: DuckDuckGo) */
export const SEARCH = "https://duckduckgo.com/?q=";

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(code: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return undefined;
  try {
    const binary = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** A web page the browser may show, as a clean address, or nothing */
export function webPage(text: string, appOrigin?: string): string | undefined {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  if (url.username || url.password || !url.hostname) return undefined;
  if (appOrigin && url.origin === appOrigin) return undefined;
  if (url.href.length > 4000) return undefined;
  return url.href;
}

/** The app address of a web page */
export const browsePath = (page: string) => `/browse/${toBase64Url(page)}`;

/** The web page an app address stands for (`undefined`: the start page) */
export function browseFromPath(path: string): string | undefined {
  const m = /^\/browse\/([A-Za-z0-9_-]+)\/?$/.exec(path);
  if (!m) return undefined;
  const page = fromBase64Url(m[1]);
  return page ? webPage(page) : undefined;
}

/** Whether an app address is the browser tab (start page or a page) */
export const isBrowsePath = (path: string) => /^\/browse(\/|$)/.test(path);

/**
 * What was typed in the address bar: an address (`zrzur.com`,
 * `https://…`, `localhost:3000`) is opened, anything else is searched
 */
export function readAddress(text: string, appOrigin?: string): string {
  const typed = text.trim();
  if (!typed) return "";
  const full = webPage(typed, appOrigin);
  if (full) return full;
  const looksLikeAddress =
    !/\s/.test(typed) &&
    !/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(typed) &&
    (/^[^/?#]+\.[a-z]{2,}([/:?#]|$)/i.test(typed) ||
      /^localhost(:\d+)?([/?#]|$)/i.test(typed) ||
      /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#]|$)/.test(typed));
  if (looksLikeAddress) {
    const page = webPage(`https://${typed}`, appOrigin);
    if (page) return page;
  }
  return SEARCH + encodeURIComponent(typed);
}

/** The site's own name for the tab and the bar: `www.` left out */
export function pageHost(page: string) {
  try {
    return new URL(page).hostname.replace(/^www\./, "");
  } catch {
    return page;
  }
}

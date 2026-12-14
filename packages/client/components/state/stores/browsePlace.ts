/**
 * The browser tab (proposal 0041): its app address is
 * `/browse/<page>`, where <page> is the web address in base64url,
 * so any address (slashes, query, #) fits in one part of the path and the
 * tab bar, split view and the parts keep it like any place.
 *
 * Only http and https pages; the app's own address is not one of them (it
 * opens in the app). The desktop app checks the same again (browser.rs).
 */

/**
 * Video, live and music sites. The browser opens any web page (Maher,
 * 2026-12-13, evening: "any link he clicks opens beside, in a tab"); a link
 * of one of these sites skips the link warning there, as it did when the
 * browser opened only these.
 */
export const WATCH_HOSTS = [
  "youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "kick.com",
  "twitch.tv",
  "tiktok.com",
  "instagram.com",
  "facebook.com",
  "fb.watch",
  "x.com",
  "twitter.com",
  "snapchat.com",
  "douyin.com",
  "vimeo.com",
  "dailymotion.com",
  "dai.ly",
  "streamable.com",
  "bilibili.com",
  "b23.tv",
  "youku.com",
  "v.qq.com",
  "nicovideo.jp",
  "tv.naver.com",
  "chzzk.naver.com",
  "sooplive.co.kr",
  "ted.com",
  "loom.com",
  "spotify.com",
  "soundcloud.com",
  "deezer.com",
] as const;

/** A host of one of the watch sites, or a subdomain of one */
export function isWatchHost(host: string) {
  const name = host.toLowerCase().replace(/\.$/, "");
  return WATCH_HOSTS.some((site) => name === site || name.endsWith(`.${site}`));
}

/** A web page of a watch site, as a clean address, or nothing */
export function watchPage(text: string, appOrigin?: string) {
  const page = webPage(text, appOrigin);
  return page && isWatchHost(new URL(page).hostname) ? page : undefined;
}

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

/** The site's own name for the tab and the bar: `www.` left out */
export function pageHost(page: string) {
  try {
    return new URL(page).hostname.replace(/^www\./, "");
  } catch {
    return page;
  }
}

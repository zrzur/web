/// <reference lib="webworker" />
import {
  cleanupOutdatedCaches,
  getCacheKeyForURL,
  precacheAndRoute,
} from "workbox-precaching";

import {
  NOTIFICATION_OPEN,
  pageForNotification,
  pageHandlesPush,
} from "../components/client/notificationRules";

import {
  OFFLINE_CACHE,
  OFFLINE_HEADERS,
  OFFLINE_LANGUAGE_KEY,
  offlineLocale,
  offlinePage,
} from "./offlinePage";
import { readPush } from "./pushPayload";
import {
  IMAGE_CACHE,
  IMAGE_CACHE_LIMIT,
  RUNTIME_CACHE,
  fetchWithRetry,
  isAppNavigation,
  isRuntimeAsset,
  isRuntimeImage,
  overLimit,
} from "./runtimeAssets";
import {
  SHELL_CACHE_PREFIX,
  buildKey,
  openApp,
  staleShellCaches,
} from "./shellPage";

declare let self: ServiceWorkerGlobalScope;

/**
 * How long an open page has to say it opened a tapped notification. Short:
 * a browser lets the worker open a window only within a moment of the tap
 * (Firefox allows about a second)
 */
const OPEN_ANSWER_MS = 700;

/** Zrzur's mark, when a push brings no picture of its own */
const PUSH_ICON = "assets/web/zrzur-pwa-512.png";
/** The small mark in a phone's status bar */
const PUSH_BADGE = "assets/web/zrzur-pwa-512.png";

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
  // the app's language, for the "no connection" page (the only thing the
  // worker knows about the person: two letters, no account data)
  if (event.data && event.data.type === "LANGUAGE") {
    const locale = offlineLocale(event.data.locale);
    if (locale)
      event.waitUntil(
        caches
          .open(OFFLINE_CACHE)
          .then((cache) =>
            cache.put(OFFLINE_LANGUAGE_KEY, new Response(locale)),
          ),
      );
  }
});

/** The language the app last ran in, then the device's own */
async function offlineLanguages() {
  const device = self.navigator.languages ?? [];
  try {
    const cache = await caches.open(OFFLINE_CACHE);
    const saved = await (await cache.match(OFFLINE_LANGUAGE_KEY))?.text();
    return saved ? [saved, ...device] : device;
  } catch {
    return device;
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (typeof event.notification.data === "string") {
    // only open pages of this app, whatever the push payload says
    let url: URL | undefined;
    try {
      url = new URL(event.notification.data, self.location.origin);
    } catch {
      return;
    }
    if (url.origin !== self.location.origin) return;
    const target = url;
    // an open page comes forward and goes there itself (no second copy of
    // the app); with none open, a new window opens on that page
    event.waitUntil(
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then(async (clients) => {
          const page = pageForNotification(clients as WindowClient[]);
          if (!page) return self.clients.openWindow(target.href);
          await page.focus().catch(() => page);
          // a page of an older build does not know the message: without an
          // answer in time, a new window opens there as before
          const answered = await new Promise<boolean>((done) => {
            const channel = new MessageChannel();
            const timer = setTimeout(() => done(false), OPEN_ANSWER_MS);
            channel.port1.onmessage = () => {
              clearTimeout(timer);
              done(true);
            };
            page.postMessage(
              {
                type: NOTIFICATION_OPEN,
                path: target.pathname + target.search + target.hash,
              },
              [channel.port2],
            );
          });
          if (!answered) return self.clients.openWindow(target.href);
        }),
    );
  }
});

self.addEventListener("push", (event) => {
  // every push shows something: a push that shows nothing makes the browser
  // show its own line ("updated in the background"), and Safari stops
  // sending pushes to a site that does it. An empty or broken one used to
  // end here (owner, 2026-11-29).
  const notification = readPush(event.data?.text());

  notification.url ||= self.registration.scope;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        // an open, visible page shows its own notification (and none for
        // the channel being read): a push on top would be a second one
        if (!notification.always && pageHandlesPush(clients as WindowClient[]))
          return;
        const scope = self.registration.scope;
        return self.registration.showNotification(
          notification.title || "Zrzur",
          {
            icon: notification.icon || new URL(PUSH_ICON, scope).href,
            badge: new URL(PUSH_BADGE, scope).href,
            body: notification.body,
            image: notification.image,
            timestamp: notification.timestamp,
            data: notification.url,
            // one notification per channel: a newer one replaces it, and
            // shows again (it used to replace it without a word)
            tag: notification.tag,
            renotify: !!notification.tag,
          } as NotificationOptions,
        );
      }),
  );
});

// A new release waits until a page asks for it (the SKIP_WAITING message
// above, src/serviceWorkerInterface.ts): taking over at once reloaded every
// open page, also in the middle of a message or a call. A page opened after
// the release asks right away, a page opened before it shows "Update".
// Once active, the new worker controls the open pages without a reload.
// Only the shell is listed (scripts/precacheShell.mjs); the rest of the app is
// kept the first time it is used
// (scripts and styles only: the build tool adds the web manifest to the list
// by itself, and nothing else may be kept)
const SHELL_FILES = self.__WB_MANIFEST.filter((entry) =>
  /\.(js|css)$/.test(typeof entry === "string" ? entry : entry.url),
);

// The app's page of this build, for opening without a connection
// (src/shellPage.ts): one cache per build, named after the build's files
const SHELL_CACHE =
  SHELL_CACHE_PREFIX +
  buildKey(
    SHELL_FILES.map((entry) =>
      typeof entry === "string"
        ? entry
        : `${entry.url}?${entry.revision ?? ""}`,
    ),
  );
const SHELL_KEY = new URL("__shell", self.registration.scope).href;

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      // the kept pages of older builds: their files are gone from the precache
      caches
        .keys()
        .then((names) =>
          Promise.all(
            staleShellCaches(names, SHELL_CACHE).map((name) =>
              caches.delete(name),
            ),
          ),
        ),
    ]),
  );
});

cleanupOutdatedCaches();

precacheAndRoute(SHELL_FILES);

async function cachedAsset(
  request: Request,
  name = RUNTIME_CACHE,
  limit?: number,
) {
  const cache = await caches.open(name);
  const hit = await cache.match(request);
  if (hit) return hit;

  // tried again before the page hears of a failure: see fetchWithRetry
  const response = await fetchWithRetry((signal) =>
    fetch(request.clone(), { signal }),
  );
  if (response.ok) {
    await cache.put(request, response.clone());
    const stale = overLimit(await cache.keys(), limit);
    await Promise.all(stale.map((key) => cache.delete(key)));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope).pathname;

  // Opening the app: the network first, always. Without an answer from it,
  // the page kept from the last open (the app then starts offline); with
  // nothing kept yet, a page that says so and asks again
  if (isAppNavigation(event.request, url, self.location.origin, scope)) {
    event.respondWith(
      openApp<Response>({
        ask: () => fetch(event.request),
        copy: (response) => response.clone(),
        store: {
          get: async () =>
            (await (await caches.open(SHELL_CACHE)).match(SHELL_KEY)) ??
            undefined,
          put: async (response) =>
            (await caches.open(SHELL_CACHE)).put(SHELL_KEY, response),
        },
        offline: async () =>
          new Response(offlinePage(await offlineLanguages()), {
            status: 503,
            headers: OFFLINE_HEADERS,
          }),
      }),
    );
    return;
  }

  // the app's own pictures, so a start without a connection has them
  if (isRuntimeImage(event.request, url, self.location.origin, scope)) {
    event.respondWith(
      cachedAsset(event.request, IMAGE_CACHE, IMAGE_CACHE_LIMIT),
    );
    return;
  }

  if (!isRuntimeAsset(url, self.location.origin, scope)) return;
  // the precache answers its own files
  if (getCacheKeyForURL(url.href)) return;
  event.respondWith(cachedAsset(event.request));
});

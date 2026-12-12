import { withDefaultAvatar } from "../ui/components/features/profiles/sampleAvatars";

/** As stored in settings (`notifications:desktop`) */
type NotificationPermissionState =
  | "default"
  | "denied"
  | "allowed"
  | "unsupported";

/**
 * What the page needs from the browser to show a notification. Passed in,
 * so tests can stand in for a desktop browser or a phone.
 */
export type NotificationHost = {
  Notification?: {
    new (
      title: string,
      options?: NotificationOptions,
    ): {
      addEventListener(name: "click", listener: () => void): void;
      close?(): void;
    };
  };
  serviceWorker?: {
    getRegistration(scope?: string): Promise<
      | {
          showNotification(
            title: string,
            options?: NotificationOptions,
          ): Promise<void>;
          getNotifications?(filter?: {
            tag?: string;
          }): Promise<ReadonlyArray<{ close(): void }>>;
        }
      | undefined
    >;
  };
  /** Scope of the app's service worker */
  scope?: string;
};

/** The browser the page runs in */
export function browserHost(): NotificationHost {
  return {
    Notification: "Notification" in window ? window.Notification : undefined,
    serviceWorker:
      "serviceWorker" in navigator ? navigator.serviceWorker : undefined,
    scope: import.meta.env.BASE_URL ?? undefined,
  };
}

/**
 * Show a notification from the open page. Desktop browsers and the desktop
 * app build it in the page; Chrome on Android and home-screen apps on iOS
 * refuse that ("Illegal constructor") and only show one through the
 * service worker, which opens `path` when it is tapped.
 *
 * @returns How it was shown, or "none"
 */
export async function showPageNotification(
  host: NotificationHost,
  input: {
    title: string;
    options: NotificationOptions;
    /** Page of the message, opened on a tap */
    path: string;
    /** Tap on a notification built in the page */
    onClick: () => void;
  },
): Promise<"page" | "worker" | "none"> {
  if (host.Notification) {
    try {
      const notification = new host.Notification(input.title, input.options);
      notification.addEventListener("click", input.onClick);
      remember(input.options.tag, notification);
      return "page";
    } catch {
      // refused in the page: the service worker may still show it
    }
  }

  try {
    const registration = await host.serviceWorker?.getRegistration(host.scope);
    if (!registration) return "none";
    await registration.showNotification(input.title, {
      ...input.options,
      data: input.path,
    });
    return "worker";
  } catch {
    return "none";
  }
}

/** Notifications built in this page, by tag (the conversation's id) */
const shown = new Map<string, { close?(): void }[]>();

function remember(tag: string | undefined, notification: { close?(): void }) {
  if (!tag) return;
  const list = shown.get(tag) ?? [];
  list.push(notification);
  // a busy conversation keeps only its newest few
  shown.set(tag, list.slice(-20));
}

/**
 * The conversation was read, here or on another device: its notifications
 * leave the screen and the system's notification centre (owner,
 * 2026-12-06: read on the Mac, the notification stayed on Windows). Covers
 * the ones this page built (the desktop app removes them from Windows'
 * notification centre) and the service worker's (web push on phones).
 *
 * @returns How many were closed
 */
export async function closeNotificationsFor(
  host: NotificationHost,
  tag: string,
): Promise<number> {
  let closed = 0;
  for (const notification of shown.get(tag) ?? []) {
    try {
      notification.close?.();
      closed++;
    } catch {
      // already gone
    }
  }
  shown.delete(tag);

  try {
    const registration = await host.serviceWorker?.getRegistration(host.scope);
    for (const notification of (await registration?.getNotifications?.({
      tag,
    })) ?? []) {
      notification.close();
      closed++;
    }
  } catch {
    // no worker, or it refused: nothing more to close
  }
  return closed;
}

/**
 * Whether this browser can show notifications, after the page tried to
 * build a test one. A refused constructor alone does not mean no: phones
 * show them through the service worker.
 */
export function canNotifyAfterProbe(
  probeThrew: boolean,
  hasServiceWorker: boolean,
): boolean {
  return !probeThrew || hasServiceWorker;
}

/**
 * Until 26.3, a phone whose browser refused the test notification was
 * stored as "unsupported" for good: no notifications, no message sound and
 * no switches in settings. Such a phone starts over from "default".
 */
export function repairedDesktopState(
  stored: NotificationPermissionState,
  browser: { hasNotification: boolean; hasServiceWorker: boolean },
): NotificationPermissionState {
  return stored === "unsupported" &&
    browser.hasNotification &&
    browser.hasServiceWorker
    ? "default"
    : stored;
}

/**
 * The picture a notification shows for a person: ours when they have none
 * of their own (the server's fallback is the old picture, owner,
 * 2026-12-11), drawn as a PNG, since system notifications (Windows' toasts,
 * Chrome) cannot show an SVG. The address as it is when it cannot be drawn.
 */
export async function notificationPicture(
  src: string | undefined,
): Promise<string | undefined> {
  const picture = withDefaultAvatar(src);
  if (!picture || !/\.svg(?:[?#]|$)/i.test(picture)) return picture;
  const cached = drawn.get(picture);
  if (cached) return cached;
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = picture;
    await img.decode();
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    canvas.getContext("2d")?.drawImage(img, 0, 0, size, size);
    const png = canvas.toDataURL("image/png");
    drawn.set(picture, png);
    return png;
  } catch {
    return picture;
  }
}

/** Pictures already drawn as PNG, by address (a few dozen at most) */
const drawn = new Map<string, string>();

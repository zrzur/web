import { useLingui } from "@lingui/solid/macro";

import { Client } from "@zrzur/sdk/solid";

import { translatedError } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { useSnackbar } from "@revolt/ui";

import { IS_DEV, useClient } from ".";
import {
  browserHost,
  repairedDesktopState,
  showPageNotification,
} from "./pageNotification";

/**
 * The desktop app: notifications are the system's, built in the page.
 * It has no push service: subscribing failed and showed "Failed to enable
 * push notifications" on its first start (owner, 2026-11-29).
 */
export const isDesktopApp = () =>
  typeof window !== "undefined" && "native" in window && !!window.native;

/** How long a push subscription waits for the service worker (ms) */
const WORKER_WAIT_MS = 10_000;

export function useNotifications() {
  const { settings } = useState();
  const { t } = useLingui();
  const getClient = useClient();
  const snackbar = useSnackbar();
  const { showError } = useModals();

  const supportsNotification = "Notification" in window;
  const supportsServiceWorker = "serviceWorker" in navigator;

  const onDeny = async (showModal?: boolean) => {
    settings.resetNotificationsState("denied");
    if (showModal) {
      showError(
        translatedError(
          t`Failed to enable notifications. Zrzur does not have notification permission.`,
        ),
      );
    }
    await killServiceWorkerSubscription(getClient());
  };

  const notificationStateMismatch = (): boolean => {
    const areNotificationsAllowed =
      settings.desktopNotificationsState === "allowed" ||
      settings.pushNotificationsState === "allowed";

    const notificationPermissionGranted =
      !supportsNotification || Notification.permission === "granted";

    return areNotificationsAllowed && !notificationPermissionGranted;
  };

  const initNotifications = async () => {
    // phones the old probe below marked "unsupported" for good
    const repaired = repairedDesktopState(settings.desktopNotificationsState, {
      hasNotification: supportsNotification,
      hasServiceWorker: supportsServiceWorker,
    });
    if (repaired !== settings.desktopNotificationsState)
      settings.resetDesktopNotificationsState();

    if (
      settings.desktopNotificationsState === "default" ||
      notificationStateMismatch()
    ) {
      // Whether this browser can notify, without showing anything: a real
      // notification in English ("This is what notifications will look
      // like…") flashed up to find out (owner, 2026-11-29). Chrome on
      // Android and iOS home-screen apps notify through the service worker.
      if (!supportsNotification)
        settings.desktopNotificationsState = "unsupported";

      if (supportsNotification) {
        if ((await Notification.requestPermission()) === "granted") {
          settings.desktopNotificationsState = "allowed";
          await enablePushSubscription();
        } else {
          await onDeny();
        }
      } else {
        await enablePushSubscription();
      }
    }
  };

  const toggleNotificationPermission = async (modalOnDeny?: boolean) => {
    if (settings.desktopNotificationsState !== "allowed") {
      if ((await Notification.requestPermission()) === "granted") {
        settings.desktopNotificationsState = "allowed";
      } else {
        await onDeny(modalOnDeny);
      }
    } else {
      settings.desktopNotificationsState = "denied";
    }
  };

  const enablePushSubscription = async () => {
    if (isDesktopApp()) return;
    settings.pushNotificationsState = "allowed";
    try {
      await setUpServiceWorkerSubscription(getClient());
    } catch (e) {
      console.error(e);
      snackbar.show({
        message: t`Failed to enable push notifications. Please try again later.`,
      });
      settings.pushNotificationsState = "default";
    }
  };

  const togglePushPermission = async (modalOnDeny?: boolean) => {
    if (settings.pushNotificationsState !== "allowed") {
      if (supportsNotification) {
        if ((await Notification.requestPermission()) === "granted") {
          await enablePushSubscription();
        } else {
          await onDeny(modalOnDeny);
        }
      } else {
        // On safari mobile, just enable push notifications.
        await enablePushSubscription();
      }
    } else {
      settings.pushNotificationsState = "denied";
      await killServiceWorkerSubscription(getClient());
    }
  };

  /**
   * Push on: send this device's subscription again at every start. The
   * browser can change or drop it (an update, Firefox rotating its keys,
   * the server removing a dead one) and push then stopped for good.
   */
  const refreshPushSubscription = async () => {
    if (
      isDesktopApp() ||
      settings.pushNotificationsState !== "allowed" ||
      !supportsNotification ||
      Notification.permission !== "granted"
    )
      return;
    try {
      await setUpServiceWorkerSubscription(getClient());
    } catch (error) {
      // the switch stays on: the next start tries again
      console.warn("[notifications] push subscription not renewed", error);
    }
  };

  /**
   * Settings › Notifications › Test (owner, 2026-11-29: there was no way to
   * see whether they work). Asks for permission when it was never given,
   * shows one from the page at once, and with push on, asks the server for
   * a real push to this device: the way a message comes while Zrzur is
   * closed. Same tag: the push replaces the first one when it arrives.
   */
  const sendTestNotification = async (): Promise<
    "shown" | "pushed" | "denied" | "unsupported" | "failed"
  > => {
    if (!supportsNotification && !supportsServiceWorker) return "unsupported";
    if (supportsNotification && Notification.permission !== "granted") {
      if ((await Notification.requestPermission()) !== "granted") {
        await onDeny();
        return "denied";
      }
      settings.desktopNotificationsState = "allowed";
    }

    const title = "Zrzur";
    const shown = await showPageNotification(browserHost(), {
      title,
      options: {
        body: t`Notifications are on. A new message will look like this.`,
        icon: `${(import.meta.env.BASE_URL ?? "/").replace(/\/?$/, "/")}assets/web/zrzur-pwa-512.png`,
        tag: "zrzur",
      },
      path: "/settings/notifications",
      onClick: () => {
        window.native?.focusWindow?.();
        window.focus();
      },
    });
    if (shown === "none") return "failed";

    if (isDesktopApp() || settings.pushNotificationsState !== "allowed")
      return "shown";
    try {
      await setUpServiceWorkerSubscription(getClient());
      // not in the SDK's typed routes yet (server: POST /push/test)
      await (
        getClient().api as unknown as {
          post(path: string, body: unknown): Promise<unknown>;
        }
      ).post("/push/test", {
        title,
        body: t`Push works: notifications reach you even while Zrzur is closed.`,
      });
      return "pushed";
    } catch (error) {
      console.warn("[notifications] test push not sent", error);
      return "shown";
    }
  };

  return {
    toggleNotificationPermission,
    togglePushPermission,
    initNotifications,
    refreshPushSubscription,
    sendTestNotification,
  };
}

async function setUpServiceWorkerSubscription(client: Client) {
  if (IS_DEV) {
    console.log("Skipping push worker in dev.");
    return;
  }

  if (!client.configured() || !client.configuration) {
    throw "Client not configured";
  }

  // the worker may still be installing on a first visit: wait for it
  // (getRegistration() gave nothing then, and push was switched off)
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<undefined>((done) => setTimeout(done, WORKER_WAIT_MS)),
  ]);
  if (!registration) {
    throw "Failed to get service worker";
  }

  const subscription =
    (await registration.pushManager.getSubscription()) ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: client.configuration!.vapid,
    }));

  // awaited: a refusal used to leave push shown as on while off
  await client.api.post("/push/subscribe", {
    endpoint: subscription.endpoint,
    p256dh: arrayBufferToBase64URL(
      subscription.getKey("p256dh") || new ArrayBuffer(),
    ),
    auth: arrayBufferToBase64URL(
      subscription.getKey("auth") || new ArrayBuffer(),
    ),
  });
}

function arrayBufferToBase64URL(buffer: ArrayBuffer): string {
  const intArray = new Uint8Array(buffer);
  return intArray.toBase64({ alphabet: "base64url" });
}

/** Exported for the client controller. Don't use this unless you have to. */
export async function killServiceWorkerSubscription(
  client: Client,
  loggingOut?: boolean,
) {
  if (IS_DEV) {
    console.log("Skipping killing push worker in dev.");
    return;
  }

  const registration = await navigator.serviceWorker.getRegistration(
    import.meta.env.BASE_URL ?? undefined,
  );
  if (!registration) return;
  const subscription = await registration.pushManager.getSubscription();
  if (await subscription?.unsubscribe()) {
    if (!loggingOut) await client.api.post("/push/unsubscribe");
  }
}

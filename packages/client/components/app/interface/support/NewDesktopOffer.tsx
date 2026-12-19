import { onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui/solid/macro";

import { useSnackbar } from "@revolt/ui";

import {
  type ShellWindow,
  inOldDesktopApp,
  NEW_DESKTOP_DOWNLOAD_URL,
  newDesktopOfferDue,
  snoozeNewDesktopOffer,
} from "./newDesktopApp";

/** Let the app settle first: the offer is never the first thing seen */
const OFFER_DELAY_MS = 5000;

/**
 * Tells people in the old desktop app (26.x, which cannot update itself)
 * that the new Zrzur app is out, with a button to download it. Only inside
 * that app (newDesktopApp.ts); never in a browser or in the new app. The
 * same short message at the bottom as the app's other offers. Downloading
 * or closing it keeps it away for a week.
 */
export function NewDesktopOffer() {
  const snackbar = useSnackbar();
  const { t } = useLingui();

  onMount(() => {
    if (!inOldDesktopApp(window as unknown as ShellWindow)) return;
    const timer = setTimeout(() => {
      if (!newDesktopOfferDue(Date.now())) return;
      snackbar.show({
        message: t`A new Zrzur desktop app is here, faster and lighter.`,
        action: t`Download`,
        closeable: true,
        messageLine: 2,
        placement: "bottom",
        closeOnAction: true,
        // the old app opens other sites in the system browser
        onAction: () =>
          void window.open(
            NEW_DESKTOP_DOWNLOAD_URL,
            "_blank",
            "noopener,noreferrer",
          ),
        onClose: () => snoozeNewDesktopOffer(Date.now()),
      });
    }, OFFER_DELAY_MS);
    onCleanup(() => clearTimeout(timer));
  });

  return null;
}

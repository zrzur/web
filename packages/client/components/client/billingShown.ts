import type { Client } from "@zrzur/sdk/solid";

import {
  type BillingPlans,
  type Order,
  billingAvailable,
  billingOverview as overview,
  perksAvailable,
  billingPlans as plans,
  plusActive,
} from "./billing";

/*
 * Billing helpers only the settings, the Plus page and menus use. They live
 * apart from billing.ts, which the app shell loads, so they stay out of the
 * shell the service worker installs (scripts/precacheShell.mjs).
 */

/** Whether you hold something given by staff while the store is off */
export function hasGrantsOnly() {
  if (billingAvailable() || !perksAvailable()) return false;
  const current = overview();
  return (
    plusActive() ||
    !!current?.supercharges.some((item) => (item.source as string) === "Grant")
  );
}

/** Whether you hold given Feathers that aren't on a server (store off) */
export function hasUnplacedGrants() {
  return (
    perksAvailable() &&
    !!overview()?.supercharges.some(
      (item) => (item.source as string) === "Grant" && !item.server_id,
    )
  );
}

/** Whether a server's level page is worth showing: store on, or a level from given Feathers */
export function levelShown(level: number | undefined) {
  return billingAvailable() || (perksAvailable() && !!level);
}

/**
 * A year of Plus, paid once: its price and how much it saves on twelve
 * months (undefined while the server doesn't offer it)
 */
export function plusYear() {
  const current = plans() as
    | (BillingPlans & { plus_yearly_price?: number })
    | undefined;
  const yearly = current?.plus_yearly_price ?? 0;
  const monthly = current?.plus_price ?? 0;
  if (!yearly || !monthly || yearly >= monthly * 12) return undefined;
  return {
    price: yearly,
    saving: Math.round((1 - yearly / (monthly * 12)) * 100),
  };
}

/** Withdraw from a purchase within 14 days (the SDK has no route yet) */
export function withdrawOrder(client: Client, id: string) {
  return (client.api as unknown as { post(path: string): Promise<unknown> })
    .post(`/billing/orders/${encodeURIComponent(id)}/withdraw`)
    .then((value) => value as Order);
}

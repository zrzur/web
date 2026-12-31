import { API } from "@zrzur/sdk/solid";

import {
  ephemeralStorage,
  forgetStoredEphemeral,
} from "../app/interface/channels/text/interactions/ephemeralStorage";
import { forgetCreators } from "../common/lib/creatorCache";
import { forgetRecentPlaces } from "../keybinds/recentPlaces";
import { diskGet, diskSet } from "../state/disk";
import { SYNCED_KEYS } from "../state/stores";
import type { Draft } from "../state/stores/Draft";
import {
  type AccountSettings,
  exportAccount,
  importAccount,
  resetForNextAccount,
} from "../state/stores/accountSettings";
import type ClientController from "./Controller";
import { killServiceWorkerSubscription } from "./NotificationsController";
import { forgetKnownOf } from "./e2ee/registry";

/**
 * Switching accounts (Switch accounts, Add an account, Back to…): loaded
 * only when used, so it stays out of the files the app installs up front
 * (scripts/precacheShell.mjs)
 */

/** Where the drafts of an account that is not open wait on this device */
const accountDraftsKey = (userId: string) => `account-drafts:${userId}`;
/** Where the synced settings of an account that is not open wait */
const accountSettingsKey = (userId: string) => `account-settings:${userId}`;

/** Remove what an account kept on this device */
const forgetOfflineData = (userId: string) =>
  import("./offline")
    .then((parts) => parts.forgetOfflineData(userId))
    .catch(() => undefined);

/** Forget the drafts and settings kept here for an account */
export async function forgetKept(userId: string) {
  forgetKnownOf(userId);
  await diskSet(accountDraftsKey(userId), null).catch(() => undefined);
  await diskSet(accountSettingsKey(userId), null).catch(() => undefined);
}

/**
 * Open another account signed in on this device. Everything this account
 * keeps in the page (connection, caches, call) ends with a reload, so
 * nothing of it reaches the other one.
 */
export async function switchAccount(
  controller: ClientController,
  userId: string,
) {
  const from = controller.state.auth.getSession()?.userId;
  if (!from || from === userId) return;
  await leaveAccount(controller, from);
  await openAccount(controller, userId);
}

/**
 * Keep this account signed in and show the sign-in page for another
 */
export async function addAccount(controller: ClientController) {
  const { state } = controller;
  const from = state.auth.getSession()?.userId;
  if (!state.auth.canAddAccount()) return;
  if (from) await leaveAccount(controller, from);
  state.auth.deactivate();
  await state.saveNow("auth");
  window.location.reload();
}

/**
 * Log out of an account signed in here that is not the open one: its
 * session ends on the server and everything it kept here goes
 */
export async function logoutSavedAccount(
  controller: ClientController,
  userId: string,
) {
  const { state } = controller;
  const saved = state.auth
    .getAccounts()
    .find((account) => account.session.userId === userId);
  if (!saved) return;
  await new API.API({
    baseURL: controller.instance.apiUrl,
    authentication: { session: saved.session.token },
  })
    .post("/auth/session/logout")
    .catch(() => undefined);
  state.auth.forgetAccount(userId);
  await forgetKept(userId);
  void forgetOfflineData(userId);
  await state.saveNow("auth");
}

/**
 * Put away what belongs to the open account: unsent settings go to the
 * server, its drafts are kept for it, its push subscription ends (no
 * notifications for an account that is not open) and its caches go
 */
async function leaveAccount(controller: ClientController, userId: string) {
  const { state } = controller;
  const client = controller.lifecycle.client;
  await state.sync.save(client).catch(() => undefined);
  await killServiceWorkerSubscription(client).catch(() => undefined);
  await diskSet(
    accountDraftsKey(userId),
    JSON.parse(JSON.stringify(state.get("draft"))),
  );
  forgetCreators();
  forgetRecentPlaces();
  forgetStoredEphemeral(ephemeralStorage());
  state.draft.forgetAccount();
  // synced settings hold this account's servers, folders and choices:
  // kept for it, and never shown to or sent for the next account
  await diskSet(accountSettingsKey(userId), exportAccount(state));
  resetForNextAccount(state, state.sync);
  await Promise.all(
    [...SYNCED_KEYS, "sync" as const].map((key) => state.saveNow(key)),
  );
}

/**
 * Make a saved account the open one, with its own drafts, and reload
 */
export async function openAccount(
  controller: ClientController,
  userId: string,
) {
  const { state } = controller;
  if (!state.auth.activate(userId)) return;
  const settings = await diskGet<AccountSettings>(
    accountSettingsKey(userId),
  ).catch(() => null);
  if (settings) {
    importAccount(state, state.sync, settings);
    await diskSet(accountSettingsKey(userId), null);
  }
  const drafts = await diskGet(accountDraftsKey(userId)).catch(() => null);
  if (drafts) {
    state.set(
      "draft",
      state.draft.clean(drafts as Parameters<Draft["clean"]>[0]),
    );
    await diskSet(accountDraftsKey(userId), null);
  }
  await Promise.all(
    (["auth", "draft", "sync", ...SYNCED_KEYS] as const).map((key) =>
      state.saveNow(key),
    ),
  );
  window.location.reload();
}

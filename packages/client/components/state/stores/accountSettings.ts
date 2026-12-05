import type { State } from "..";

import { SYNCED_KEYS, SyncedStore } from ".";
import type { Sync, TypeSynchronisation } from "./Sync";

/**
 * Each account's synced settings when switching accounts: loaded only with
 * the switch (components/client/accountSwitch.ts), not in the shell
 */

/** One account's synced settings, kept while another account is open */
export type AccountSettings = {
  revision: Partial<Record<keyof SyncedStore, number>>;
  data: Partial<Record<keyof SyncedStore, unknown>>;
};

/**
 * This account's synced settings and when each was changed, kept on the
 * device while another account is open
 */
export function exportAccount(state: State): AccountSettings {
  return JSON.parse(
    JSON.stringify({
      revision: state.get("sync").revision,
      data: Object.fromEntries(SYNCED_KEYS.map((key) => [key, state.get(key)])),
    }),
  );
}

/**
 * Put back an account's own synced settings when it is opened again
 * (not sent to the server: they are its own)
 */
export function importAccount(
  state: State,
  sync: Sync,
  saved: AccountSettings,
) {
  if (!saved || typeof saved !== "object" || !saved.data) return;
  for (const key of SYNCED_KEYS) {
    const value = saved.data[key];
    if (value === undefined || value === null) continue;
    sync.setQuietly(
      key,
      (state[key].clean as (input: unknown) => unknown)(value),
    );
  }
  state.set(
    "sync",
    sync.clean({
      revision: saved.revision as TypeSynchronisation["revision"],
    }),
  );
}

/**
 * Before switching accounts: put every synced setting back to its default
 * without sending that to the server, and forget when each was changed,
 * so the next account's own settings from the server win
 */
export function resetForNextAccount(state: State, sync: Sync) {
  sync.dropQueue();
  for (const key of SYNCED_KEYS) sync.setQuietly(key, state[key].default());
  state.set("sync", sync.default());
}

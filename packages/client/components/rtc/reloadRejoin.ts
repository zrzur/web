/**
 * A reload during a call goes back into the same room, as on Discord
 * (owner, 2026-12-12: it left the person on the room's page with Join).
 *
 * When the page goes away during a call, the room and this device's LiveKit
 * session are kept in sessionStorage: it belongs to this tab only, survives
 * a reload and is gone when the tab or the app closes. The next page takes
 * it once, and only shortly after, and rejoins the way a dropped call does
 * (join_call with the old session), so the server still refuses when the
 * seat moved to another device or a moderator disconnected this person.
 */

const KEY = "zrzur.rtc.reloadRejoin";

/** How long after the page went away a reload still rejoins */
export const RELOAD_REJOIN_MS = 60 * 1000;

export interface ReloadRejoin {
  channelId: string;
  session: string;
  at: number;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function store(): Store | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Remember the call this page is leaving */
export function keepForReload(
  call: { channelId: string; session: string },
  now = Date.now(),
  storage = store(),
) {
  try {
    storage?.setItem(KEY, JSON.stringify({ ...call, at: now }));
  } catch {
    // storage full or refused: the reload just does not rejoin
  }
}

/** Forget it (the call was left on purpose) */
export function forgetReload(storage = store()) {
  try {
    storage?.removeItem(KEY);
  } catch {
    // nothing to forget
  }
}

/** The call to rejoin after a reload, once; undefined when none or too old */
export function takeReload(
  now = Date.now(),
  storage = store(),
): ReloadRejoin | undefined {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(KEY) ?? null;
    storage?.removeItem(KEY);
  } catch {
    return undefined;
  }
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw) as Partial<ReloadRejoin>;
    if (
      typeof value.channelId !== "string" ||
      typeof value.session !== "string" ||
      typeof value.at !== "number" ||
      !value.channelId ||
      !value.session
    )
      return undefined;
    const age = now - value.at;
    if (age < 0 || age > RELOAD_REJOIN_MS) return undefined;
    return value as ReloadRejoin;
  } catch {
    return undefined;
  }
}

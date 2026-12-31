/**
 * Staying unlocked across a reload of the same tab (owner, 2026-12-11:
 * "every refresh asks me to unlock again").
 *
 * After an unlock, the Worker wraps the bundle key once more under a random
 * secret made on this device. That wrap and the secret stay in this tab's
 * sessionStorage, the secret encrypted under an AES key that the browser
 * keeps in IndexedDB as non-extractable (it can be used, never read out).
 * A reload unwraps it again without a passkey or the words.
 *
 * Never sent to the server. Gone when the tab closes (sessionStorage), 12
 * hours after the unlock it came from, and on lock, idle lock and sign-out,
 * when the device key is deleted too, so no copy left anywhere opens again.
 */

const DB = "zrzur-e2ee";
const STORE = "keys";
const KEY_ID = "resume";
const PREFIX = "zrzur-e2ee-resume:";

/** How long a reload stays unlocked after the unlock it came from */
export const RESUME_FOR_MS = 12 * 60 * 60 * 1000;

/**
 * The name one unlock is kept under: another server, or another account,
 * never finds it, even with the same session id
 */
export function resumeName(server: string, account: string, session: string) {
  return JSON.stringify([server.replace(/\/+$/, ""), account, session]);
}

/** Marks the local wrap; never a real passkey's credential id */
export const RESUME_ID = new TextEncoder().encode("zrzur-tab-resume");

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storageKey(create: boolean): Promise<CryptoKey | undefined> {
  const db = await openDb();
  try {
    const found = await new Promise<CryptoKey | undefined>(
      (resolve, reject) => {
        const get = db
          .transaction(STORE, "readonly")
          .objectStore(STORE)
          .get(KEY_ID);
        get.onsuccess = () => resolve(get.result as CryptoKey | undefined);
        get.onerror = () => reject(get.error);
      },
    );
    if (found || !create) return found;
    const made = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    await new Promise<void>((resolve, reject) => {
      const put = db
        .transaction(STORE, "readwrite")
        .objectStore(STORE)
        .put(made, KEY_ID);
      put.onsuccess = () => resolve();
      put.onerror = () => reject(put.error);
    });
    return made;
  } finally {
    db.close();
  }
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Keep the local wrap for this session's tab (`session`: `resumeName`) */
export async function saveResume(
  session: string,
  wrap: Uint8Array,
  secret: Uint8Array,
): Promise<void> {
  const key = await storageKey(true);
  if (!key) return;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new Uint8Array(secret),
    ),
  );
  sessionStorage.setItem(
    PREFIX + session,
    JSON.stringify({
      w: b64(wrap),
      s: b64(sealed),
      iv: b64(iv),
      t: Date.now(),
    }),
  );
}

/** The local wrap and its secret, when this tab was unlocked before */
export async function loadResume(
  session: string,
): Promise<{ wrap: Uint8Array; secret: Uint8Array } | undefined> {
  const raw = sessionStorage.getItem(PREFIX + session);
  if (!raw) return undefined;
  const { w, s, iv, t } = JSON.parse(raw) as {
    w: string;
    s: string;
    iv: string;
    t?: number;
  };
  // older than 12 hours (or from before the limit): unlock again
  if (!t || Date.now() - t > RESUME_FOR_MS || t > Date.now() + 60_000) {
    sessionStorage.removeItem(PREFIX + session);
    return undefined;
  }
  const key = await storageKey(false);
  if (!key) return undefined;
  const secret = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unb64(iv) },
      key,
      unb64(s),
    ),
  );
  return { wrap: unb64(w), secret };
}

export function hasResume(session: string): boolean {
  try {
    return !!sessionStorage.getItem(PREFIX + session);
  } catch {
    return false;
  }
}

/**
 * Delete the device key the secrets are sealed under (lock, idle lock,
 * sign-out): a wrap left in any tab, or in a browser's restored session on
 * disk, then opens nothing. The next unlock makes a new key.
 */
export async function forgetResumeKey(): Promise<void> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const del = db
          .transaction(STORE, "readwrite")
          .objectStore(STORE)
          .delete(KEY_ID);
        del.onsuccess = () => resolve();
        del.onerror = () => reject(del.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // storage blocked: there is no key to forget
  }
}

/** Forget it (lock, idle lock, sign-out) */
export function clearResume(session?: string) {
  try {
    if (session) sessionStorage.removeItem(PREFIX + session);
    else
      for (const name of Object.keys(sessionStorage))
        if (name.startsWith(PREFIX)) sessionStorage.removeItem(name);
  } catch {
    // storage blocked: nothing was kept
  }
}

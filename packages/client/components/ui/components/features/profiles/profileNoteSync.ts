/**
 * Private notes about people, kept with the account (`/users/<id>/note`) so
 * they are the same on every device. Notes written before the server kept
 * them live in this browser's storage; the first time a profile opens, such
 * a note moves to the account once and leaves the browser.
 *
 * A server without the notes API (an older self-hosted one) answers with an
 * error: the note then stays in this browser, as before.
 */

/** Longest note, as the server allows */
export const MAX_NOTE = 256;

type RawApi = {
  get(path: string): Promise<unknown>;
  put(path: string, body?: object): Promise<unknown>;
};

export type NoteStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Where a note was kept before the server kept notes */
export const localNoteKey = (me: string | undefined, them: string) =>
  `zrzur:note:${me}:${them}`;

export function readLocalNote(store: NoteStore | undefined, key: string) {
  try {
    return store?.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function writeLocalNote(
  store: NoteStore | undefined,
  key: string,
  text: string,
) {
  try {
    if (text.trim()) store?.setItem(key, text);
    else store?.removeItem(key);
  } catch {
    // private browsing without storage: the note lasts until the dialog closes
  }
}

function removeLocalNote(store: NoteStore | undefined, key: string) {
  try {
    store?.removeItem(key);
  } catch {
    // nothing kept, nothing to remove
  }
}

export async function saveNote(api: unknown, them: string, note: string) {
  const answer = (await (api as RawApi).put(
    `/users/${encodeURIComponent(them)}/note`,
    { note: note.slice(0, MAX_NOTE) },
  )) as { note?: string } | undefined;
  return answer?.note ?? note;
}

/**
 * The note to show for this person, with the account's note first. Returns
 * `synced: false` when the server keeps no notes (the browser's note then).
 */
export async function loadNote(
  api: unknown,
  store: NoteStore | undefined,
  me: string | undefined,
  them: string,
): Promise<{ note: string; synced: boolean }> {
  const key = localNoteKey(me, them);
  const local = readLocalNote(store, key);

  let server: string;
  try {
    const answer = (await (api as RawApi).get(
      `/users/${encodeURIComponent(them)}/note`,
    )) as { note?: string } | undefined;
    server = answer?.note ?? "";
  } catch {
    return { note: local, synced: false };
  }

  if (server) {
    // the account's note is the one: the old copy here is not needed
    if (local) removeLocalNote(store, key);
    return { note: server, synced: true };
  }

  if (local.trim()) {
    // one-time import of the note written before the server kept notes
    try {
      const saved = await saveNote(api, them, local);
      removeLocalNote(store, key);
      return { note: saved, synced: true };
    } catch {
      return { note: local, synced: false };
    }
  }

  return { note: "", synced: true };
}

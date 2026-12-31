import { ReactiveSet } from "@solid-primitives/set";

/**
 * Chats this page shows as encrypted: one with an encrypted message or a
 * group commit, or one that would be encrypted once someone unlocked sends.
 * Only ids, only in memory.
 */
export const encryptedChats = new ReactiveSet<string>();

export function markEncryptedChat(channel: string) {
  if (!encryptedChats.has(channel)) encryptedChats.add(channel);
}

const PREFIX = "zrzur-e2ee-chats:";

const lists = new WeakMap<object, KnownEncrypted>();

/** Whether `client` knows this chat to be encrypted (its group was seen) */
export function knowsEncrypted(client: object, channel: string): boolean {
  return lists.get(client)?.has(channel) ?? false;
}

/** Remove what this browser kept for an account that signed out */
export function forgetKnownOf(account: string) {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) =>
      localStorage.key(i),
    );
    for (const key of keys)
      if (key?.startsWith(PREFIX) && key.endsWith(`|${account}`))
        localStorage.removeItem(key);
  } catch {
    // storage blocked: nothing was kept
  }
}

/**
 * Chats known on this device to be encrypted (their group was seen). A chat
 * never goes back, so nothing readable is sent there again, whatever the
 * server answers later. Only ids, kept per server and account so a reload
 * still knows them; gone at sign-out.
 */
export class KnownEncrypted {
  #scope: () => string | undefined;
  #loaded: string | undefined;
  #chats = new Set<string>();
  #signedOut = false;

  /** @param scope Server and account, once known */
  constructor(client: object, scope: () => string | undefined) {
    this.#scope = scope;
    lists.set(client, this);
  }

  /** What this browser kept for the account (once per account) */
  load() {
    const scope = this.#scope();
    if (this.#signedOut || !scope || scope === this.#loaded) return;
    // marked before the account was known: they are this account's too
    if (this.#loaded) this.#chats.clear();
    this.#loaded = scope;
    const early = this.#chats.size > 0;
    for (const channel of this.#stored(scope)) {
      this.#chats.add(channel);
      markEncryptedChat(channel);
    }
    if (early) this.#save();
  }

  has(channel: string): boolean {
    this.load();
    return this.#chats.has(channel);
  }

  mark(channel: string) {
    markEncryptedChat(channel);
    this.load();
    if (this.#chats.has(channel)) return;
    this.#chats.add(channel);
    this.#save();
  }

  /**
   * Sign-out: nothing of the account stays in this browser. The client that is
   * going away still knows them, for whatever it was about to send.
   */
  forget() {
    const scope = this.#loaded ?? this.#scope();
    this.#signedOut = true;
    for (const channel of this.#chats) encryptedChats.delete(channel);
    try {
      if (scope) localStorage.removeItem(PREFIX + scope);
    } catch {
      // storage blocked: nothing was kept
    }
  }

  #stored(scope: string): string[] {
    try {
      const list: unknown = JSON.parse(
        localStorage.getItem(PREFIX + scope) ?? "[]",
      );
      return Array.isArray(list)
        ? list.filter((id): id is string => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  }

  #save() {
    if (!this.#loaded || this.#signedOut) return;
    try {
      // another tab may have learned of other chats
      const all = new Set([...this.#stored(this.#loaded), ...this.#chats]);
      localStorage.setItem(PREFIX + this.#loaded, JSON.stringify([...all]));
    } catch {
      // storage blocked or full: known in this page only
    }
  }
}

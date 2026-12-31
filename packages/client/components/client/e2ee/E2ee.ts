/**
 * End-to-end encryption of direct messages and private groups (0023).
 *
 * One `E2ee` per signed-in client. It runs the encryption Worker, follows
 * every chat's MLS group through the server's delivery service, and is the
 * SDK's message codec while it is unlocked: messages sent in an encrypted
 * chat leave as ciphertext, and encrypted messages are read here.
 *
 * Where the keys are: only in the Worker, in memory. The server keeps the
 * bundle key wrapped (by a passkey's PRF or by the 12 recovery words) and
 * every locked blob. Locking, signing out, closing the tab or 30 minutes
 * without use ends the Worker, and the keys with it.
 *
 * What this protects: a stolen or copied browser profile, a stolen
 * database, the server itself. What it cannot: code running in this page
 * while it is unlocked (a malicious extension), and who talks to whom.
 */
import { type Accessor, type Setter, createSignal } from "solid-js";

import { ApiError } from "@zrzur/sdk";
import type {
  Channel,
  Client,
  E2eeEvent,
  Message,
  MessageCodec,
} from "@zrzur/sdk/solid";

import { fromBase64, fromBase64Url, toBase64, toBase64Url } from "./base64";
import { newDeviceId } from "./deviceId";
import { guardApi, hasExtras } from "./door";
import { KeyWorker } from "./keyWorker";
import { createPasskey, passkeySecret } from "./passkey";
import { KnownEncrypted, encryptedChats, markEncryptedChat } from "./registry";
import {
  RESUME_ID,
  clearResume,
  forgetResumeKey,
  hasResume,
  loadResume,
  resumeName,
  saveResume,
} from "./resume";
import { E2eeSendError } from "./sendError";

export { E2eeSendError } from "./sendError";

/** Where encryption stands on this device */
export type E2eeStatus =
  /** The server has encryption off */
  | "unavailable"
  /** Checking */
  | "loading"
  /** This account has not switched it on */
  | "off"
  /** Switched on, keys not unlocked on this device */
  | "locked"
  /** Being unlocked */
  | "unlocking"
  /** Unlocked: encrypted chats work here */
  | "unlocked"
  /** Unlocked in another tab of this browser */
  | "elsewhere";

type Wrap = {
  kind: "passkey" | "recovery";
  credential_id?: string;
  data: string;
};

/** KeyPackages kept waiting on the server for this device */
const KEY_PACKAGES = 20;
/** How long an unlocked device waits without use before it locks */
export const IDLE_LOCK_MS = 30 * 60 * 1000;
/** How often a chat's members are compared with the people in it */
const SYNC_EVERY_MS = 30 * 1000;
/** Plaintext format inside the ciphertext */
const FORMAT = 1;

/** The key of an encrypted call (0029) at one epoch of the chat */
export type CallKey = { key: CryptoKey; epoch: number };

function isApiError(error: unknown, type: string) {
  return error instanceof ApiError && error.type === type;
}

export class E2ee implements MessageCodec {
  readonly status: Accessor<E2eeStatus>;
  #setStatus: Setter<E2eeStatus>;

  #client: Client;
  /** Chats whose group was seen: nothing readable goes there again */
  #known: KnownEncrypted;
  #worker: KeyWorker | undefined;
  /** Serialises every MLS step: one at a time, in order */
  #queue: Promise<unknown> = Promise.resolve();
  #stateVersion = 0;
  /** Set once the device is opened or made */
  #deviceId: string | undefined;
  #saveTimer: ReturnType<typeof setTimeout> | undefined;
  #idleTimer: ReturnType<typeof setTimeout> | undefined;
  /** Unlocking from this tab's local wrap (no new wrap is made then) */
  #resumed = false;
  #releaseLock: (() => void) | undefined;
  #lastSync = new Map<string, number>();
  /** Chats checked while locked: whether everyone in them can encrypt */
  #encryptable = new Map<string, { at: number; yes: boolean }>();
  /** Ciphertext this device sent → its text (it cannot decrypt its own) */
  #outgoing = new Map<string, string>();
  #pending = new Set<Message>();
  #decodeTimer: ReturnType<typeof setTimeout> | undefined;
  #archiveQueue = new Map<string, string>();
  #archiveTimer: ReturnType<typeof setTimeout> | undefined;
  #unsubscribe: (() => void)[] = [];
  /** Calls in progress (0029): the epoch whose key they use, and who to tell */
  #callWatch = new Map<
    string,
    { epoch: number; listeners: Set<(key: CallKey) => void> }
  >();
  /** Recovery words of a setup in progress, until it is finished */
  #setup:
    | { words: string; recoveryWrap: Uint8Array; passkeys: Wrap[] }
    | undefined;

  constructor(client: Client) {
    this.#client = client;
    const [status, setStatus] = createSignal<E2eeStatus>("loading");
    this.status = status;
    this.#setStatus = setStatus;
    this.encode = this.encode.bind(this);
    this.encodeEdit = this.encodeEdit.bind(this);
    this.decode = this.decode.bind(this);
    this.sent = this.sent.bind(this);
    this.#known = new KnownEncrypted(client, () =>
      client.user ? `${client.options.baseURL}|${client.user.id}` : undefined,
    );
    // from the first moment, whether or not encryption is on or answers:
    // it keeps readable text out of a chat known to be encrypted
    client.messageCodec = this;
    guardApi(client.api, (channel) => this.#known.has(channel));
  }

  get #account() {
    return this.#client.user!.id;
  }

  get #session() {
    return this.#client.sessionId!;
  }

  /** Whose "stay unlocked" this is: one server's session of one account */
  get #resumeName() {
    return resumeName(
      this.#client.options.baseURL,
      this.#account,
      this.#session,
    );
  }

  /**
   * This device's id, as others see it: a random id it chose, or the
   * session id for a device made before those
   */
  get #device() {
    return this.#deviceId ?? this.#session;
  }

  /** Whether the server offers encryption */
  static available(client: Client): boolean {
    const flag = (
      client.configuration?.features as
        | { e2ee?: boolean | { enabled?: boolean } }
        | undefined
    )?.e2ee;
    return (
      flag === true || (typeof flag === "object" && flag?.enabled === true)
    );
  }

  /** Find out whether this account switched encryption on */
  async refresh(): Promise<void> {
    if (this.status() === "unlocked") return;
    this.#known.load();
    if (!E2ee.available(this.#client))
      return void this.#setStatus("unavailable");
    // a reload of a tab that was unlocked: open at once from its local
    // wrap, without waiting for the bundle check (owner, 2026-12-11: the
    // messages showed locked for a moment first)
    if (hasResume(this.#resumeName)) {
      if (await this.#resume()) return;
    }
    try {
      await this.#client.api.get("/e2ee/bundle" as never);
      this.#setStatus("locked");
    } catch (error) {
      this.#setStatus(
        error instanceof ApiError && error.status === 404 ? "off" : "locked",
      );
    }
  }

  // ---------------------------------------------------------------- set up

  async #startWorker(): Promise<KeyWorker> {
    this.#worker?.end();
    const worker = new KeyWorker();
    await worker.call("start", { account: this.#account });
    this.#deviceId = undefined;
    this.#worker = worker;
    return worker;
  }

  /**
   * Switching encryption on, step 1: new keys and the 12 recovery words to
   * show once. Nothing reaches the server before `finishSetup`.
   */
  async beginSetup(): Promise<string> {
    const worker = await this.#startWorker();
    const { words, recoveryWrap } = await worker.call("create");
    this.#setup = { words, recoveryWrap, passkeys: [] };
    return words;
  }

  /** The words of the setup in progress (to check some of them) */
  setupWords(): string[] {
    return this.#setup?.words.split(" ") ?? [];
  }

  /**
   * Add a passkey (during setup, or once unlocked)
   * @returns false when the passkey made cannot unlock (no PRF)
   */
  async addPasskey(name: string): Promise<boolean> {
    const worker = this.#worker;
    if (!worker) throw new E2eeSendError("locked");
    const secret = await createPasskey({ id: this.#account, name });
    if (!secret) return false;
    const data = await worker.call("wrapPasskey", secret);
    const wrap: Wrap = {
      kind: "passkey",
      credential_id: toBase64Url(secret.credentialId),
      data: toBase64(data),
    };
    secret.prf.fill(0);
    if (this.#setup) {
      this.#setup.passkeys.push(wrap);
      return true;
    }
    // once set up, the wraps change only with a confirmed identity
    const bundle = await this.#fetchBundle();
    await this.#saveWraps([
      ...bundle.filter((w) => w.kind === "passkey"),
      wrap,
      ...bundle.filter((w) => w.kind === "recovery"),
    ]);
    return true;
  }

  /** New recovery words (the old ones stop working) */
  async renewWords(): Promise<string> {
    const worker = this.#worker;
    if (!worker || this.status() !== "unlocked")
      throw new E2eeSendError("locked");
    const { words, recoveryWrap } = await worker.call("newRecoveryWrap");
    const bundle = await this.#fetchBundle();
    await this.#saveWraps([
      ...bundle.filter((w) => w.kind === "passkey"),
      { kind: "recovery", data: toBase64(recoveryWrap) },
    ]);
    return words;
  }

  /** Remove a passkey's wrap (it no longer unlocks) */
  async removePasskey(credentialId: string): Promise<void> {
    const bundle = await this.#fetchBundle();
    await this.#saveWraps(
      bundle.filter((w) => w.credential_id !== credentialId),
    );
  }

  /** Passkeys that unlock, by credential id */
  async passkeys(): Promise<string[]> {
    return (await this.#fetchBundle())
      .filter((w) => w.kind === "passkey")
      .map((w) => w.credential_id!);
  }

  /**
   * Switching encryption on, last step: the words were written down.
   * `startOver`: the words and passkeys were lost. New keys replace the old
   * ones (after confirming who you are); messages locked with the old keys
   * stay unreadable, the chats go on with this session as a new device.
   */
  async finishSetup(startOver = false): Promise<void> {
    const setup = this.#setup;
    const worker = this.#worker;
    if (!setup || !worker) throw new E2eeSendError("not_ready");
    if (startOver && !(await this.#holdTabLock())) {
      this.#setStatus("elsewhere");
      throw new E2eeSendError("not_ready");
    }
    await this.#saveWraps([
      ...setup.passkeys,
      { kind: "recovery", data: toBase64(setup.recoveryWrap) },
    ]);
    this.#setup = undefined;
    // this session's device from before (state, KeyPackages, Welcomes under
    // the old keys) goes: it becomes a new device
    if (startOver) await this.#dropDevice();
    await this.#newDevice();
    await this.#afterUnlock();
  }

  /** Give up a setup in progress */
  cancelSetup() {
    if (!this.#setup) return;
    this.#setup = undefined;
    this.#worker?.end();
    this.#worker = undefined;
  }

  async #fetchBundle(): Promise<Wrap[]> {
    const bundle = (await this.#client.api.get("/e2ee/bundle" as never)) as {
      wraps: Wrap[];
    };
    return bundle.wraps;
  }

  /**
   * Save the wraps. Always after the person confirms who they are
   * (password or two-factor), the first time too: a stolen session alone
   * can't set the keys that unlock the account's messages.
   */
  async #saveWraps(wraps: Wrap[]) {
    const ticket = await this.confirmIdentity?.();
    if (!ticket) throw new Error("cancelled");
    const headers = { "X-MFA-Ticket": ticket };
    await this.#client.api.put(
      "/e2ee/bundle" as never,
      { wraps } as never,
      {
        headers,
      } as never,
    );
  }

  /** Forget this session's device on the server (after a start-over) */
  async #dropDevice() {
    await this.#client.api.delete("/e2ee/devices/@me" as never);
    this.#stateVersion = 0;
  }

  /**
   * This session becomes a device, under a random id: others never see
   * the session id
   */
  async #newDevice() {
    const device = newDeviceId();
    await this.#w().call("newDevice", { device });
    this.#deviceId = device;
    await this.#saveState(0);
  }

  /** Asks the person to confirm who they are; returns an MFA ticket token */
  confirmIdentity?: () => Promise<string | undefined>;

  // ---------------------------------------------------------------- unlock

  /** Unlock with one of this account's passkeys */
  async unlockWithPasskey(): Promise<boolean> {
    return this.#unlock(async (worker) => {
      const wraps = (await this.#fetchBundle()).filter(
        (w) => w.kind === "passkey",
      );
      if (!wraps.length) return false;
      const secret = await passkeySecret(
        wraps.map((w) => fromBase64Url(w.credential_id!)),
      );
      if (!secret) return false;
      const id = toBase64Url(secret.credentialId);
      const wrap = wraps.find((w) => w.credential_id === id);
      if (!wrap) return false;
      try {
        await worker.call("unlockPasskey", {
          ...secret,
          wrap: fromBase64(wrap.data),
        });
      } finally {
        secret.prf.fill(0);
      }
      return true;
    });
  }

  /** Unlock with the 12 recovery words */
  async unlockWithWords(words: string): Promise<boolean> {
    return this.#unlock(async (worker) => {
      if (!(await worker.call("wordsValid", { words }))) return false;
      const wrap = (await this.#fetchBundle()).find(
        (w) => w.kind === "recovery",
      );
      if (!wrap) return false;
      await worker.call("unlockWords", { words, wrap: fromBase64(wrap.data) });
      return true;
    });
  }

  /** Unlock again after a reload of this tab, from its local wrap */
  async #resume(): Promise<boolean> {
    const session = this.#resumeName;
    try {
      const kept = await loadResume(session);
      if (!kept) return false;
      this.#resumed = true;
      const ok = await this.#unlock(async (worker) => {
        try {
          await worker.call("unlockPasskey", {
            credentialId: RESUME_ID,
            prf: kept.secret,
            wrap: kept.wrap,
          });
        } finally {
          kept.secret.fill(0);
        }
        return true;
      });
      if (!ok) clearResume(session);
      return ok;
    } catch {
      // the wrap no longer opens (new keys, cleared storage): ask as usual
      clearResume(session);
      if (this.status() === "unlocking") this.#setStatus("locked");
      return false;
    } finally {
      this.#resumed = false;
    }
  }

  /** After an unlock: a local wrap, so a reload of this tab stays unlocked */
  async #keepForReload() {
    const worker = this.#worker;
    if (!worker || this.#resumed) return;
    const secret = crypto.getRandomValues(new Uint8Array(32));
    try {
      const wrap = await worker.call("wrapPasskey", {
        credentialId: RESUME_ID,
        prf: secret,
      });
      await saveResume(this.#resumeName, wrap, secret);
    } catch {
      // nothing kept: the next reload asks again
    } finally {
      secret.fill(0);
    }
  }

  /** Whether words are 12 valid recovery words (typo check), before unlocking */
  async wordsValid(words: string): Promise<boolean> {
    const worker = this.#worker ?? (await this.#startWorker());
    return worker.call("wordsValid", { words });
  }

  async #unlock(
    open: (worker: KeyWorker) => Promise<boolean>,
  ): Promise<boolean> {
    if (this.status() === "unlocked") return true;
    if (!(await this.#holdTabLock())) {
      this.#setStatus("elsewhere");
      return false;
    }
    const before = this.status();
    this.#setStatus("unlocking");
    // the device's saved state comes while the Worker starts and opens
    const state = this.#client.api.get(
      "/e2ee/devices/@me/state" as never,
    ) as Promise<{ state?: string; version: number; device?: string }>;
    state.catch(() => undefined);
    try {
      const worker = await this.#startWorker();
      if (!(await open(worker))) {
        this.#endWorker();
        this.#setStatus(before === "unlocking" ? "locked" : before);
        return false;
      }
      const saved = await state;
      let opened = false;
      if (saved.state) {
        try {
          const device = saved.device ?? this.#session;
          await worker.call("openDevice", {
            locked: fromBase64(saved.state),
            device,
          });
          this.#deviceId = device;
          this.#stateVersion = saved.version;
          opened = true;
        } catch {
          // locked with keys from before a start-over: this session becomes
          // a new device and joins its chats again
          await this.#dropDevice();
        }
      }
      if (!opened) {
        // this session's first unlock: it becomes a device
        await this.#newDevice();
      }
      await this.#afterUnlock();
      return true;
    } catch (error) {
      this.#endWorker();
      this.#setStatus("locked");
      throw error;
    }
  }

  /** One tab per session holds the keys: two would fight over its state */
  async #holdTabLock(): Promise<boolean> {
    if (this.#releaseLock) return true;
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    if (!locks) return true;
    return new Promise((resolve) => {
      void locks.request(
        `zrzur-e2ee-${this.#session}`,
        { ifAvailable: true },
        (lock) => {
          if (!lock) {
            resolve(false);
            return;
          }
          resolve(true);
          return new Promise<void>((release) => (this.#releaseLock = release));
        },
      );
    });
  }

  async #afterUnlock() {
    this.#setStatus("unlocked");
    void this.#keepForReload();
    this.#listen();
    this.#touch();
    // what loaded while locked is read now, before the slower upkeep
    const readLoaded = () => {
      for (const message of this.#client.messages.toList()) {
        if (message.e2ee && message.e2eeState !== "ok") this.decode(message);
      }
    };
    readLoaded();
    await this.#run(async () => {
      await this.#acceptWelcomes();
      await this.#topUpKeyPackages();
    });
    // and what a new chat's welcome opened
    readLoaded();
  }

  /**
   * Lock: the Worker ends and every key with it. Decrypted text leaves the
   * page; it comes back after the next unlock.
   */
  lock() {
    // a lock (by hand, idle or sign-out) also ends staying unlocked on reload
    clearResume(
      this.#client.user && this.#client.sessionId
        ? this.#resumeName
        : undefined,
    );
    void forgetResumeKey();
    if (this.status() !== "unlocked" && !this.#worker) return;
    clearTimeout(this.#saveTimer);
    void this.#flushArchive();
    this.#endWorker();
    for (const message of this.#client.messages.toList()) {
      if (message.e2ee) {
        this.#client.messages.updateUnderlyingObject(message.id, {
          content: undefined,
          e2eeState: "pending",
        });
      }
    }
    this.#outgoing.clear();
    this.#setStatus(E2ee.available(this.#client) ? "locked" : "unavailable");
  }

  #endWorker() {
    this.#worker?.end();
    this.#worker = undefined;
    for (const stop of this.#unsubscribe) stop();
    this.#unsubscribe = [];
    clearTimeout(this.#idleTimer);
    this.#releaseLock?.();
    this.#releaseLock = undefined;
    this.#lastSync.clear();
  }

  /** Someone used the app: the idle lock starts again */
  #touch = () => {
    clearTimeout(this.#idleTimer);
    if (this.status() === "unlocked")
      this.#idleTimer = setTimeout(() => {
        // an encrypted call is use: it needs the keys for every new epoch
        if (this.#callWatch.size) this.#touch();
        else this.lock();
      }, IDLE_LOCK_MS);
  };

  #listen() {
    const onEvent = (event: E2eeEvent) => {
      if (event.type === "E2eeWelcome") {
        if (event.device !== this.#device) return;
        void this.#run(() => this.#acceptWelcomes()).then(() =>
          this.#retryChannel(event.channel),
        );
      } else if (event.type === "E2eeCommit") {
        this.#known.mark(event.channel);
        if (event.device === this.#device) return;
        void this.#run(() => this.#catchUp(event.channel)).catch(
          () => undefined,
        );
      }
    };
    const onMembers = (channel: Channel) => {
      this.#lastSync.delete(channel.id);
      // in a call here: the group follows the chat now, so the call key
      // changes with it (0029); whoever left no longer gets the new key, and
      // whoever joined cannot read what was said before. Several people in
      // the call may try at once: the server takes one commit, the rest catch
      // up and find nothing left to do.
      if (this.#callWatch.has(channel.id))
        void this.#run(() =>
          this.#syncMembers(channel.id, [...channel.recipientIds], true),
        ).catch(() => undefined);
    };
    this.#client.on("e2eeEvent", onEvent);
    this.#client.on("channelGroupJoin", onMembers);
    this.#client.on("channelGroupLeave", onMembers);
    const activity = () => this.#touch();
    window.addEventListener("pointerdown", activity, { passive: true });
    window.addEventListener("keydown", activity, { passive: true });
    this.#unsubscribe.push(
      () => this.#client.removeListener("e2eeEvent", onEvent),
      () => this.#client.removeListener("channelGroupJoin", onMembers),
      () => this.#client.removeListener("channelGroupLeave", onMembers),
      () => window.removeEventListener("pointerdown", activity),
      () => window.removeEventListener("keydown", activity),
    );
  }

  // ----------------------------------------------------------- the device

  #run<T>(step: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(step, step);
    this.#queue = next.catch(() => undefined);
    // a step may have moved a chat to a new epoch: a call in it changes key
    if (this.#callWatch.size)
      void this.#queue.then(() => this.#checkCallKeys());
    return next;
  }

  #w(): KeyWorker {
    if (!this.#worker) throw new E2eeSendError("locked");
    return this.#worker;
  }

  /** Save the device's locked state; `version` 0 makes the session a device */
  async #saveState(version = this.#stateVersion) {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = undefined;
    const locked = await this.#w().call("lockDevice");
    const saved = (await this.#client.api.put(
      "/e2ee/devices/@me/state" as never,
      {
        state: toBase64(locked),
        if_version: version,
        // the first save names the device's id
        ...(version === 0 ? { device: this.#device } : {}),
      } as never,
    )) as { version: number; device?: string };
    this.#stateVersion = saved.version;
  }

  /** Save soon (after reading: nothing is lost if it waits a moment) */
  #saveSoon() {
    if (this.#saveTimer) return;
    this.#saveTimer = setTimeout(() => {
      this.#saveTimer = undefined;
      void this.#run(() => this.#saveState()).catch(() => undefined);
    }, 2000);
  }

  async #topUpKeyPackages() {
    const fresh = await this.#w().call("keyPackages", { count: 1 });
    // a KeyPackage's private key must be saved before anyone can claim it
    await this.#saveState();
    const { count, last_resort } = (await this.#client.api.post(
      "/e2ee/devices/@me/key_packages" as never,
      { key_packages: fresh.map(toBase64) } as never,
    )) as { count: number; last_resort?: boolean };
    if (!last_resort) {
      // kept by the server for when every other one is taken: the device
      // can always be added to a chat
      const last = await this.#w().call("lastResortKeyPackage");
      await this.#saveState();
      await this.#client.api.post(
        "/e2ee/devices/@me/key_packages" as never,
        { last_resort: toBase64(last) } as never,
      );
    }
    if (count >= KEY_PACKAGES) return;
    const more = await this.#w().call("keyPackages", {
      count: KEY_PACKAGES - count,
    });
    await this.#saveState();
    await this.#client.api.post(
      "/e2ee/devices/@me/key_packages" as never,
      { key_packages: more.map(toBase64) } as never,
    );
  }

  /** Join every chat a Welcome waits for */
  async #acceptWelcomes() {
    const welcomes = (await this.#client.api.get(
      "/e2ee/welcomes" as never,
    )) as {
      id: string;
      channel: string;
      data: string;
    }[];
    if (!welcomes.length) return;
    for (const welcome of welcomes) {
      try {
        const group = await this.#w().call("join", {
          // one for another chat, or for one this device is in, is refused
          group: welcome.channel,
          welcome: fromBase64(welcome.data),
        });
        this.#known.mark(group);
      } catch {
        // not for this device's KeyPackages any more: it joins from outside
      }
    }
    await this.#saveState();
    for (const welcome of welcomes) {
      await this.#client.api
        .delete(`/e2ee/welcomes/${welcome.id}` as never)
        .catch(() => undefined);
    }
    await this.#topUpKeyPackages();
  }

  /** Apply the commits this device missed; join again if it fell behind */
  async #catchUp(channel: string) {
    const worker = this.#w();
    if (!(await worker.call("hasGroup", { group: channel }))) return;
    const local = await worker.call("epoch", { group: channel });
    const answer = (await this.#client.api.get(
      `/channels/${channel}/e2ee/commits` as never,
      { from: local } as never,
    )) as {
      epoch: number;
      commits: { epoch: number; device: string; data: string }[];
    };
    if (answer.epoch === local) return;
    try {
      let at = local;
      for (const commit of answer.commits) {
        if (commit.epoch < at) continue;
        if (commit.epoch > at || commit.device === this.#device)
          throw new Error("behind");
        const result = await worker.call("read", {
          group: channel,
          message: fromBase64(commit.data),
        });
        if (result.kind === "removed") {
          await this.#saveState();
          return;
        }
        at += 1;
      }
      if (at !== answer.epoch) throw new Error("behind");
      await this.#saveState();
    } catch {
      // commits pruned, or one this device made but never saved: rejoin
      await worker.call("forget", { group: channel });
      await this.#joinFromOutside(channel);
    }
  }

  /** Join a chat by itself from its GroupInfo (a new session of this person) */
  async #joinFromOutside(channel: string): Promise<boolean> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const info = (await this.#client.api.get(
        `/channels/${channel}/e2ee/group_info` as never,
      )) as { epoch: number; group_info?: string };
      if (!info.group_info) return false;
      const joined = await this.#w().call("joinExternal", {
        group: channel,
        groupInfo: fromBase64(info.group_info),
      });
      try {
        await this.#client.api.post(
          `/channels/${channel}/e2ee/commit` as never,
          {
            epoch: info.epoch,
            commit: toBase64(joined.commit),
            welcomes: [],
            group_info: joined.groupInfo && toBase64(joined.groupInfo),
          } as never,
        );
      } catch (error) {
        await this.#w().call("discard", { group: channel });
        if (isApiError(error, "E2eeConflict")) continue;
        throw error;
      }
      await this.#w().call("confirm", { group: channel });
      await this.#saveState();
      this.#known.mark(channel);
      // a leaf of this session from before (its keys lost) goes at the next sync
      this.#lastSync.delete(channel);
      return true;
    }
    return false;
  }

  /**
   * Make sure this device can send encrypted in this chat.
   * @returns false when the chat cannot be encrypted (someone in it has not
   *   switched encryption on, and no group exists yet)
   */
  async #prepare(channel: Channel): Promise<boolean> {
    const worker = this.#w();
    const id = channel.id;
    const people = [...channel.recipientIds];
    if (await worker.call("hasGroup", { group: id })) {
      await this.#catchUp(id);
    }
    if (!(await worker.call("hasGroup", { group: id }))) {
      await this.#acceptWelcomes();
    }
    if (!(await worker.call("hasGroup", { group: id }))) {
      const info = (await this.#client.api.get(
        `/channels/${id}/e2ee/group_info` as never,
      )) as { epoch: number; group_info?: string };
      if (info.epoch > 0) {
        this.#known.mark(id);
        if (
          !(await this.#welcomedSince(id)) &&
          !(await this.#joinFromOutside(id))
        )
          throw new E2eeSendError("not_ready");
      } else {
        // a new group only when everyone in the chat can read it
        const dry = (await this.#client.api.post(
          "/e2ee/key_packages/claim" as never,
          { users: people, dry_run: true } as never,
        )) as { devices: { user: string }[] };
        const ready = new Set(dry.devices.map((d) => d.user));
        if (people.some((person) => !ready.has(person))) {
          // the server says this chat has no group: not where one was seen
          if (this.#known.has(id)) throw new E2eeSendError("not_ready");
          return false;
        }
        await worker.call("createGroup", { group: id });
        this.#lastSync.delete(id);
      }
    }
    await this.#syncMembers(id, people);
    return true;
  }

  /**
   * Make the group's members the chat's people's devices: add new sessions,
   * remove signed-out ones and people who left
   */
  async #syncMembers(id: string, people: string[], force = false) {
    const last = this.#lastSync.get(id);
    if (!force && last && Date.now() - last < SYNC_EVERY_MS) return;
    const worker = this.#w();
    for (let attempt = 0; attempt < 4; attempt++) {
      const members = await worker.call("members", { group: id });
      const me = `${this.#account}:${this.#device}`;
      const have = members.map((member) => member.split(":")[1] ?? "");
      const claim = (await this.#client.api.post(
        "/e2ee/key_packages/claim" as never,
        { users: people, have } as never,
      )) as {
        key_packages: { user: string; device: string; data: string }[];
        devices: { user: string; device: string }[];
      };
      const current = new Set(
        claim.devices.map((d) => `${d.user}:${d.device}`),
      );
      const remove = members.filter(
        (member) =>
          member !== me &&
          (!current.has(member) || !people.includes(member.split(":")[0])),
      );
      // this session twice: the other leaf is from before a start-over and
      // can read nothing; the core removes every leaf with this identity but
      // its own
      if (members.filter((member) => member === me).length > 1) remove.push(me);
      const epoch = await worker.call("epoch", { group: id });
      if (!claim.key_packages.length && !remove.length) {
        if (epoch === 0) return; // alone in a new group: nothing to send yet
        this.#lastSync.set(id, Date.now());
        return;
      }
      const { commit, welcome, groupInfo } = await worker.call("change", {
        group: id,
        keyPackages: claim.key_packages.map((kp) => fromBase64(kp.data)),
        remove,
      });
      try {
        await this.#client.api.post(
          `/channels/${id}/e2ee/commit` as never,
          {
            epoch,
            commit: toBase64(commit),
            welcomes: welcome
              ? claim.key_packages.map((kp) => ({
                  device: kp.device,
                  data: toBase64(welcome),
                }))
              : [],
            // lets a new session of someone in the chat join by itself
            group_info: groupInfo && toBase64(groupInfo),
          } as never,
        );
      } catch (error) {
        await worker.call("discard", { group: id });
        if (!isApiError(error, "E2eeConflict")) throw error;
        // someone else moved the group first: catch up and try again
        if (await worker.call("hasGroup", { group: id }))
          await this.#catchUp(id);
        else {
          await this.#acceptWelcomes();
          if (
            !(await worker.call("hasGroup", { group: id })) &&
            !(await this.#joinFromOutside(id))
          )
            throw new E2eeSendError("not_ready");
        }
        continue;
      }
      await worker.call("confirm", { group: id });
      await this.#saveState();
      this.#known.mark(id);
      this.#lastSync.set(id, Date.now());
      return;
    }
    throw new E2eeSendError("not_ready");
  }

  // ------------------------------------------------------------ the codec

  async encode(channel: Channel, data: Parameters<MessageCodec["encode"]>[1]) {
    if (this.status() !== "unlocked") {
      // never readable text where the chat is encrypted: known here, or
      // (where this account uses encryption) as the server says
      if (
        this.#known.has(channel.id) ||
        (!["off", "unavailable"].includes(this.status()) &&
          (await this.#chatEncryptable(channel)))
      ) {
        throw new E2eeSendError("locked");
      }
      return { data };
    }
    this.#touch();
    const text = data.content ?? "";
    const result = await this.#run(async () => {
      if (!(await this.#prepare(channel))) return undefined;
      if (data.attachments?.length) throw new E2eeSendError("files");
      // a poll, a sticker or an invite would travel readable beside the text
      if (hasExtras(data)) throw new E2eeSendError("text_only");
      const ciphertext = await this.#w().call("encrypt", {
        group: channel.id,
        text: JSON.stringify({ v: FORMAT, c: text }),
      });
      const epoch = await this.#w().call("epoch", { group: channel.id });
      // saved before it leaves: a reload never reuses a message key
      await this.#saveState();
      return { ciphertext: toBase64(ciphertext), epoch };
    });
    if (!result) return { data };
    this.#outgoing.set(result.ciphertext, text);
    const { content: _content, ...rest } = data;
    return {
      data: {
        ...rest,
        e2ee: {
          epoch: result.epoch,
          device: this.#device,
          data: result.ciphertext,
        },
      },
      text,
    };
  }

  async encodeEdit(
    message: Message,
    data: Parameters<MessageCodec["encodeEdit"]>[1],
  ) {
    if (this.status() !== "unlocked") throw new E2eeSendError("locked");
    const channel = message.channel;
    if (!channel) throw new E2eeSendError("not_ready");
    const text = data.content ?? "";
    const result = await this.#run(async () => {
      if (!(await this.#prepare(channel))) throw new E2eeSendError("not_ready");
      const ciphertext = await this.#w().call("encrypt", {
        group: channel.id,
        text: JSON.stringify({ v: FORMAT, c: text }),
      });
      const epoch = await this.#w().call("epoch", { group: channel.id });
      await this.#saveState();
      return { ciphertext: toBase64(ciphertext), epoch };
    });
    this.#outgoing.set(result.ciphertext, text);
    return {
      e2ee: {
        epoch: result.epoch,
        device: this.#device,
        data: result.ciphertext,
      },
    };
  }

  sent(message: Message, text: string) {
    this.#known.mark(message.channelId);
    this.#archive(message.id, text);
  }

  decode(message: Message) {
    this.#known.mark(message.channelId);
    const known = message.e2ee && this.#outgoing.get(message.e2ee.data);
    if (known !== undefined) {
      message.setDecrypted(known);
      return;
    }
    if (this.status() !== "unlocked") return;
    this.#pending.add(message);
    if (this.#decodeTimer) return;
    this.#decodeTimer = setTimeout(() => {
      this.#decodeTimer = undefined;
      void this.#decodeWaiting();
    }, 30);
  }

  async #decodeWaiting() {
    const batch = [...this.#pending];
    this.#pending.clear();
    if (!batch.length || !this.#worker) return;

    // 1. the archive: messages this person already read (or sent)
    const rest: Message[] = [];
    for (let i = 0; i < batch.length; i += 100) {
      const chunk = batch.slice(i, i + 100);
      let entries: { message: string; data: string }[] = [];
      try {
        entries = (
          (await this.#client.api.post(
            "/e2ee/archive/fetch" as never,
            { messages: chunk.map((m) => m.id) } as never,
          )) as { entries: { message: string; data: string }[] }
        ).entries;
      } catch {
        // read them from the group instead
      }
      const found = new Map(entries.map((e) => [e.message, e.data]));
      for (const message of chunk) {
        const data = found.get(message.id);
        if (data === undefined) {
          rest.push(message);
          continue;
        }
        try {
          const text = await this.#w().call("archiveOpen", {
            message: message.id,
            data: fromBase64(data),
          });
          message.setDecrypted(text);
        } catch {
          rest.push(message);
        }
      }
    }

    // 2. the group, oldest first
    rest.sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const message of rest) {
      await this.#run(() => this.#decryptOne(message)).catch(() =>
        message.setDecrypted(undefined),
      );
    }
    if (rest.length) this.#saveSoon();
  }

  async #decryptOne(message: Message) {
    const e2ee = message.e2ee;
    if (!e2ee || !this.#worker) return;
    const worker = this.#w();
    const group = message.channelId;
    if (e2ee.device === this.#device) {
      // this device's own message, not in the archive: it cannot be read
      // back (MLS does not decrypt its own messages)
      return message.setDecrypted(undefined);
    }
    if (!(await worker.call("hasGroup", { group })))
      await this.#acceptWelcomes();
    if (!(await worker.call("hasGroup", { group }))) {
      // not in this chat's group yet (a new session, or after starting
      // again): join now, so the messages after this one can be read
      await this.#joinFromOutside(group).catch(() => false);
      return message.setDecrypted(undefined);
    }
    if (e2ee.epoch > (await worker.call("epoch", { group })))
      await this.#catchUp(group);
    const result = await worker.call("read", {
      group,
      message: fromBase64(e2ee.data),
    });
    if (result.kind !== "text" || result.text === undefined) {
      return message.setDecrypted(undefined);
    }
    // the signature says which device wrote it: it must be the author's
    if (result.sender?.split(":")[0] !== message.authorId) {
      return message.setDecrypted(undefined);
    }
    let text: string | undefined;
    try {
      const body = JSON.parse(result.text) as { v?: number; c?: unknown };
      text = typeof body.c === "string" ? body.c : undefined;
    } catch {
      text = undefined;
    }
    message.setDecrypted(text);
    if (text !== undefined) this.#archive(message.id, text);
  }

  /** Try again the messages of a chat this device just joined */
  #retryChannel(channel: string) {
    for (const message of this.#client.messages.toList()) {
      if (
        message.channelId === channel &&
        message.e2ee &&
        message.e2eeState === "failed"
      ) {
        this.#client.messages.updateUnderlyingObject(
          message.id,
          "e2eeState",
          "pending",
        );
        this.decode(message);
      }
    }
  }

  #archive(message: string, text: string) {
    this.#archiveQueue.set(message, text);
    this.#archiveTimer ??= setTimeout(() => {
      this.#archiveTimer = undefined;
      void this.#flushArchive();
    }, 1000);
  }

  async #flushArchive() {
    clearTimeout(this.#archiveTimer);
    this.#archiveTimer = undefined;
    const waiting = [...this.#archiveQueue];
    this.#archiveQueue.clear();
    const worker = this.#worker;
    if (!worker || !waiting.length) return;
    for (let i = 0; i < waiting.length; i += 100) {
      const entries = [];
      for (const [message, text] of waiting.slice(i, i + 100)) {
        const data = await worker.call("archiveLock", { message, text });
        entries.push({ message, data: toBase64(data) });
      }
      await this.#client.api
        .put("/e2ee/archive" as never, { entries } as never)
        .catch(() => undefined);
    }
  }

  /** A number both people of a chat compare to see nobody is in between */
  async safetyCode(channel: string): Promise<string | undefined> {
    if (!this.#worker) return undefined;
    if (!(await this.#worker.call("hasGroup", { group: channel })))
      return undefined;
    const code = await this.#worker.call("safetyCode", { group: channel });
    // 12 groups of 5 digits from the first 30 bytes
    const digits: string[] = [];
    for (let i = 0; i + 2 < 30; i += 2.5) {
      const at = Math.floor(i);
      const value =
        ((code[at] << 16) | (code[at + 1] << 8) | code[at + 2]) % 100000;
      digits.push(value.toString().padStart(5, "0"));
    }
    return digits.slice(0, 12).join(" ");
  }

  /**
   * Whether a chat is encrypted, or would be once someone unlocked sends:
   * its group exists, or everyone in it switched encryption on
   */
  async #chatEncryptable(channel: Channel): Promise<boolean> {
    if (encryptedChats.has(channel.id)) return true;
    const known = this.#encryptable.get(channel.id);
    if (known && Date.now() - known.at < 60_000) return known.yes;
    let yes = false;
    try {
      const info = (await this.#client.api.get(
        `/channels/${channel.id}/e2ee/group_info` as never,
      )) as { epoch: number };
      if (info.epoch > 0) {
        yes = true;
        this.#known.mark(channel.id);
      } else {
        const people = [...channel.recipientIds];
        const dry = (await this.#client.api.post(
          "/e2ee/key_packages/claim" as never,
          { users: people, dry_run: true } as never,
        )) as { devices: { user: string }[] };
        const ready = new Set(dry.devices.map((d) => d.user));
        yes = people.every((person) => ready.has(person));
      }
    } catch {
      // unknown: let the server decide (it refuses text once encrypted)
      yes = false;
    }
    this.#encryptable.set(channel.id, { at: Date.now(), yes });
    if (yes) markEncryptedChat(channel.id);
    return yes;
  }

  /**
   * A chat is open. Locked: check it, so its bar can say it is encrypted.
   * Unlocked: be in its group already, so what others write next can be
   * read without first writing something here (a new session, or one that
   * started again, joins by itself)
   */
  checkChat(channel: Channel) {
    if (this.status() === "locked" || this.status() === "elsewhere")
      void this.#chatEncryptable(channel);
    else if (this.status() === "unlocked")
      void this.#run(() => this.#joinIfEncrypted(channel.id)).catch(
        () => undefined,
      );
  }

  /** Join a chat's group if it has one and this device is not in it */
  async #joinIfEncrypted(channel: string) {
    const worker = this.#w();
    if (await worker.call("hasGroup", { group: channel })) {
      await this.#catchUp(channel);
      return;
    }
    await this.#acceptWelcomes();
    if (await worker.call("hasGroup", { group: channel })) return;
    const info = (await this.#client.api.get(
      `/channels/${channel}/e2ee/group_info` as never,
    )) as { epoch: number };
    if (info.epoch > 0 && !(await this.#welcomedSince(channel)))
      await this.#joinFromOutside(channel);
  }

  /**
   * The group moved on between looking for Welcomes and reading its epoch:
   * this device may have been welcomed meanwhile (the server stores a
   * commit's Welcomes before the commit). Joining from outside instead would
   * leave it unable to read what was sent in that epoch.
   */
  async #welcomedSince(channel: string): Promise<boolean> {
    await this.#acceptWelcomes();
    return this.#w().call("hasGroup", { group: channel });
  }

  // ------------------------------------------------------------ calls (0029)

  /**
   * The key of an encrypted call in this chat at its current epoch, as a
   * non-extractable CryptoKey (the bytes stay in the Worker). Joins the chat's
   * group or catches up first.
   */
  async callKey(channel: string): Promise<CallKey> {
    if (this.status() !== "unlocked") throw new E2eeSendError("locked");
    return this.#run(async () => {
      await this.#joinIfEncrypted(channel);
      if (!(await this.#w().call("hasGroup", { group: channel })))
        throw new E2eeSendError("not_ready");
      return this.#w().call("callKey", { group: channel });
    });
  }

  /**
   * Tell `listener` each time the chat moves to a new epoch (someone joined
   * or left it, a device signed out, a call started): a new call key.
   * @param epoch The epoch of the key the call has now
   * @returns Stop watching
   */
  watchCallKey(
    channel: string,
    epoch: number,
    listener: (key: CallKey) => void,
  ): () => void {
    let watch = this.#callWatch.get(channel);
    if (!watch) {
      watch = { epoch, listeners: new Set() };
      this.#callWatch.set(channel, watch);
    }
    watch.epoch = Math.max(watch.epoch, epoch);
    watch.listeners.add(listener);
    return () => {
      watch.listeners.delete(listener);
      if (!watch.listeners.size && this.#callWatch.get(channel) === watch)
        this.#callWatch.delete(channel);
    };
  }

  async #checkCallKeys() {
    const worker = this.#worker;
    if (!worker) return;
    for (const [channel, watch] of this.#callWatch) {
      try {
        if (!(await worker.call("hasGroup", { group: channel }))) continue;
        const epoch = await worker.call("epoch", { group: channel });
        if (epoch <= watch.epoch) continue;
        const key = await worker.call("callKey", { group: channel });
        if (key.epoch <= watch.epoch) continue;
        watch.epoch = key.epoch;
        for (const listener of watch.listeners) listener(key);
      } catch {
        // locked meanwhile: the call ends with the lock
      }
    }
  }

  /**
   * A call starts here: renew this device's keys in the chat (an empty MLS
   * commit), so the call uses a key no earlier call used. Everyone in the
   * chat follows to the new epoch through the usual commit event.
   */
  async renewForCall(channel: string): Promise<void> {
    if (this.status() !== "unlocked") throw new E2eeSendError("locked");
    await this.#run(async () => {
      const worker = this.#w();
      for (let attempt = 0; attempt < 4; attempt++) {
        await this.#catchUp(channel);
        if (!(await worker.call("hasGroup", { group: channel })))
          throw new E2eeSendError("not_ready");
        const epoch = await worker.call("epoch", { group: channel });
        const { commit, groupInfo } = await worker.call("refresh", {
          group: channel,
        });
        try {
          await this.#client.api.post(
            `/channels/${channel}/e2ee/commit` as never,
            {
              epoch,
              commit: toBase64(commit),
              welcomes: [],
              group_info: groupInfo && toBase64(groupInfo),
            } as never,
          );
        } catch (error) {
          await worker.call("discard", { group: channel });
          if (isApiError(error, "E2eeConflict")) continue;
          throw error;
        }
        await worker.call("confirm", { group: channel });
        await this.#saveState();
        return;
      }
      throw new E2eeSendError("not_ready");
    });
  }

  /** Whether a chat is shown here as encrypted (it is, or it would be) */
  isEncrypted(channel: string): boolean {
    return encryptedChats.has(channel) || this.#known.has(channel);
  }

  /** Whether a chat is known here to be encrypted: its group was seen */
  knowsEncrypted(channel: string): boolean {
    return this.#known.has(channel);
  }

  /** The client is going away (sign-out): lock and forget */
  dispose() {
    this.lock();
    this.#known.forget();
    this.#encryptable.clear();
    this.#setStatus("unavailable");
  }
}

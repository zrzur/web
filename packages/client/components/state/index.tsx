import {
  Accessor,
  JSX,
  Show,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onMount,
  useContext,
} from "solid-js";
import { SetStoreFunction, createStore } from "solid-js/store";

import { createDateNow } from "@solid-primitives/date";

import { SlideDrawer } from "@revolt/ui/components/navigation/SlideDrawer";

import { applySaved } from "./applySaved";
import { diskGet, diskSet } from "./disk";
import { pageStorage, stashPending, takePending } from "./pendingWrites";
import { AbstractStore, Store } from "./stores";
import { Auth } from "./stores/Auth";
import { Calendar } from "./stores/Calendar";
import { Collectibles } from "./stores/Collectibles";
import { Draft } from "./stores/Draft";
import { Experiments } from "./stores/Experiments";
import { Keybinds } from "./stores/Keybinds";
import { Layout } from "./stores/Layout";
import { LinkSafety } from "./stores/LinkSafety";
import { LobbySteps } from "./stores/LobbySteps";
import { Locale } from "./stores/Locale";
import { Motion } from "./stores/Motion";
import { NotificationOptions } from "./stores/NotificationOptions";
import { Ordering } from "./stores/Ordering";
import { Pins } from "./stores/Pins";
import { ReleaseNotes } from "./stores/ReleaseNotes";
import { ScreenLayout } from "./stores/ScreenLayout";
import { ServerFolders } from "./stores/ServerFolders";
import { Settings } from "./stores/Settings";
import { Sounds } from "./stores/Sounds";
import { Sync } from "./stores/Sync";
import { Tabs } from "./stores/Tabs";
import { Theme } from "./stores/Theme";
import { Voice } from "./stores/Voice";

export { ALLOWED_IMAGE_TYPES } from "./stores/Draft";
export type { ResolvedEntry } from "./stores/Ordering";
export type { ServerFolder } from "./stores/ServerFolders";
export type { Sounds, TypeSounds } from "./stores/Sounds";
export { SyncWorker } from "./SyncWorker";

/**
 * Introduce some delay before writing state to disk
 */
const DISK_WRITE_WAIT_MS = 1200;

/**
 * Stores for which we don't want to wait to write to
 */
const IGNORE_WRITE_DELAY = ["auth"];

/**
 * Global application state
 */
export class State {
  // internal data management
  private store: Store;
  private setStore: SetStoreFunction<Store>;
  private writeQueue: Record<string, number>;

  appDrawer;
  setAppDrawer;
  diagDrawer;
  setDiagDrawer;

  /** A reactive Date() that updates once per minute */
  datePerMinute: Accessor<Date> = createDateNow(6e4)[0];

  /** A reactive Date() that updates only when the day changes */
  datePerDay: Accessor<Date> = (() => {
    const poll = createDateNow(1000)[0];
    const [get, set] = createSignal();
    createEffect(() => set(poll().getDay()));
    const date = createMemo(() => (get(), new Date()));
    return date;
  })();

  // define all stores
  auth = new Auth(this);
  calendar = new Calendar(this);
  draft = new Draft(this);
  experiments = new Experiments(this);
  keybinds = new Keybinds(this);
  layout = new Layout(this);
  collectibles = new Collectibles(this);
  "lobby-steps" = new LobbySteps(this);
  linkSafety = new LinkSafety(this);
  locale = new Locale(this);
  motion = new Motion(this);
  notifications = new NotificationOptions(this);
  ordering = new Ordering(this);
  pins = new Pins(this);
  "server-folders" = new ServerFolders(this);
  "release-notes" = new ReleaseNotes(this);
  screenLayout = new ScreenLayout(this);
  settings = new Settings(this);
  sync = new Sync(this);
  tabs = new Tabs(this);
  theme = new Theme(this);
  voice = new Voice(this);
  sounds = new Sounds(this);

  /**
   * Iterate over all available stores
   * @returns Array of stores
   */
  private iterStores() {
    return (
      Object.keys(this).filter(
        (key) =>
          (this[key as keyof State] as unknown as { _storeHint: boolean })
            ?._storeHint,
      ) as (keyof Store)[]
    ).map((key) => this[key] as AbstractStore<typeof key, Store[typeof key]>);
  }

  /**
   * Generate all store defaults / initial store
   * @returns Defaults object
   */
  private defaults() {
    const defaults: Partial<Store> = {};

    for (const store of this.iterStores()) {
      (defaults as Record<string, unknown>)[store.getKey()] = store.default();
    }

    return defaults;
  }

  /**
   * Construct the global application state
   */
  constructor() {
    const [store, setStore] = createStore(this.defaults() as Store);
    this.store = store;
    this.setStore = setStore;
    this.writeQueue = {};
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", this.flushWrites);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.flushWrites();
      });
    }

    const [ad, setAd] = createSignal<SlideDrawer>();
    this.appDrawer = ad;
    this.setAppDrawer = setAd;

    const [dd, setDd] = createSignal<SlideDrawer>();
    this.diagDrawer = dd;
    this.setDiagDrawer = setDd;
  }

  /**
   * Write some data to the store and disk
   */
  private write: SetStoreFunction<Store> = (...args: unknown[]) => {
    // pass the data to the store
    (this.setStore as (...args: unknown[]) => void)(...args);

    // resolve key
    const key = args[0] as string;

    // touch the key if syncable
    this.sync.touchIfSyncable(key);

    // remove existing queued task if it exists
    if (this.writeQueue[key]) {
      clearTimeout(this.writeQueue[key]);
    }

    // queue for writing to disk
    this.writeQueue[key] = setTimeout(
      () => this.persist(key),
      IGNORE_WRITE_DELAY.includes(key) ? 0 : DISK_WRITE_WAIT_MS,
    ) as unknown as number;
  };

  /**
   * Write one key to disk now and drop it from the queue
   */
  private persist(key: string) {
    clearTimeout(this.writeQueue[key]);
    delete this.writeQueue[key];

    // write the entire key to storage (less what the store keeps off disk)
    diskSet(key, this.diskCopy(key));

    if (import.meta.env.DEV) {
      console.info("[store.save] Wrote state to disk.");
    }
  }

  /**
   * Write one key to disk now and wait for it (before a reload)
   */
  async saveNow(key: keyof Store) {
    clearTimeout(this.writeQueue[key]);
    delete this.writeQueue[key];
    await diskSet(key, this.diskCopy(key));
  }

  /**
   * A copy of one key as it may be written to the device
   */
  private diskCopy(key: string): unknown {
    const copy = JSON.parse(
      JSON.stringify((this.store as Record<string, unknown>)[key]),
    );
    const store = this.iterStores().find((entry) => entry.getKey() === key);
    return store ? store.forDisk(copy as never) : copy;
  }

  /**
   * Write every queued change now: a reload or closed tab right after a
   * change would otherwise lose it
   */
  private flushWrites = () => {
    for (const key of Object.keys(this.writeQueue)) {
      // the page may be gone before IndexedDB finishes: keep a copy
      stashPending(pageStorage(), key, this.diskCopy(key));
      this.persist(key);
    }
  };

  /**
   * Write data to store / disk and then synchronise it
   */
  set: SetStoreFunction<Store> = (...args: unknown[]) => {
    // write to store and storage
    (this.write as (...args: unknown[]) => void)(...args);

    // run side-effects
    if (import.meta.env.DEV) {
      console.debug("[store] updated data", args[0]);
    }
  };

  /**
   * Get a store's value by its key
   * @param key Store's key
   * @returns Store's value
   */
  get<T extends keyof Store>(key: T): Store[T] {
    return this.store[key];
  }

  /**
   * Hydrate the state from disk and run side-effects
   */
  async hydrate() {
    // load all data first
    for (const store of this.iterStores()) {
      // a change kept when the page closed wins over the older disk copy
      const pending = takePending(pageStorage(), store.getKey());
      const data =
        (pending as Partial<Store[keyof Store]> | undefined) ??
        (await diskGet(store.getKey()));

      if (pending) {
        this.write(
          store.getKey(),
          store.clean(pending as Parameters<typeof store.clean>[0]),
        );
      } else if (data) {
        // validated; a cleaned copy is saved here only, never sent to sync
        applySaved(
          store.getKey(),
          data as Store[keyof Store],
          (input) =>
            store.clean(
              input as Parameters<typeof store.clean>[0],
            ) as Store[keyof Store],
          {
            setStore: (key, value) =>
              (this.setStore as (...args: unknown[]) => void)(key, value),
            saveHere: (key) => this.persist(key),
          },
        );
      }
    }

    // then run side-effects
    for (const store of this.iterStores()) {
      store.hydrate();
    }
  }
}

/**
 * State context
 */
const stateContext = createContext<State>(null! as State);

/**
 * Mount state context
 */
export function StateContext(props: { children: JSX.Element }) {
  const stateLocal = new State();
  const [ready, setReady] = createSignal(false);

  onMount(() => stateLocal.hydrate().then(() => setReady(true)));

  return (
    <stateContext.Provider value={stateLocal}>
      <Show when={ready()}>{props.children}</Show>
    </stateContext.Provider>
  );
}

/**
 * Use application state
 */
export function useState() {
  return useContext(stateContext);
}

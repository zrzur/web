import { createStore } from "solid-js/store";
import { describe, expect, it } from "vitest";

import type { State } from "..";

import { ServerFolders } from "./ServerFolders";

/** The store over a state that only keeps this key */
function folders() {
  const [store, setStore] = createStore<Record<string, unknown>>({});
  const state = {
    get: (key: string) => store[key],
    set: (...args: unknown[]) =>
      (setStore as unknown as (...args: unknown[]) => void)(...args),
  } as unknown as State;
  const folders = new ServerFolders(state);
  setStore("server-folders", folders.default());
  return folders;
}

// Owner, 2026-11-29: a server dropped into a closed folder vanished into
// it; the folder now opens to show where it landed
describe("a folder a server is dropped into opens", () => {
  it("a new folder starts open", () => {
    const store = folders();
    const id = store.create("New folder", ["A", "B"]);
    expect(store.list().find((f) => f.id === id)?.collapsed).toBe(false);
  });

  it("a closed folder opens when a server is added", () => {
    const store = folders();
    const id = store.create("New folder", ["A", "B"]);
    store.toggle(id);
    expect(store.list()[0].collapsed).toBe(true);
    store.addServer(id, "C");
    expect(store.list()[0]).toMatchObject({
      collapsed: false,
      servers: ["A", "B", "C"],
    });
  });

  it("and when a server is placed in it", () => {
    const store = folders();
    const id = store.create("New folder", ["A", "B"]);
    store.toggle(id);
    store.place(id, "C", "B");
    expect(store.list()[0]).toMatchObject({
      collapsed: false,
      servers: ["A", "C", "B"],
    });
  });

  it("other folders keep their state", () => {
    const store = folders();
    const first = store.create("One", ["A", "B"]);
    const second = store.create("Two", ["C", "D"]);
    store.toggle(first);
    store.addServer(second, "E");
    expect(store.list().find((f) => f.id === first)?.collapsed).toBe(true);
  });
});

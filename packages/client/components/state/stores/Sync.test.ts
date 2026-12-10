import { describe, expect, it, vi } from "vitest";

import { Sync } from "./Sync";
import {
  exportAccount,
  importAccount,
  resetForNextAccount,
} from "./accountSettings";

describe("Sync.initialSync", () => {
  it("keeps the local settings when the request fails", async () => {
    const sync = Object.create(Sync.prototype) as Sync;
    const merge = vi.fn();
    (sync as unknown as { merge: unknown }).merge = merge;
    const client = {
      api: {
        post: vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
      },
    };
    await expect(sync.initialSync(client as never)).resolves.toBeUndefined();
    expect(merge).not.toHaveBeenCalled();
  });
});

describe("synced settings when switching accounts", () => {
  function setup() {
    // a stand-in for the app state: plain objects, path-style set
    type Bag = Record<string, Record<string, unknown>>;
    const box: Bag = {};
    const state: Record<string, unknown> & {
      sync?: Sync;
      set: (key: string, ...args: never[]) => void;
    } = {
      get: (key: string) => box[key],
      set: (key: string, ...args: never[]) => {
        if (args.length === 1) box[key] = args[0];
        else if (args.length === 2)
          box[key] = { ...box[key], [args[0]]: args[1] };
        else
          box[key] = {
            ...box[key],
            [args[0]]: {
              ...(box[key]?.[args[0]] as object),
              [args[1]]: args[2],
            },
          };
        state.sync?.touchIfSyncable(key);
      },
    };
    for (const key of [
      "calendar",
      "collectibles",
      "keybinds",
      "lobby-steps",
      "notifications",
      "ordering",
      "pins",
      "release-notes",
      "server-folders",
    ]) {
      state[key] = {
        default: () => ({ empty: true }),
        clean: (x: unknown) => x,
      };
      box[key] = { mine: key };
    }
    const sync = new Sync(state as never);
    state.sync = sync;
    box.sync = { revision: { ordering: 5, keybinds: 7 } };
    const post = vi.fn(() => Promise.resolve());
    return { box, state, sync, client: { api: { post } }, post };
  }

  it("keeps this account's settings and starts the next from defaults", async () => {
    const { box, state, sync, client, post } = setup();
    const saved = exportAccount(state as never);
    expect(saved.data.ordering).toEqual({ mine: "ordering" });
    expect(saved.revision).toEqual({ ordering: 5, keybinds: 7 });

    resetForNextAccount(state as never, sync);
    expect(box.ordering).toEqual({ empty: true });
    expect(box["server-folders"]).toEqual({ empty: true });
    expect(
      Object.values(box.sync.revision as Record<string, number>).every(
        (ts) => !ts,
      ),
    ).toBe(true);
    // nothing of the reset goes to the server
    await sync.save(client as never);
    expect(post).toHaveBeenCalledWith(
      "/sync/settings/set",
      {},
      expect.anything(),
    );

    importAccount(state as never, sync, saved);
    expect(box.ordering).toEqual({ mine: "ordering" });
    expect(box.sync.revision).toEqual({ ordering: 5, keybinds: 7 });
  });
});

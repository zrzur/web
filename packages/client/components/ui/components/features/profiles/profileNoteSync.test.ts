import { describe, expect, it, vi } from "vitest";

import { loadNote, localNoteKey, saveNote } from "./profileNoteSync";

function memoryStore(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const KEY = localNoteKey("ME", "THEM");

describe("profile notes", () => {
  it("shows the account's note and drops the old copy here", async () => {
    const store = memoryStore({ [KEY]: "old" });
    const api = {
      get: vi.fn(async () => ({ user: "THEM", note: "from account" })),
      put: vi.fn(),
    };
    expect(await loadNote(api, store, "ME", "THEM")).toEqual({
      note: "from account",
      synced: true,
    });
    expect(api.get).toHaveBeenCalledWith("/users/THEM/note");
    expect(api.put).not.toHaveBeenCalled();
    expect(store.data.has(KEY)).toBe(false);
  });

  it("moves a note from this browser to the account once", async () => {
    const store = memoryStore({ [KEY]: "met at the LAN" });
    const api = {
      get: vi.fn(async () => ({ user: "THEM", note: "" })),
      put: vi.fn(async (_path: string, body?: object) => ({
        user: "THEM",
        ...(body as { note: string }),
      })),
    };
    expect(await loadNote(api, store, "ME", "THEM")).toEqual({
      note: "met at the LAN",
      synced: true,
    });
    expect(api.put).toHaveBeenCalledWith("/users/THEM/note", {
      note: "met at the LAN",
    });
    expect(store.data.has(KEY)).toBe(false);
  });

  it("keeps the browser's note when the import fails", async () => {
    const store = memoryStore({ [KEY]: "keep me" });
    const api = {
      get: vi.fn(async () => ({ note: "" })),
      put: vi.fn(async () => {
        throw new Error("offline");
      }),
    };
    expect(await loadNote(api, store, "ME", "THEM")).toEqual({
      note: "keep me",
      synced: false,
    });
    expect(store.data.get(KEY)).toBe("keep me");
  });

  it("stays in this browser on a server without notes", async () => {
    const store = memoryStore({ [KEY]: "local" });
    const api = {
      get: vi.fn(async () => {
        throw new Error("404");
      }),
      put: vi.fn(),
    };
    expect(await loadNote(api, store, "ME", "THEM")).toEqual({
      note: "local",
      synced: false,
    });
    expect(store.data.get(KEY)).toBe("local");
  });

  it("starts empty when there is no note anywhere", async () => {
    const api = { get: vi.fn(async () => ({ note: "" })), put: vi.fn() };
    expect(await loadNote(api, memoryStore(), "ME", "THEM")).toEqual({
      note: "",
      synced: true,
    });
    expect(api.put).not.toHaveBeenCalled();
  });

  it("saves at most 256 characters and returns what the server kept", async () => {
    const api = {
      put: vi.fn(async (_p: string, body?: object) => ({
        note: (body as { note: string }).note.trim(),
      })),
    };
    expect(await saveNote(api, "THEM", "  hi  ")).toBe("hi");
    await saveNote(api, "THEM", "x".repeat(300));
    expect((api.put.mock.calls[1][1] as { note: string }).note.length).toBe(
      256,
    );
  });
});

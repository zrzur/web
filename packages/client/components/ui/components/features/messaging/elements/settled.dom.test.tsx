import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

/** Pictures being got ready, by address: resolve one to make it ready */
const loading = new Map<string, () => void>();

vi.mock("./messagePictures", async (original) => ({
  ...(await original<typeof import("./messagePictures")>()),
  readyPictures: (urls: string[]) =>
    Promise.all(
      urls.map((url) => new Promise<void>((done) => loading.set(url, done))),
    ).then(() => undefined),
}));

import { setSaveData } from "@revolt/common/lib/saveData";

import { createSettled } from "./settled";

const flush = () => new Promise((resolve) => setTimeout(resolve));

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  loading.clear();
  setSaveData(false);
});

/** A message showing `board`, whose picture is the board's address */
function message(first: { board: string; words: string }) {
  const [now, setNow] = createSignal(first);
  const shown = createRoot((done) => {
    dispose = done;
    return createSettled(now, (value) => [value.board]);
  });
  return { shown, setNow };
}

describe("createSettled", () => {
  it("keeps the old picture until the edited one is ready, then shows the edit whole", async () => {
    const { shown, setNow } = message({ board: "move-1", words: "س_ن" });

    setNow({ board: "move-2", words: "سين" });
    await flush();
    // the new picture is still coming: the message stays as it was
    expect(shown()).toEqual({ board: "move-1", words: "س_ن" });

    loading.get("move-2")!();
    await flush();
    expect(shown()).toEqual({ board: "move-2", words: "سين" });
  });

  it("shows an edit at once when its pictures did not change", async () => {
    const { shown, setNow } = message({ board: "move-1", words: "old" });

    setNow({ board: "move-1", words: "new" });
    expect(shown().words).toBe("new");
    expect(loading.size).toBe(0);
  });

  it("shows the last of quick edits, never an older one after it", async () => {
    const { shown, setNow } = message({ board: "move-1", words: "1" });

    setNow({ board: "move-2", words: "2" });
    setNow({ board: "move-3", words: "3" });
    loading.get("move-3")!();
    await flush();
    expect(shown().words).toBe("3");

    loading.get("move-2")!();
    await flush();
    expect(shown().words).toBe("3");
  });

  it("does not wait while saving data (pictures wait for a tap there)", () => {
    setSaveData(true);
    const { shown, setNow } = message({ board: "move-1", words: "1" });

    setNow({ board: "move-2", words: "2" });
    expect(shown().words).toBe("2");
  });
});

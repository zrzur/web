import { describe, expect, it } from "vitest";

import { KeyWorker } from "./keyWorker";

/** A stand-in Worker that answers by op name */
function fakeWorker(answer: (op: string, args: unknown) => unknown) {
  const worker = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    onerror: null as ((event: { message: string }) => void) | null,
    terminated: false,
    postMessage({ id, op, args }: { id: number; op: string; args: unknown }) {
      queueMicrotask(() => {
        try {
          worker.onmessage?.({
            data: { id, ok: true, value: answer(op, args) },
          });
        } catch (error) {
          worker.onmessage?.({
            data: { id, ok: false, error: (error as Error).message },
          });
        }
      });
    },
    terminate() {
      worker.terminated = true;
    },
  };
  return worker;
}

describe("KeyWorker", () => {
  it("matches each answer to its call", async () => {
    const worker = new KeyWorker(
      fakeWorker((op, args) =>
        op === "epoch" ? 7 : args,
      ) as unknown as Worker,
    );
    const [epoch, valid] = await Promise.all([
      worker.call("epoch", { group: "G" }),
      worker.call("wordsValid", { words: "x" }),
    ]);
    expect(epoch).toBe(7);
    expect(valid).toEqual({ words: "x" });
  });

  it("passes errors on", async () => {
    const worker = new KeyWorker(
      fakeWorker(() => {
        throw new Error("locked");
      }) as unknown as Worker,
    );
    await expect(worker.call("lockDevice")).rejects.toThrow("locked");
  });

  it("ends: pending calls fail and the Worker is terminated", async () => {
    const fake = fakeWorker(() => 1);
    fake.postMessage = () => undefined; // never answers
    const worker = new KeyWorker(fake as unknown as Worker);
    const pending = worker.call("epoch", { group: "G" });
    worker.end();
    await expect(pending).rejects.toThrow("locked");
    expect(fake.terminated).toBe(true);
  });
});

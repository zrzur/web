import type { OpArgs, OpResult, WorkerOps } from "./protocol";

/**
 * The page's side of the encryption Worker: one call, one answer
 */
export class KeyWorker {
  #worker: Worker;
  #next = 0;
  #waiting = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();

  constructor(worker?: Worker) {
    this.#worker =
      worker ??
      new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
        name: "zrzur-e2ee",
      });
    this.#worker.onmessage = ({ data }) => {
      const waiting = this.#waiting.get(data.id);
      if (!waiting) return;
      this.#waiting.delete(data.id);
      if (data.ok) waiting.resolve(data.value);
      else waiting.reject(new Error(data.error));
    };
    this.#worker.onerror = (event) => {
      for (const waiting of this.#waiting.values())
        waiting.reject(new Error(event.message || "worker failed"));
      this.#waiting.clear();
    };
  }

  call<K extends keyof WorkerOps>(
    op: K,
    args?: OpArgs<K>,
  ): Promise<OpResult<K>> {
    const id = ++this.#next;
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.#worker.postMessage({ id, op, args });
    });
  }

  /** End the Worker: every key in it is gone */
  end() {
    this.#worker.terminate();
    for (const waiting of this.#waiting.values())
      waiting.reject(new Error("locked"));
    this.#waiting.clear();
  }
}

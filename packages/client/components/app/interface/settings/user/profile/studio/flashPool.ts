import type { CommunityKind } from "../communityApi";

import { type FlashResult, checkFlashing } from "./flashCheck";

/**
 * The flash check, run in a few workers side by side: a pack of hundreds of
 * moving designs is checked several at a time, and the studio stays smooth
 * while it runs. Where workers can't run it (no workers, a browser without
 * `ImageDecoder` in them), it runs on the page as before.
 */

type Job = {
  id: number;
  bytes: ArrayBuffer;
  type: string;
  kind: CommunityKind;
  done: (result: FlashResult | undefined) => void;
};

/** Workers at most: leave a core for the page */
const MOST_WORKERS = 4;

let pool: { worker: Worker; busy?: Job }[] | undefined;
let broken = false;
let next = 0;
const queue: Job[] = [];

function workers() {
  if (pool || broken) return pool;
  try {
    const cores =
      typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2;
    const count = Math.max(1, Math.min(MOST_WORKERS, cores - 1));
    pool = Array.from({ length: count }, () => {
      const worker = new Worker(new URL("./flashWorker.ts", import.meta.url), {
        type: "module",
        name: "zrzur-flash-check",
      });
      const slot: { worker: Worker; busy?: Job } = { worker };
      worker.onmessage = (
        event: MessageEvent<{ id: number; result?: FlashResult }>,
      ) => {
        const job = slot.busy;
        slot.busy = undefined;
        if (job && job.id === event.data.id) job.done(event.data.result);
        pump();
      };
      worker.onerror = () => {
        // a worker that can't start: every job runs on the page from now on
        const job = slot.busy;
        slot.busy = undefined;
        broken = true;
        pool?.forEach((other) => other.worker.terminate());
        pool = undefined;
        if (job) queue.unshift(job);
        drainHere();
      };
      return slot;
    });
    return pool;
  } catch {
    broken = true;
    return undefined;
  }
}

function pump() {
  const slots = workers();
  if (!slots) return drainHere();
  for (const slot of slots) {
    if (slot.busy) continue;
    const job = queue.shift();
    if (!job) return;
    slot.busy = job;
    slot.worker.postMessage(
      { id: job.id, bytes: job.bytes, type: job.type, kind: job.kind },
      [job.bytes],
    );
  }
}

let draining = false;
async function drainHere() {
  if (draining) return;
  draining = true;
  try {
    for (let job = queue.shift(); job; job = queue.shift()) {
      job.done(
        await checkFlashing(job.bytes, job.type, job.kind).catch(
          () => undefined,
        ),
      );
    }
  } finally {
    draining = false;
  }
}

/**
 * The flash check of one moving file, in a worker. The bytes are handed to
 * the worker (no copy): pass a buffer the caller no longer needs.
 */
export function checkFlashingAside(
  bytes: ArrayBuffer,
  type: string,
  kind: CommunityKind,
): Promise<FlashResult | undefined> {
  return new Promise((done) => {
    queue.push({ id: ++next, bytes, type, kind, done });
    pump();
  });
}

/** Jobs not started yet are dropped (a new pack was picked) */
export function dropWaitingFlashChecks() {
  for (let job = queue.shift(); job; job = queue.shift()) job.done(undefined);
}

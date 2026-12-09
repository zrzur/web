/** A box's sizes, read after the browser laid it out */
export type BoxSize = {
  /** `clientWidth`: the inside width, padding included */
  width: number;
  /** `clientHeight` */
  height: number;
  /** `offsetHeight`: the whole box, border included */
  outerHeight: number;
};

type Watch = (size: BoxSize) => void;

const watches = new Map<Element, Set<Watch>>();
let observer: ResizeObserver | undefined;

/**
 * Calls back with a box's size once it is laid out and whenever it changes.
 *
 * One observer for every box on the page, and every size read before any
 * callback runs: a wall of tiles that each measured itself on mount made
 * the browser lay the page out again for every tile (the Designs page,
 * 2026-12-06). The first size comes with the first layout, before paint.
 */
export function watchSize(el: HTMLElement, watch: Watch): () => void {
  if (typeof ResizeObserver === "undefined") {
    watch(sizeOf(el));
    return () => {};
  }
  observer ??= new ResizeObserver((entries) => {
    // all reads first, while the layout is fresh, then the callbacks
    // (which change styles)
    const sizes = entries.map((entry) => ({
      target: entry.target,
      size: sizeOf(entry.target as HTMLElement),
    }));
    for (const { target, size } of sizes)
      watches.get(target)?.forEach((call) => call(size));
  });
  const set = watches.get(el);
  if (set) set.add(watch);
  else {
    watches.set(el, new Set([watch]));
    observer.observe(el);
  }
  return () => {
    const now = watches.get(el);
    if (!now) return;
    now.delete(watch);
    if (now.size) return;
    watches.delete(el);
    observer?.unobserve(el);
  };
}

function sizeOf(el: HTMLElement): BoxSize {
  return {
    width: el.clientWidth,
    height: el.clientHeight,
    outerHeight: el.offsetHeight,
  };
}

let reads: (() => (() => void) | void)[] = [];
let readFrame = 0;

/**
 * Measures in the next frame, together with every other measure asked for
 * in this one: all the reads first, then what each wants to change. The
 * page is laid out once for all of them, not once per box.
 *
 * `read` measures and returns what to write, if anything.
 */
export function measureSoon(read: () => (() => void) | void) {
  reads.push(read);
  if (readFrame) return;
  readFrame = requestAnimationFrame(() => {
    readFrame = 0;
    const now = reads;
    reads = [];
    const writes = now.map((call) => call());
    for (const write of writes) write?.();
  });
}

import { css } from "styled-system/css";

import { createTouchHold, isTouchLike } from "./touchHold";

/**
 * Moving rows of a plain vertical list by hand, with the feel of the
 * channel list (sidebarDrag.ts), for any list that is one column of rows:
 *
 * - a mouse drags as soon as it moves a few pixels; a finger rests on a row
 *   first (touchHold), so a quick swipe still scrolls the page;
 * - a lifted copy of the row follows the hand, its place stays open as the
 *   accent slot, and the rows around it glide aside instead of jumping;
 * - near the top or bottom edge of what scrolls, it scrolls by itself;
 * - Escape (or leaving the window) puts the row back; releasing settles the
 *   copy into its slot, then the new order is handed over.
 *
 * The list is plain DOM: rows are the root's children marked
 * `data-sort-item`; a row's number, if it shows one, is marked
 * `data-sort-number` and gets `data-sort-at` (its place to be) while a row
 * moves; a press on a button, link or field in a row never
 * starts a drag. Only transforms move while the hand moves: the renderer
 * gets the order once, at the end, and places the rows itself.
 *
 * A row marked `data-sort-fixed` stays where it is: it cannot be picked up
 * and no row moves past it (roles above your own). With `handle`, a row is
 * picked up only by the part of it that matches (a card full of fields is
 * held by its head).
 */
export type SortListOptions = {
  /** The row at `from` now belongs at `to` (indices in the list) */
  onMove: (from: number, to: number) => void;
  /** Whether rows can be moved right now (default: always) */
  enabled?: () => boolean;
  /** Rows are picked up only inside this (a selector within the row) */
  handle?: string;
};

/** A mouse moves this far before a press becomes a drag */
const MOUSE_DRAG_PX = 4;
/** How long rows take to glide aside */
const GLIDE_MS = 180;
/** How long the lifted copy takes to settle into its slot */
const SETTLE_MS = 170;
/** The band along the top and bottom edge that scrolls */
const EDGE_PX = 56;
/** Fastest edge scroll, in pixels per frame */
const EDGE_SPEED = 16;
const EASE = "cubic-bezier(0.2, 0, 0, 1)";

const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Presses here belong to the control, not to the drag */
const CONTROLS = "button, a, input, textarea, select, [contenteditable]";

type Drag = {
  pointerId: number;
  root: HTMLElement;
  rows: HTMLElement[];
  from: number;
  to: number;
  /** the places the row can go: between the fixed rows around it */
  least: number;
  most: number;
  /** each row's top and height at the start, from the root's top */
  tops: number[];
  heights: number[];
  gap: number;
  /** where the hand holds the row, from the row's corner */
  grab: { x: number; y: number };
  /** the root's top in the window and the scroller's scroll at the start */
  scroller: HTMLElement | null;
  scrollStart: number;
  ghost: HTMLElement;
  pointer: { x: number; y: number };
  frame?: number;
};

export function createSortList(options: SortListOptions) {
  let drag: Drag | undefined;
  let press:
    | { pointerId: number; x: number; y: number; row: HTMLElement }
    | undefined;
  let fingerRow: HTMLElement | undefined;
  let settling = false;

  const enabled = () => !settling && (options.enabled?.() ?? true);

  const hold = createTouchHold({
    menuTarget: () => fingerRow,
    onLift: () => fingerRow?.setAttribute("data-sort-lifted", ""),
    onDragStart: (from, e) => {
      const row = fingerRow;
      if (!row) return;
      row.removeAttribute("data-sort-lifted");
      begin(row, e.pointerId, from.x, from.y);
      move(e.clientX, e.clientY);
    },
    onEnd: (_how, dragged) => {
      fingerRow?.removeAttribute("data-sort-lifted");
      fingerRow = undefined;
      if (dragged && drag) finish(true);
    },
  });

  function rowOf(target: EventTarget | null, root: HTMLElement) {
    const el = target as HTMLElement | null;
    if (!el?.closest || el.closest(CONTROLS)) return undefined;
    const row = el.closest<HTMLElement>("[data-sort-item]");
    if (
      !row ||
      row.parentElement !== root ||
      row.hasAttribute("data-sort-fixed")
    )
      return undefined;
    if (options.handle) {
      const handle = el.closest(options.handle);
      if (!handle || !row.contains(handle)) return undefined;
    }
    return row;
  }

  function scrollerOf(el: HTMLElement): HTMLElement | null {
    for (let at = el.parentElement; at; at = at.parentElement) {
      const { overflowY } = getComputedStyle(at);
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        at.scrollHeight > at.clientHeight
      )
        return at;
    }
    return null;
  }

  // ── the drag ──────────────────────────────────────────────────────────

  function begin(row: HTMLElement, pointerId: number, x: number, y: number) {
    const root = row.parentElement!;
    const rows = Array.from(root.children).filter((el) =>
      el.hasAttribute("data-sort-item"),
    ) as HTMLElement[];
    const from = rows.indexOf(row);
    if (from < 0 || rows.length < 2) return;

    const rootTop = root.getBoundingClientRect().top;
    const rects = rows.map((el) => el.getBoundingClientRect());
    const tops = rects.map((r) => r.top - rootTop);
    const heights = rects.map((r) => r.height);
    const gap = Math.max(0, tops[1] - (tops[0] + heights[0]));
    const box = rects[from];
    let least = 0;
    let most = rows.length - 1;
    rows.forEach((el, i) => {
      if (!el.hasAttribute("data-sort-fixed")) return;
      if (i < from) least = Math.max(least, i + 1);
      else if (i > from) most = Math.min(most, i - 1);
    });

    // the lifted copy, on the page's top layer so nothing covers it
    const ghost = document.createElement("div");
    ghost.className = ghostClass;
    ghost.setAttribute("aria-hidden", "true");
    // inside an empty copy of the list, so the list's own rules for its
    // rows still dress the copy
    const shell = root.cloneNode(false) as HTMLElement;
    for (const name of ["id", "aria-label", "data-testid", "data-sorting"])
      shell.removeAttribute(name);
    shell.className = `${root.className} ${shellClass}`;
    const copy = row.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-sort-item");
    copy.removeAttribute("data-testid");
    copy.setAttribute("data-sort-copy", "");
    copy.className = `${row.className} ${ghostBodyClass}`;
    shell.append(copy);
    ghost.append(shell);
    Object.assign(ghost.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    document.body.append(ghost);

    const scroller = scrollerOf(root);
    drag = {
      pointerId,
      root,
      rows,
      from,
      to: from,
      least,
      most,
      tops,
      heights,
      gap,
      grab: { x: x - box.left, y: y - box.top },
      scroller,
      scrollStart: scroller?.scrollTop ?? 0,
      ghost,
      pointer: { x, y },
    };

    root.setAttribute("data-sorting", "");
    row.setAttribute("data-sort-slot", "");
    const glide = reducedMotion() ? "none" : `transform ${GLIDE_MS}ms ${EASE}`;
    for (const el of rows) el.style.transition = glide;
    // the copy rises a little as it leaves the list
    if (!reducedMotion())
      copy.animate([{ transform: "scale(1)" }, { transform: "scale(1.02)" }], {
        duration: 120,
        easing: EASE,
        fill: "forwards",
      });
    drag.frame = requestAnimationFrame(tick);
  }

  function move(x: number, y: number) {
    if (!drag) return;
    drag.pointer = { x, y };
    const { ghost, grab, from } = drag;
    // the copy keeps to the list's column: it only moves up and down
    const dy = y - grab.y - parseFloat(ghost.style.top);
    ghost.style.transform = `translate3d(0, ${dy}px, 0)`;

    // which place the hand is over, counted in the list: the hand, not the
    // copy's middle, so a tall card held by its head goes where it is held
    const rootTop = drag.root.getBoundingClientRect().top;
    const middle = y - rootTop;
    let to = 0;
    drag.rows.forEach((_, i) => {
      if (i !== from && drag!.tops[i] + drag!.heights[i] / 2 < middle) to++;
    });
    to = Math.min(drag.most, Math.max(drag.least, to));
    if (to !== drag.to) {
      drag.to = to;
      place();
    }
  }

  /** Rows between the old and the new place step aside; the slot moves */
  function place() {
    if (!drag) return;
    const { rows, from, to, heights, gap } = drag;
    const step = heights[from] + gap;
    let slot = 0;
    rows.forEach((el, i) => {
      if (i === from) return;
      let shift = 0;
      if (from < to && i > from && i <= to) {
        shift = -step;
        slot += heights[i] + gap;
      } else if (to < from && i >= to && i < from) {
        shift = step;
        slot -= heights[i] + gap;
      }
      el.style.transform = shift ? `translateY(${shift}px)` : "";
    });
    rows[from].style.transform = slot ? `translateY(${slot}px)` : "";
    // each row's place as it will be, for lists that number their rows
    rows.forEach((el, i) => {
      let at = i;
      if (i === from) at = to;
      else if (from < to && i > from && i <= to) at = i - 1;
      else if (to < from && i >= to && i < from) at = i + 1;
      el.querySelector("[data-sort-number]")?.setAttribute(
        "data-sort-at",
        String(at + 1),
      );
    });
    drag.ghost
      .querySelector("[data-sort-copy] [data-sort-number]")
      ?.setAttribute("data-sort-at", String(to + 1));
  }

  /** Each frame: scroll near the edges, and keep the place in step */
  function tick() {
    if (!drag) return;
    const { scroller, pointer } = drag;
    if (scroller) {
      const box = scroller.getBoundingClientRect();
      const top = pointer.y - box.top;
      const bottom = box.bottom - pointer.y;
      let speed = 0;
      if (top < EDGE_PX) speed = -EDGE_SPEED * (1 - Math.max(0, top) / EDGE_PX);
      else if (bottom < EDGE_PX)
        speed = EDGE_SPEED * (1 - Math.max(0, bottom) / EDGE_PX);
      if (speed) {
        scroller.scrollTop += speed;
        move(pointer.x, pointer.y);
      }
    }
    drag.frame = requestAnimationFrame(tick);
  }

  /** Release (commit) or put back: the copy settles, then the order goes */
  function finish(commit: boolean) {
    const current = drag;
    if (!current) return;
    drag = undefined;
    cancelAnimationFrame(current.frame ?? 0);
    const { rows, from, ghost, root } = current;
    const to = commit ? current.to : from;
    if (!commit) {
      current.to = from;
      drag = current;
      place();
      drag = undefined;
    }

    // where the slot is (or goes back to), in the window
    const rootTop = root.getBoundingClientRect().top;
    let target = current.tops[from];
    if (to > from)
      for (let i = from + 1; i <= to; i++)
        target += current.heights[i] + current.gap;
    else
      for (let i = to; i < from; i++)
        target -= current.heights[i] + current.gap;
    const dy = rootTop + target - parseFloat(ghost.style.top);

    const done = () => {
      for (const el of rows) {
        el.style.transition = "none";
        el.style.transform = "";
        el.querySelector("[data-sort-number]")?.removeAttribute("data-sort-at");
      }
      rows[from].removeAttribute("data-sort-slot");
      root.removeAttribute("data-sorting");
      ghost.remove();
      settling = false;
      if (to !== from) options.onMove(from, to);
      // transitions back on after the renderer placed the rows
      requestAnimationFrame(() => {
        for (const el of rows) el.style.transition = "";
      });
    };

    if (reducedMotion()) return done();
    settling = true;
    ghost.style.transition = `transform ${SETTLE_MS}ms ${EASE}`;
    ghost.style.transform = `translate3d(0, ${dy}px, 0)`;
    ghost
      .querySelector<HTMLElement>("[data-sort-copy]")
      ?.getAnimations()
      .forEach((a) => a.reverse());
    setTimeout(done, SETTLE_MS);
  }

  // ── input ─────────────────────────────────────────────────────────────

  function onPointerDown(this: HTMLElement, e: PointerEvent) {
    if (drag || !enabled()) return;
    const row = rowOf(e.target, this);
    if (!row) return;
    if (isTouchLike(e)) {
      if (hold.press(e)) fingerRow = row;
      return;
    }
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
      return;
    press = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, row };
  }

  function onPointerMove(e: PointerEvent) {
    if (press && e.pointerId === press.pointerId && !drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < MOUSE_DRAG_PX)
        return;
      const { row, x, y } = press;
      press = undefined;
      begin(row, e.pointerId, x, y);
      // no text gets selected on the way
      window.getSelection()?.removeAllRanges();
    }
    if (drag && e.pointerId === drag.pointerId) move(e.clientX, e.clientY);
  }

  function onPointerUp(e: PointerEvent) {
    if (press?.pointerId === e.pointerId) press = undefined;
    if (drag && e.pointerId === drag.pointerId && !isTouchLike(e)) finish(true);
  }

  function onPointerCancel(e: PointerEvent) {
    if (press?.pointerId === e.pointerId) press = undefined;
    if (drag && e.pointerId === drag.pointerId && !isTouchLike(e))
      finish(false);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape" && drag) {
      e.preventDefault();
      e.stopImmediatePropagation();
      finish(false);
    }
  }

  const onBlur = () => drag && finish(false);
  /** The browser's own drag (of a picture or text) never starts here */
  const onDragStart = (e: DragEvent) => e.preventDefault();

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("keydown", onKeyDown, { capture: true });
  window.addEventListener("blur", onBlur);

  return {
    /** Put on the list's root (the rows are its children) */
    listen(root: HTMLElement) {
      root.addEventListener("pointerdown", onPointerDown);
      root.addEventListener("dragstart", onDragStart);
      if (options.handle) root.setAttribute("data-sort-by-handle", "");
      const unwatch = hold.watch(root);
      return () => {
        root.removeEventListener("pointerdown", onPointerDown);
        root.removeEventListener("dragstart", onDragStart);
        unwatch?.();
      };
    },
    /** Whether a row is being moved */
    active: () => !!drag,
    dispose() {
      if (drag) finish(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("blur", onBlur);
      hold.dispose();
    },
  };
}

/** The lifted copy's frame: fixed on the page, it only moves */
const ghostClass = css({
  position: "fixed",
  zIndex: 1000,
  pointerEvents: "none",
  willChange: "transform",
});

/** The empty copy of the list around the lifted row: no box of its own */
const shellClass = css({
  margin: "0 !important",
  padding: "0 !important",
  border: "none !important",
  background: "none !important",
  boxShadow: "none !important",
  width: "100%",
  height: "100%",
});

/** The lifted copy: raised, a soft shadow and the accent ring */
const ghostBodyClass = css({
  width: "100% !important",
  height: "100%",
  margin: "0 !important",
  boxSizing: "border-box",
  background: "var(--z-bg-raised, var(--z-bg-input)) !important",
  // on the page's top layer it inherits nothing from the list
  color: "var(--z-fg-primary)",
  fontFamily: "inherit",
  boxShadow:
    "0 10px 28px rgba(0, 0, 0, 0.32), 0 0 0 1px color-mix(in srgb, var(--z-accent) 45%, transparent)",
  cursor: "grabbing",
  "& *": { cursor: "grabbing !important" },
});

/**
 * Put on the list's root: the slot, rows that do not react to the hand
 * while one moves, and a finger's resting row
 */
export const sortListStyles = css({
  "&[data-sorting]": {
    cursor: "grabbing",
    userSelect: "none",
    WebkitUserSelect: "none",
  },
  "&[data-sorting] *": { pointerEvents: "none" },
  "& > [data-sort-item]": {
    position: "relative",
    cursor: "grab",
    touchAction: "pan-y",
  },
  "& > [data-sort-item][data-sort-fixed], &[data-sort-by-handle] > [data-sort-item]":
    { cursor: "auto" },
  // the moving row's place: the accent slot, as in the channel list
  "& > [data-sort-slot] > *": { visibility: "hidden" },
  "& > [data-sort-slot]": {
    background:
      "color-mix(in srgb, var(--z-accent) 12%, transparent) !important",
    boxShadow:
      "inset 0 0 0 1.5px color-mix(in srgb, var(--z-accent) 55%, transparent)",
  },
  // a finger rests on a row: it rises a little, ready to move
  "& > [data-sort-lifted]": {
    transform: "scale(1.02)",
    boxShadow: "var(--z-elev-raised)",
    transition: `transform 120ms ${EASE}, box-shadow 120ms ${EASE}`,
    _motionReduce: { transition: "none" },
  },
  "@media (pointer: coarse)": {
    "& > [data-sort-item]": {
      WebkitTouchCallout: "none",
      WebkitUserSelect: "none",
      userSelect: "none",
    },
  },
});

import { batch, createSignal, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui/solid/macro";

import {
  TOUCH_HOLD_MS,
  TOUCH_MENU_MS,
  createTouchHold,
  isTouchLike,
} from "@revolt/ui/components/utils/touchHold";
import { floatingElements } from "@revolt/ui/directives/floating";

// the rules for a finger live in touchHold, shared with the channel list
export { TOUCH_HOLD_MS, TOUCH_MENU_MS };

/**
 * How far the pointer must travel before a press turns into a drag, so that
 * clicking a server still navigates to it
 */
const DRAG_THRESHOLD_PX = 5;

/**
 * Band at the top and bottom of the rail where a drag scrolls it
 */
const EDGE_SCROLL_PX = 48;

/**
 * Fastest edge scroll, in pixels per frame
 */
const EDGE_SCROLL_MAX = 14;

/**
 * How many pixels to scroll the rail by in one frame while dragging
 * @param y Pointer position
 * @param top Top of the scrolling area
 * @param bottom Bottom of the scrolling area
 * @returns Negative to scroll up, positive to scroll down, zero to stay
 */
export function edgeScrollStep(y: number, top: number, bottom: number) {
  const band = Math.min(EDGE_SCROLL_PX, (bottom - top) / 4);
  if (band <= 0) return 0;

  if (y < top + band) {
    return -Math.ceil(EDGE_SCROLL_MAX * Math.min(1, (top + band - y) / band));
  }

  if (y > bottom - band) {
    return Math.ceil(
      EDGE_SCROLL_MAX * Math.min(1, (y - (bottom - band)) / band),
    );
  }

  return 0;
}

/**
 * Portion of an entry, measured from its middle, which folds rather than
 * reorders when you drop on it
 */
const FOLD_BAND = 0.4;

/**
 * Space between two entries of the rail (railList's gap)
 */
export const RAIL_GAP_PX = 8;

/**
 * How long entries take to glide into their new places after a drop
 */
const SETTLE_MS = 200;

export type RailEntry = {
  id: string;

  /**
   * Folders can be reordered but not folded into one another
   */
  kind: "server" | "folder";

  /**
   * Folder this entry sits inside, when it is a member of an expanded one
   */
  parent?: string;
};

/**
 * How far to the side of the rail the pointer has to go before a drop is
 * treated as "somewhere else" and abandoned
 */
const CANCEL_MARGIN_PX = 80;

export type RailIntent =
  | { type: "fold"; target: string }
  | {
      type: "move";

      /**
       * Entry the dragged one would land in front of, or the end of the list
       */
      before: string | undefined;

      /**
       * Folder it would land inside, if any
       */
      parent: string | undefined;
    };

/**
 * What the rail draws to show where a drop lands, in viewport pixels: a line
 * between two entries, or a ring around the entry a drop folds into
 */
export type RailMarker =
  | { type: "line"; x: number; y: number; width: number }
  | { type: "ring"; x: number; y: number; width: number; height: number };

/**
 * The two entries a reorder would land between: they step apart a little so
 * the line has room
 */
export type RailParting = { above?: string; below?: string };

type Box = {
  entry: RailEntry;
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/**
 * Drag handling for the server rail
 *
 * The rail deliberately does not rearrange itself while you drag: entries stay
 * where they are and an indicator shows where the drop will land. That is what
 * makes dropping *onto* an entry possible at all, since an entry which steps
 * out of the way as you approach can never be a target. Only the two
 * neighbours of a reorder step apart a few pixels, and the boxes are measured
 * once when the drag starts, so that small step never moves the target.
 */
export function createRailDrag(options: {
  entries: () => RailEntry[];
  container: () => HTMLElement | undefined;
  disabled?: () => boolean;
  /**
   * Skip the glide into place after a drop
   */
  reducedMotion?: () => boolean;
  /**
   * Name to read out when announcing what is being moved
   */
  label?: (id: string) => string | undefined;
  onFold: (target: string, incoming: string) => void;
  onMove: (
    moved: string,
    before: string | undefined,
    parent: string | undefined,
  ) => void;
}) {
  const { t } = useLingui();

  const elements = new Map<string, HTMLElement>();

  const [dragging, setDragging] = createSignal<string>();
  const [carrying, setCarrying] = createSignal<string>();
  const [status, setStatus] = createSignal("");
  const [intent, setIntent] = createSignal<RailIntent>();
  const [pointer, setPointer] = createSignal<{ x: number; y: number }>();
  const [marker, setMarker] = createSignal<RailMarker>();
  const [parting, setParting] = createSignal<RailParting>({});
  /**
   * How far each entry is moved to open the slot where the drop lands, as
   * the channel list does: the entries between the dragged one's place and
   * the slot glide aside by the dragged entry's height (owner, 2026-11-29:
   * "move like the channels do")
   */
  const [shifts, setShifts] = createSignal<ReadonlyMap<string, number>>(
    new Map(),
  );
  /** Set for the frame a drop lands in: entries take their place at once */
  const [instant, setInstant] = createSignal(false);

  /**
   * Where the press landed inside the entry, and the entry's size, so the
   * dragged copy stays under the pointer exactly where it was picked up
   */
  let grab = { x: 24, y: 24, width: 48, height: 48 };

  /**
   * Boxes measured when the drag started, and the scroll they were taken at
   */
  let layout: Map<string, Box> | undefined;
  let layoutScroll = 0;

  const [lifted, setLifted] = createSignal<string>();

  let armed:
    | {
        id: string;
        x: number;
        y: number;
        pointerId: number;
        touch: boolean;
      }
    | undefined;

  // a finger: rest to lift, then move to drag; rest still for the menu
  const hold = createTouchHold({
    menuTarget: () => (armed ? elements.get(armed.id) : undefined),
    onLift: () => armed && setLifted(armed.id),
    onDragStart: () => armed && begin(armed.id),
    onEnd: (how, dragged) => {
      if (how === "release" && dragged) drop();
      else reset();
    },
  });

  let scroller: HTMLElement | undefined;
  let scrollFrame: number | undefined;

  /**
   * Nearest scrolling box around the rail
   */
  function findScroller() {
    let el = options.container()?.parentElement ?? undefined;
    while (el) {
      const { overflowY } = getComputedStyle(el);
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        el.scrollHeight > el.clientHeight
      )
        return el;
      el = el.parentElement ?? undefined;
    }
  }

  /**
   * Scroll the rail while a dragged entry is held near its top or bottom
   */
  function edgeScroll() {
    scrollFrame = undefined;
    const pos = pointer();
    if (!dragging() || !pos) return;

    scroller ??= findScroller();
    if (!scroller) return;

    const { top, bottom } = scroller.getBoundingClientRect();
    const step = edgeScrollStep(pos.y, top, bottom);
    if (!step) return;

    const before = scroller.scrollTop;
    scroller.scrollTop += step;
    if (scroller.scrollTop !== before) {
      scrollFrame = requestAnimationFrame(edgeScroll);
    }
  }

  function startEdgeScroll() {
    if (
      scrollFrame === undefined &&
      typeof requestAnimationFrame === "function"
    )
      scrollFrame = requestAnimationFrame(edgeScroll);
  }

  /**
   * Work out what dropping at the given position would do
   *
   * Boxes are measured fresh each time so that scrolling the rail mid-drag
   * doesn't leave us aiming at where things used to be.
   * @param y Pointer position
   * @param held Entry being dragged
   */
  function intentAt(
    x: number,
    y: number,
    held: string,
  ): RailIntent | undefined {
    const rail = options.container()?.getBoundingClientRect();
    if (
      rail &&
      (x < rail.left - CANCEL_MARGIN_PX || x > rail.right + CANCEL_MARGIN_PX)
    ) {
      return undefined;
    }

    const source = options.entries().find((entry) => entry.id === held);

    const boxes = measure();

    if (!boxes.length)
      return { type: "move", before: undefined, parent: undefined };

    // a folder can be moved around the list but never into anything
    const canFold = source?.kind === "server";
    const canNest = source?.kind === "server";

    /**
     * Work out what landing in front of the given position means
     * @param index Position within the visible list
     */
    const insertAt = (index: number): RailIntent => {
      let neighbour = boxes[index];

      // a folder dropped among another folder's servers belongs after them
      while (neighbour && !canNest && neighbour.entry.parent) {
        neighbour = boxes[boxes.indexOf(neighbour) + 1];
      }

      return {
        type: "move",
        before: neighbour?.entry.id,
        parent: neighbour?.entry.parent,
      };
    };

    for (const [index, { entry, top, bottom }] of boxes.entries()) {
      // in the gap above this entry (or above the first one): never the end
      // of the list, which is where a drop in a gap used to land
      if (y < top) return insertAt(index);
      if (y > bottom) continue;

      const offset = (y - top) / (bottom - top || 1);

      // the middle of an entry folds, the edges insert either side of it;
      // servers already inside a folder are only ever reordered
      if (
        entry.id !== held &&
        canFold &&
        !entry.parent &&
        Math.abs(offset - 0.5) < FOLD_BAND / 2
      ) {
        return { type: "fold", target: entry.id };
      }

      return insertAt(offset >= 0.5 ? index + 1 : index);
    }

    // below the last entry
    return { type: "move", before: undefined, parent: undefined };
  }

  /**
   * Boxes of the entries on screen, in list order
   *
   * Taken from the measurement made when the drag started, moved by however
   * far the rail has scrolled since, so the neighbours stepping apart (or the
   * dragged entry fading) never moves what the pointer is aiming at.
   */
  function measure(): Box[] {
    const drift = (scroller?.scrollTop ?? layoutScroll) - layoutScroll;

    return options.entries().flatMap((entry) => {
      const known = layout?.get(entry.id);
      if (known) {
        return [
          {
            ...known,
            entry,
            top: known.top - drift,
            bottom: known.bottom - drift,
          },
        ];
      }

      const el = elements.get(entry.id);
      if (!el) return [];
      const { top, bottom, left, right } = el.getBoundingClientRect();
      return [{ entry, top, bottom, left, right }];
    });
  }

  /**
   * Measure every entry once, as the drag starts
   */
  function snapshot() {
    layout = undefined;
    scroller = findScroller();
    layoutScroll = scroller?.scrollTop ?? 0;
    layout = new Map(measure().map((box) => [box.entry.id, box]));
  }

  /**
   * Whether dropping with this intent would leave everything as it is
   * @param held Entry being dragged
   * @param landed What the drop would do
   */
  function isNoop(held: string, landed: RailIntent) {
    if (landed.type === "fold") return landed.target === held;

    const source = options.entries().find((entry) => entry.id === held);
    return (
      landed.parent === source?.parent &&
      (landed.before === held || sitsBefore(held, landed.before))
    );
  }

  /**
   * Work out the line or ring for an intent, and which entries step apart
   * @param held Entry being dragged
   * @param landed What the drop would do
   */
  function show(held: string, landed: RailIntent | undefined) {
    if (!landed || isNoop(held, landed)) {
      setMarker(undefined);
      setParting({});
      setShifts(new Map());
      return;
    }

    const boxes = measure();

    if (landed.type === "fold") {
      const box = boxes.find((row) => row.entry.id === landed.target);
      setParting({});
      // folding: the list stays as it is and only the target is ringed
      setShifts(new Map());
      if (!box) return setMarker(undefined);

      const size = Math.min(48, box.bottom - box.top);
      setMarker({
        type: "ring",
        x: (box.left + box.right - size) / 2,
        y: (box.top + box.bottom - size) / 2,
        width: size,
        height: size,
      });
      return;
    }

    // the dragged entry, with the servers of an open folder it carries
    const from = boxes.findIndex((row) => row.entry.id === held);
    if (from === -1) {
      setMarker(undefined);
      setShifts(new Map());
      return;
    }
    let to = from;
    while (boxes[to + 1]?.entry.parent === held) to++;
    const slot = boxes[to].bottom - boxes[from].top + RAIL_GAP_PX;

    const at =
      landed.before === undefined
        ? boxes.length
        : boxes.findIndex((row) => row.entry.id === landed.before);
    if (at === -1) {
      setMarker(undefined);
      setShifts(new Map());
      return;
    }

    // no line: the slot itself shows where the drop lands
    setMarker(undefined);
    setParting({});
    const next = new Map<string, number>();
    if (at > to + 1) {
      // moving down: everything between moves up into the dragged place
      for (const row of boxes.slice(to + 1, at)) next.set(row.entry.id, -slot);
    } else if (at < from) {
      // moving up: everything between moves down to open the slot
      for (const row of boxes.slice(at, from)) next.set(row.entry.id, slot);
    }
    setShifts(next);
  }

  /**
   * Turn a press into a drag
   * @param id Entry being dragged
   * @param pointerId Pointer to keep for the rest of the drag
   */
  function begin(id: string, pointerId?: number) {
    snapshot();
    setDragging(id);

    // the tooltip opened by hovering the entry would sit on top of the drag
    for (const element of floatingElements()) {
      if (element.show()?.tooltip) element.hide();
    }

    // a mouse keeps the pointer to itself: no other entry's tooltip or hover
    // lights up as the drag passes over it (a finger already works this way)
    const el = elements.get(id);
    if (pointerId !== undefined && el?.setPointerCapture) {
      try {
        el.setPointerCapture(pointerId);
      } catch {
        // the pointer has already gone
      }
    }
  }

  /**
   * Where every entry is drawn right now
   */
  function positions() {
    const out = new Map<string, DOMRect>();
    for (const [id, el] of elements) out.set(id, el.getBoundingClientRect());
    return out;
  }

  /**
   * Glide entries from where they were drawn to where they are now, so the
   * list never jumps when the order changes
   * @param first Where each entry was drawn before
   */
  function settle(first: Map<string, DOMRect>) {
    if (options.reducedMotion?.()) return;

    for (const [id, el] of elements) {
      const from = first.get(id);
      if (!from || typeof el.animate !== "function") continue;

      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (!dx && !dy) continue;

      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: SETTLE_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    }
  }

  /**
   * Change the order, then let the entries glide to their new places
   * @param change What to do
   * @param from Where the moved entry starts from, when not its own place
   */
  function apply(
    change: () => void,
    from?: { id: string; rect: DOMRect },
    only?: string,
  ) {
    const first = positions();
    if (from) first.set(from.id, from.rect);
    // a drag already showed the new order: only the dropped entry moves
    if (only)
      for (const id of [...first.keys()]) if (id !== only) first.delete(id);

    // one write to the settings, however many stores the move touches
    batch(change);
    settle(first);
  }

  function drop() {
    const held = dragging();
    const landed = intent();
    const ghost = ghostBox();

    // the entries already stand where the new order puts them: they take
    // their places without gliding back first, and only the dropped entry
    // moves, from under the pointer into its slot
    setInstant(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));

    reset();

    if (!held || !landed || isNoop(held, landed)) return;

    // the dropped entry glides from under the pointer into its slot
    const from = ghost && {
      id: held,
      rect: { left: ghost.x, top: ghost.y } as DOMRect,
    };

    if (landed.type === "fold") {
      apply(() => options.onFold(landed.target, held), from);
      return;
    }

    apply(() => options.onMove(held, landed.before, landed.parent), from, held);
  }

  /**
   * Where the dragged copy of the entry is drawn
   */
  function ghostBox() {
    const pos = pointer();
    if (!pos || !dragging()) return undefined;
    return {
      x: pos.x - grab.x,
      y: pos.y - grab.y,
      width: grab.width,
      height: grab.height,
    };
  }

  function sitsBefore(id: string, before: string | undefined) {
    const entries = options.entries();
    const at = entries.findIndex((entry) => entry.id === id);
    if (at === -1) return false;

    let next = at + 1;
    while (next < entries.length && entries[next].parent === id) {
      next++;
    }

    return before === undefined
      ? next === entries.length
      : entries[next]?.id === before;
  }

  function siblings(parent: string | undefined) {
    return options.entries().filter((entry) => entry.parent === parent);
  }

  function announce(message: string) {
    setStatus(message);
  }

  function name(id: string) {
    return options.label?.(id) ?? t`Server`;
  }

  function refocus(id: string) {
    requestAnimationFrame(() => {
      const el = elements.get(id);
      const focusable = el?.querySelector<HTMLElement>("a, button") ?? el;
      focusable?.focus();
    });
  }

  function shift(id: string, direction: -1 | 1) {
    const parent = options.entries().find((entry) => entry.id === id)?.parent;
    const list = siblings(parent);
    const at = list.findIndex((entry) => entry.id === id);

    const to = at + direction;
    if (at === -1 || to < 0 || to >= list.length) {
      announce(
        direction < 0
          ? t`${name(id)} is already at the top`
          : t`${name(id)} is already at the bottom`,
      );
      return;
    }

    const before = direction < 0 ? list[to].id : list[to + 1]?.id;

    apply(() => options.onMove(id, before, parent));
    announce(t`${name(id)} moved to position ${to + 1} of ${list.length}`);
    refocus(id);
  }

  function reset() {
    hold.cancel();
    if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
    scrollFrame = undefined;
    scroller = undefined;
    layout = undefined;
    armed = undefined;
    batch(() => {
      setLifted(undefined);
      setDragging(undefined);
      setIntent(undefined);
      setPointer(undefined);
      setMarker(undefined);
      setParting({});
      setShifts(new Map());
    });
  }

  function onPointerMove(e: PointerEvent) {
    if (armed && e.pointerId !== armed.pointerId) return;
    // a finger's press is started by the hold, not by a few pixels
    if (armed?.touch && !dragging()) return;

    if (armed && !dragging()) {
      const moved = Math.hypot(e.clientX - armed.x, e.clientY - armed.y);
      if (moved < DRAG_THRESHOLD_PX) return;

      begin(armed.id, armed.pointerId);
    }

    const held = dragging();
    if (!held) return;

    e.preventDefault();
    aim(held, e.clientX, e.clientY);
    startEdgeScroll();
  }

  /**
   * Keep the click that follows a press from opening the link
   * @param ms How long to wait for it (a finger's click comes later)
   */
  function swallowNextClick(ms: number) {
    window.addEventListener("click", swallowClick, { capture: true });
    setTimeout(() => {
      window.removeEventListener("click", swallowClick, { capture: true });
    }, ms);
  }

  function onPointerUp(e: PointerEvent) {
    // a finger's press ends in the hold (drop, menu or nothing)
    if (armed?.touch) return;
    if (armed && e.pointerId !== armed.pointerId) return;

    if (dragging()) {
      swallowNextClick(0);
      drop();
      return;
    }

    reset();
  }

  /**
   * The browser took the press: put it back
   */
  function onPointerCancel(e: PointerEvent) {
    if (armed?.touch) return;
    if (armed && e.pointerId !== armed.pointerId) return;
    reset();
  }

  /**
   * A right-click during a mouse drag stays away (a finger's press keeps
   * the browser's menu away in the hold)
   */
  function onContextMenu(e: Event) {
    if (!dragging() || armed?.touch) return;

    e.preventDefault();
    e.stopPropagation();
  }

  function swallowClick(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    window.removeEventListener("click", swallowClick, { capture: true });
  }

  // Drop keyboard selection if window loses focus
  function onWindowBlur() {
    const held = carrying();
    if (!held) return;

    setCarrying(undefined);
    announce(t`${name(held)} dropped`);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape" && dragging()) {
      e.preventDefault();
      reset();
    }
  }

  /**
   * Follow the pointer: where the copy is drawn and what a drop would do
   */
  function aim(held: string, x: number, y: number) {
    const landed = intentAt(x, y, held);
    batch(() => {
      setPointer({ x, y });
      setIntent(landed);
      show(held, landed);
    });
  }

  function onScroll() {
    const held = dragging();
    const pos = pointer();
    if (!held || !pos) return;
    aim(held, pos.x, pos.y);
  }

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("contextmenu", onContextMenu, { capture: true });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("blur", onWindowBlur);
  // Capture and passive are required here. Capture because scroll events don't bubble
  // and passive because the handler doesn't prevent scrolling.
  window.addEventListener("scroll", onScroll, { capture: true, passive: true });

  onCleanup(() => {
    window.removeEventListener("click", swallowClick, { capture: true });
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("contextmenu", onContextMenu, {
      capture: true,
    });
    reset();
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("blur", onWindowBlur);
    window.removeEventListener("scroll", onScroll, { capture: true });
    hold.dispose();
  });

  // a lifted entry has to stop the page scrolling under the finger: one
  // non-passive touch move listener, on the rail list itself (not one per
  // entry, and not on the scroll container around it). The price: a gesture
  // that starts on the rail waits for the page's script to answer its first
  // touch move before the browser scrolls.
  onMount(() => {
    const rail = options.container();
    if (rail) onCleanup(hold.watch(rail));
  });

  return {
    /**
     * Entry currently being dragged, if any
     */
    dragging,

    /**
     * Entry picked up with the keyboard, if any
     */
    carrying,

    /**
     * Entry a finger has rested on long enough to be dragged, if any
     */
    lifted,

    /**
     * Running commentary for a live region
     */
    status,

    /**
     * Handle a key press on an entry, giving keyboard users a way to reorder
     * @param id Entry id
     * @param e Keyboard event
     */
    keys(id: string, e: KeyboardEvent) {
      if (options.disabled?.()) return;

      const held = carrying();

      if (e.key === " ") {
        e.preventDefault();

        if (held === id) {
          setCarrying(undefined);
          announce(t`${name(id)} dropped`);
        } else {
          setCarrying(id);
          announce(
            t`${name(id)} picked up, use the arrow keys to move it and space to drop it`,
          );
        }

        return;
      }

      if (held !== id) return;

      if (e.key === "Escape") {
        e.preventDefault();
        setCarrying(undefined);
        announce(t`${name(id)} dropped`);
        return;
      }

      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        shift(id, e.key === "ArrowUp" ? -1 : 1);
      }
    },

    /**
     * What dropping right now would do
     */
    intent,

    /**
     * Where the pointer is while dragging
     */
    pointer,

    /**
     * Box the dragged copy of the entry is drawn in, if dragging
     */
    ghost: ghostBox,

    /**
     * Line or ring showing where the drop lands, if it changes anything
     */
    marker,

    /**
     * Whether an entry steps up or down to make room for the line
     * @param id Entry id
     */
    parted(id: string): "up" | "down" | undefined {
      const { above, below } = parting();
      return id === above ? "up" : id === below ? "down" : undefined;
    },

    /**
     * How many pixels an entry is moved to open the drop's slot, if any
     * @param id Entry id
     */
    offset(id: string): number | undefined {
      return shifts().get(id);
    },

    /**
     * Whether entries take their places at once (the frame a drop lands)
     */
    instant,

    /**
     * Track an entry's element so it can be measured
     * @param id Entry id
     * @param el Element
     */
    register(id: string, el: HTMLElement) {
      elements.set(id, el);
      // a redrawn entry may register its new element before the old one goes
      onCleanup(() => {
        if (elements.get(id) === el) elements.delete(id);
      });
    },

    /**
     * Begin watching for a drag on the given entry
     * @param id Entry id
     * @param e Pointer event
     */
    press(id: string, e: PointerEvent) {
      if (options.disabled?.() || e.button || !e.isPrimary) return;

      reset();
      // a pen (an Apple Pencil) scrolls the rail like a finger: same hold
      const touch = isTouchLike(e);

      const box = elements.get(id)?.getBoundingClientRect();
      if (box) {
        grab = {
          x: e.clientX - box.left,
          y: e.clientY - box.top,
          width: box.width,
          height: box.height,
        };
      }
      armed = {
        id,
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
        touch,
      };

      if (touch) hold.press(e);
    },
  };
}

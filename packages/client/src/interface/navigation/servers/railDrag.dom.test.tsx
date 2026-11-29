import { createRoot } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addLongPressListener } from "@revolt/ui/directives/longPress";

import {
  TOUCH_HOLD_MS,
  TOUCH_MENU_MS,
  createRailDrag,
  edgeScrollStep,
} from "./railDrag";

vi.mock("@lingui/solid/macro", () => ({ useLingui: () => ({ t: String }) }));
// the macro is compiled to this hook; a message descriptor reads as its text
vi.mock("@lingui/solid", () => {
  const text = (d: unknown) =>
    typeof d === "string" ? d : ((d as { message?: string }).message ?? "");
  return { useLingui: () => ({ t: text, _: text, i18n: { _: text } }) };
});

// jsdom has no PointerEvent: a mouse event with the pointer fields will do
if (typeof globalThis.PointerEvent === "undefined") {
  class PointerEventShim extends MouseEvent {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? "mouse";
      this.isPrimary = init.isPrimary ?? true;
    }
  }
  globalThis.PointerEvent = PointerEventShim as unknown as typeof PointerEvent;
}

type Drag = ReturnType<typeof createRailDrag>;

let dispose: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.useRealTimers();
  document.body.innerHTML = "";
});

/**
 * Two servers stacked in a rail, each 48 px tall with an 8 px gap
 */
function mount() {
  const rail = document.createElement("div");
  document.body.appendChild(rail);

  const rows = new Map<string, HTMLElement>();
  const layout: Record<string, number> = { a: 0, b: 56, c: 112 };
  for (const id of ["a", "b", "c"]) {
    const el = document.createElement("div");
    el.dataset.id = id;
    const link = document.createElement("a");
    link.href = `/server/${id}`;
    el.appendChild(link);
    el.getBoundingClientRect = () =>
      ({
        top: layout[id],
        bottom: layout[id] + 48,
        left: 12,
        right: 60,
        height: 48,
        width: 48,
      }) as DOMRect;
    rail.appendChild(el);
    rows.set(id, el);
  }
  rail.getBoundingClientRect = () =>
    ({ top: 0, bottom: 400, left: 0, right: 72, height: 400 }) as DOMRect;

  const onMove = vi.fn();
  const onFold = vi.fn();
  let drag!: Drag;

  createRoot((done) => {
    dispose = done;
    drag = createRailDrag({
      entries: () => [
        { id: "a", kind: "server" },
        { id: "b", kind: "server" },
        { id: "c", kind: "server" },
      ],
      container: () => rail,
      onMove,
      onFold,
    });
    for (const [id, el] of rows) drag.register(id, el);
  });

  return { drag, rows, onMove, onFold };
}

function pointer(
  type: string,
  x: number,
  y: number,
  pointerType: "touch" | "mouse" | "pen" = "touch",
) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    pointerType,
    pointerId: pointerType === "mouse" ? 1 : 7,
    isPrimary: true,
    button: 0,
  });
}

/** Press on an entry the way the rail does (the element sees it first) */
function press(
  drag: Drag,
  el: HTMLElement,
  id: string,
  x: number,
  y: number,
  pointerType: "touch" | "mouse" | "pen" = "touch",
) {
  const event = pointer("pointerdown", x, y, pointerType);
  el.dispatchEvent(event);
  drag.press(id, event);
  return event;
}

function touchMove(el: HTMLElement) {
  const event = new Event("touchmove", { bubbles: true, cancelable: true });
  el.dispatchEvent(event);
  return event;
}

describe("rail drag with a finger", () => {
  it("a short tap does not drag and lets the link open", () => {
    const { drag, rows, onMove } = mount();
    const row = rows.get("a")!;
    press(drag, row, "a", 36, 24);

    vi.advanceTimersByTime(100);
    window.dispatchEvent(pointer("pointerup", 36, 24));

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    row.querySelector("a")!.dispatchEvent(click);

    expect(drag.dragging()).toBeUndefined();
    expect(drag.lifted()).toBeUndefined();
    expect(click.defaultPrevented).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("moving before the hold ends is a scroll, not a drag", () => {
    const { drag, rows } = mount();
    const row = rows.get("a")!;
    press(drag, row, "a", 36, 24);

    window.dispatchEvent(pointer("pointermove", 36, 60));
    const move = touchMove(row);
    vi.advanceTimersByTime(TOUCH_MENU_MS + 100);

    expect(move.defaultPrevented).toBe(false);
    expect(drag.lifted()).toBeUndefined();
    expect(drag.dragging()).toBeUndefined();
  });

  it("a long press lifts the entry, then moving drags it and the drop reorders", () => {
    const { drag, rows, onMove } = mount();
    const row = rows.get("a")!;
    press(drag, row, "a", 36, 24);

    vi.advanceTimersByTime(TOUCH_HOLD_MS);
    expect(drag.lifted()).toBe("a");

    // the page must not scroll under the finger from here on
    expect(touchMove(row).defaultPrevented).toBe(true);

    window.dispatchEvent(pointer("pointermove", 36, 120));
    window.dispatchEvent(pointer("pointermove", 36, 165));
    expect(drag.dragging()).toBe("a");

    window.dispatchEvent(pointer("pointerup", 36, 165));
    expect(onMove).toHaveBeenCalledWith("a", undefined, undefined);
    expect(drag.dragging()).toBeUndefined();
    expect(drag.lifted()).toBeUndefined();
  });

  it("a long press without moving opens the app's menu and not the link", () => {
    const { drag, rows, onMove } = mount();
    const row = rows.get("b")!;
    const menu = vi.fn();
    row.addEventListener("contextmenu", menu);

    press(drag, row, "b", 36, 80);
    vi.advanceTimersByTime(TOUCH_MENU_MS);

    expect(menu).toHaveBeenCalledTimes(1);
    expect(drag.dragging()).toBeUndefined();

    window.dispatchEvent(pointer("pointerup", 36, 80));
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    row.querySelector("a")!.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("releasing a lifted entry without moving opens the menu once", () => {
    const { drag, rows } = mount();
    const row = rows.get("b")!;
    const menu = vi.fn();
    row.addEventListener("contextmenu", menu);

    press(drag, row, "b", 36, 80);
    vi.advanceTimersByTime(TOUCH_HOLD_MS + 20);
    window.dispatchEvent(pointer("pointerup", 36, 80));
    vi.advanceTimersByTime(TOUCH_MENU_MS);

    expect(menu).toHaveBeenCalledTimes(1);
  });

  it("dragging after the menu opened closes it again and moves the entry", () => {
    const { drag, rows, onMove } = mount();
    const row = rows.get("a")!;
    const menu = vi.fn();
    row.addEventListener("contextmenu", menu);

    press(drag, row, "a", 36, 24);
    vi.advanceTimersByTime(TOUCH_MENU_MS + 200);
    expect(menu).toHaveBeenCalledTimes(1);

    window.dispatchEvent(pointer("pointermove", 36, 165));
    // a second menu event toggles the open menu shut
    expect(menu).toHaveBeenCalledTimes(2);
    expect(drag.dragging()).toBe("a");

    window.dispatchEvent(pointer("pointerup", 36, 165));
    expect(onMove).toHaveBeenCalledWith("a", undefined, undefined);
  });

  it("keeps the browser's own long-press menu away while a finger is down", () => {
    const { drag, rows } = mount();
    const row = rows.get("a")!;
    const menu = vi.fn();
    row.addEventListener("contextmenu", menu);

    press(drag, row, "a", 36, 24);
    // what Android sends on a long press
    const native = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    row.dispatchEvent(native);

    expect(native.defaultPrevented).toBe(true);
    expect(menu).not.toHaveBeenCalled();
  });

  it("claims the press so the shared long-press menu does not fire as well", () => {
    const { drag, rows } = mount();
    const row = rows.get("a")!;
    const shared = vi.fn();
    const stop = addLongPressListener(row, shared);

    press(drag, row, "a", 36, 24);
    vi.advanceTimersByTime(1000);
    window.dispatchEvent(pointer("pointerup", 36, 24));

    expect(shared).not.toHaveBeenCalled();
    stop();
  });

  it("still holds the page when the touched node is redrawn mid-press", () => {
    const { drag, rows } = mount();
    const row = rows.get("a")!;
    const icon = document.createElement("span");
    row.querySelector("a")!.appendChild(icon);

    // the finger lands on the icon inside the entry
    const down = pointer("pointerdown", 36, 24);
    icon.dispatchEvent(down);
    drag.press("a", down);
    vi.advanceTimersByTime(TOUCH_HOLD_MS);

    // the icon is replaced (a menu opening or closing redraws it): touch
    // events keep going to the old node, which no longer reaches the entry
    icon.remove();
    expect(touchMove(icon).defaultPrevented).toBe(true);
  });

  it("a cancelled touch puts the entry back without a drop", () => {
    const { drag, rows, onMove } = mount();
    const row = rows.get("a")!;
    press(drag, row, "a", 36, 24);
    vi.advanceTimersByTime(TOUCH_HOLD_MS);
    window.dispatchEvent(pointer("pointermove", 36, 165));
    window.dispatchEvent(pointer("pointercancel", 36, 165));

    expect(onMove).not.toHaveBeenCalled();
    expect(drag.dragging()).toBeUndefined();
  });
});

describe("rail drag with a pen", () => {
  const coarse = (on: boolean) => {
    window.matchMedia = ((query: string) => ({
      matches: on && query.includes("coarse"),
    })) as unknown as typeof window.matchMedia;
  };

  afterEach(() => coarse(false));

  it("a pen on a drawing tablet drags at once, like a mouse", () => {
    coarse(false);
    const { drag, rows, onMove } = mount();
    press(drag, rows.get("c")!, "c", 36, 130, "pen");
    window.dispatchEvent(pointer("pointermove", 36, 120, "pen"));
    window.dispatchEvent(pointer("pointermove", 36, 4, "pen"));
    expect(drag.dragging()).toBe("c");
    window.dispatchEvent(pointer("pointerup", 36, 4, "pen"));
    expect(onMove).toHaveBeenCalledWith("c", "a", undefined);
  });

  it("an Apple Pencil rests to lift, like a finger", () => {
    coarse(true);
    const { drag, rows, onMove } = mount();
    press(drag, rows.get("c")!, "c", 36, 130, "pen");
    // a pen that moves at once scrolls; resting lifts
    vi.advanceTimersByTime(TOUCH_HOLD_MS);
    expect(drag.lifted()).toBe("c");

    window.dispatchEvent(pointer("pointermove", 36, 60, "pen"));
    window.dispatchEvent(pointer("pointermove", 36, 4, "pen"));
    window.dispatchEvent(pointer("pointerup", 36, 4, "pen"));
    expect(onMove).toHaveBeenCalledWith("c", "a", undefined);
  });
});

describe("rail drag with a mouse", () => {
  it("drags at once after a few pixels and still reorders", () => {
    const { drag, rows, onMove } = mount();
    press(drag, rows.get("c")!, "c", 36, 130, "mouse");

    window.dispatchEvent(pointer("pointermove", 36, 120, "mouse"));
    window.dispatchEvent(pointer("pointermove", 36, 4, "mouse"));
    expect(drag.dragging()).toBe("c");

    window.dispatchEvent(pointer("pointerup", 36, 4, "mouse"));
    expect(onMove).toHaveBeenCalledWith("c", "a", undefined);
  });

  it("leaves right-click to the app's menu while not dragging", () => {
    const { drag, rows } = mount();
    const row = rows.get("a")!;
    press(drag, row, "a", 36, 24, "mouse");
    window.dispatchEvent(pointer("pointerup", 36, 24, "mouse"));

    const native = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    const menu = vi.fn();
    row.addEventListener("contextmenu", menu);
    row.dispatchEvent(native);
    expect(menu).toHaveBeenCalledTimes(1);
  });
});

describe("edge scrolling", () => {
  it("scrolls up near the top, down near the bottom, not in between", () => {
    expect(edgeScrollStep(4, 0, 400)).toBeLessThan(0);
    expect(edgeScrollStep(396, 0, 400)).toBeGreaterThan(0);
    expect(edgeScrollStep(200, 0, 400)).toBe(0);
    // nearer the edge is faster
    expect(Math.abs(edgeScrollStep(2, 0, 400))).toBeGreaterThan(
      Math.abs(edgeScrollStep(30, 0, 400)),
    );
  });
});

describe("where a drop lands", () => {
  /** Mouse drag of an entry to a spot, without letting go */
  function hover(
    drag: Drag,
    el: HTMLElement,
    id: string,
    from: number,
    y: number,
  ) {
    press(drag, el, id, 36, from, "mouse");
    window.dispatchEvent(pointer("pointermove", 36, from + 10, "mouse"));
    window.dispatchEvent(pointer("pointermove", 36, y, "mouse"));
  }

  it("the gap between two entries lands between them, not at the end", () => {
    const { drag, rows, onMove } = mount();
    hover(drag, rows.get("c")!, "c", 130, 52);

    expect(drag.intent()).toEqual({
      type: "move",
      before: "b",
      parent: undefined,
    });

    window.dispatchEvent(pointer("pointerup", 36, 52, "mouse"));
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith("c", "b", undefined);
  });

  it("opens the slot: the entries in between glide aside, no line", () => {
    const { drag, rows } = mount();
    // c up into the gap between a and b: b glides down by c's height + gap
    hover(drag, rows.get("c")!, "c", 130, 52);

    expect(drag.intent()).toEqual({
      type: "move",
      before: "b",
      parent: undefined,
    });
    expect(drag.marker()).toBeUndefined();
    expect(drag.offset("b")).toBe(56);
    expect(drag.offset("a")).toBeUndefined();
    expect(drag.offset("c")).toBeUndefined();
  });

  it("moving down, the entries in between glide up into its place", () => {
    const { drag, rows } = mount();
    // a down past the middle of c: b and c move up one place
    hover(drag, rows.get("a")!, "a", 24, 150);

    expect(drag.intent()).toEqual({
      type: "move",
      before: undefined,
      parent: undefined,
    });
    expect(drag.offset("b")).toBe(-56);
    expect(drag.offset("c")).toBe(-56);
    expect(drag.offset("a")).toBeUndefined();
  });

  it("shows nothing where the drop would change nothing", () => {
    const { drag, rows, onMove } = mount();
    // c's own place: just below b
    hover(drag, rows.get("c")!, "c", 130, 108);

    expect(drag.marker()).toBeUndefined();
    expect(drag.offset("b")).toBeUndefined();

    window.dispatchEvent(pointer("pointerup", 36, 108, "mouse"));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("the middle of another server rings it, and the drop folds", () => {
    const { drag, rows, onFold } = mount();
    hover(drag, rows.get("c")!, "c", 130, 24);

    expect(drag.intent()).toEqual({ type: "fold", target: "a" });
    expect(drag.marker()).toEqual({
      type: "ring",
      x: 12,
      y: 0,
      width: 48,
      height: 48,
    });
    expect(drag.parted("a")).toBeUndefined();

    window.dispatchEvent(pointer("pointerup", 36, 24, "mouse"));
    expect(onFold).toHaveBeenCalledWith("a", "c");
  });

  it("aims at where entries were when the drag started, not where they step to", () => {
    const { drag, rows } = mount();
    hover(drag, rows.get("c")!, "c", 130, 52);

    // b steps down 4px to make room: its box must not move the target
    rows.get("b")!.getBoundingClientRect = () =>
      ({ top: 60, bottom: 108, left: 12, right: 60, height: 48 }) as DOMRect;
    window.dispatchEvent(pointer("pointermove", 36, 58, "mouse"));

    expect(drag.intent()).toEqual({
      type: "move",
      before: "b",
      parent: undefined,
    });
  });

  it("the dragged copy keeps the spot it was picked up by", () => {
    const { drag, rows } = mount();
    // c is drawn from (12, 112): picked up 24px in and 18px down
    hover(drag, rows.get("c")!, "c", 130, 4);

    expect(drag.ghost()).toEqual({ x: 12, y: -14, width: 48, height: 48 });
  });

  it("follows the rail as it scrolls under a held drag", () => {
    const scroller = document.createElement("div");
    scroller.style.overflowY = "auto";
    Object.defineProperty(scroller, "scrollHeight", { value: 1000 });
    Object.defineProperty(scroller, "clientHeight", { value: 400 });
    document.body.appendChild(scroller);

    const { drag, rows } = mount();
    const rail = rows.get("a")!.parentElement!;
    scroller.appendChild(rail);

    hover(drag, rows.get("c")!, "c", 130, 108);
    expect(drag.marker()).toBeUndefined();

    // the rail scrolls down 56px: the pointer is now over b's lower edge
    scroller.scrollTop = 56;
    scroller.dispatchEvent(new Event("scroll"));

    expect(drag.intent()).toEqual({
      type: "move",
      before: undefined,
      parent: undefined,
    });
  });

  it("Escape puts the entry back without a drop", () => {
    const { drag, rows, onMove } = mount();
    hover(drag, rows.get("c")!, "c", 130, 52);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(drag.dragging()).toBeUndefined();
    expect(drag.marker()).toBeUndefined();

    window.dispatchEvent(pointer("pointerup", 36, 52, "mouse"));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("on a drop only the dropped entry glides, from under the pointer", () => {
    const { drag, rows, onMove } = mount();
    const animate = vi.fn();
    for (const row of rows.values())
      (row as unknown as { animate: typeof animate }).animate = animate;

    // the store reorders: c moves to the top, a and b down a place
    onMove.mockImplementation(() => {
      const top: Record<string, number> = { c: 0, a: 56, b: 112 };
      for (const [id, row] of rows)
        row.getBoundingClientRect = () =>
          ({
            top: top[id],
            bottom: top[id] + 48,
            left: 12,
            right: 60,
            height: 48,
            width: 48,
          }) as DOMRect;
    });

    hover(drag, rows.get("c")!, "c", 130, 4);
    window.dispatchEvent(pointer("pointerup", 36, 4, "mouse"));

    expect(onMove).toHaveBeenCalledWith("c", "a", undefined);
    // a and b already stood a place lower while dragging: they do not glide
    // back first; only c moves, from under the pointer, where its copy was
    expect(animate).toHaveBeenCalledTimes(1);
    const starts = animate.mock.calls.map(
      ([frames]) => (frames as Keyframe[])[0].transform,
    );
    expect(starts).toEqual(["translate(0px, -14px)"]);
  });
});

describe("rail drag with the keyboard", () => {
  it("space picks up, arrows move one place at a time, space drops", () => {
    const { drag, onMove } = mount();
    const key = (k: string) =>
      new KeyboardEvent("keydown", { key: k, cancelable: true });

    drag.keys("b", key(" "));
    expect(drag.carrying()).toBe("b");

    drag.keys("b", key("ArrowUp"));
    expect(onMove).toHaveBeenCalledWith("b", "a", undefined);

    drag.keys("b", key(" "));
    expect(drag.carrying()).toBeUndefined();
  });
});

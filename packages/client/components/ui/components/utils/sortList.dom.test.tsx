import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSortList } from "./sortList";

/** A list of rows 40 px high, 4 px apart, laid out by hand (no layout here) */
function list(count: number) {
  const root = document.createElement("ol");
  for (let i = 0; i < count; i++) {
    const row = document.createElement("li");
    row.setAttribute("data-sort-item", "");
    row.innerHTML = `<b data-sort-number>${i + 1}</b><span>Row ${i}</span><button type="button">up</button>`;
    const top = i * 44;
    row.getBoundingClientRect = () =>
      ({
        top,
        bottom: top + 40,
        left: 0,
        right: 300,
        width: 300,
        height: 40,
        x: 0,
        y: top,
      }) as DOMRect;
    root.append(row);
  }
  root.getBoundingClientRect = () =>
    ({
      top: 0,
      bottom: count * 44,
      left: 0,
      right: 300,
      width: 300,
      height: count * 44,
      x: 0,
      y: 0,
    }) as DOMRect;
  document.body.append(root);
  return root;
}

/** A mouse event of the pointer kind (jsdom has no PointerEvent) */
function pointer(type: string, x: number, y: number) {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.assign(event, { pointerId: 1, pointerType: "mouse" });
  return event;
}

describe("createSortList", () => {
  beforeEach(() => {
    // no animations: the order is handed over at once
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("moves a row down to where it is dropped, numbering rows on the way", () => {
    const root = list(5);
    const onMove = vi.fn();
    const sort = createSortList({ onMove });
    const stop = sort.listen(root);

    const first = root.children[0].querySelector("span")!;
    first.dispatchEvent(pointer("pointerdown", 100, 20));
    window.dispatchEvent(pointer("pointermove", 100, 30));
    expect(sort.active()).toBe(true);
    expect(root.hasAttribute("data-sorting")).toBe(true);
    // over the third row's middle
    window.dispatchEvent(pointer("pointermove", 100, 20 + 2 * 44 + 4));
    const numbers = [...root.querySelectorAll("[data-sort-number]")].map((b) =>
      b.getAttribute("data-sort-at"),
    );
    expect(numbers).toEqual(["3", "1", "2", "4", "5"]);
    window.dispatchEvent(pointer("pointerup", 100, 112));

    expect(onMove).toHaveBeenCalledWith(0, 2);
    expect(sort.active()).toBe(false);
    expect(root.hasAttribute("data-sorting")).toBe(false);
    expect(root.querySelector("[data-sort-slot]")).toBeNull();
    expect(root.querySelector("[data-sort-at]")).toBeNull();
    stop();
    sort.dispose();
  });

  it("puts the row back on Escape", () => {
    const root = list(3);
    const onMove = vi.fn();
    const sort = createSortList({ onMove });
    sort.listen(root);

    root.children[2]
      .querySelector("span")!
      .dispatchEvent(pointer("pointerdown", 100, 108));
    window.dispatchEvent(pointer("pointermove", 100, 100));
    window.dispatchEvent(pointer("pointermove", 100, 10));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    window.dispatchEvent(pointer("pointerup", 100, 10));

    expect(onMove).not.toHaveBeenCalled();
    expect(sort.active()).toBe(false);
    sort.dispose();
  });

  it("leaves a press on a row's button to the button", () => {
    const root = list(3);
    const onMove = vi.fn();
    const sort = createSortList({ onMove });
    sort.listen(root);

    root.children[0]
      .querySelector("button")!
      .dispatchEvent(pointer("pointerdown", 280, 20));
    window.dispatchEvent(pointer("pointermove", 280, 110));
    window.dispatchEvent(pointer("pointerup", 280, 110));

    expect(sort.active()).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
    sort.dispose();
  });

  it("keeps fixed rows in place and moves nothing past them", () => {
    const root = list(5);
    // the first two are fixed (roles above your own)
    root.children[0].setAttribute("data-sort-fixed", "");
    root.children[1].setAttribute("data-sort-fixed", "");
    const onMove = vi.fn();
    const sort = createSortList({ onMove });
    sort.listen(root);

    // a fixed row is not picked up
    root.children[0]
      .querySelector("span")!
      .dispatchEvent(pointer("pointerdown", 100, 20));
    window.dispatchEvent(pointer("pointermove", 100, 150));
    expect(sort.active()).toBe(false);
    window.dispatchEvent(pointer("pointerup", 100, 150));

    // the last row, dragged to the very top, stops below the fixed ones
    root.children[4]
      .querySelector("span")!
      .dispatchEvent(pointer("pointerdown", 100, 196));
    window.dispatchEvent(pointer("pointermove", 100, 190));
    window.dispatchEvent(pointer("pointermove", 100, 5));
    window.dispatchEvent(pointer("pointerup", 100, 5));
    expect(onMove).toHaveBeenCalledWith(4, 2);
    sort.dispose();
  });

  it("with a handle, picks a row up only by its handle", () => {
    const root = list(3);
    for (const row of root.children)
      row.querySelector("b")!.setAttribute("data-grip", "");
    const onMove = vi.fn();
    const sort = createSortList({ onMove, handle: "[data-grip]" });
    sort.listen(root);

    root.children[0]
      .querySelector("span")!
      .dispatchEvent(pointer("pointerdown", 100, 20));
    window.dispatchEvent(pointer("pointermove", 100, 110));
    expect(sort.active()).toBe(false);
    window.dispatchEvent(pointer("pointerup", 100, 110));

    root.children[0]
      .querySelector("b")!
      .dispatchEvent(pointer("pointerdown", 10, 20));
    window.dispatchEvent(pointer("pointermove", 10, 30));
    expect(sort.active()).toBe(true);
    window.dispatchEvent(pointer("pointermove", 10, 112));
    window.dispatchEvent(pointer("pointerup", 10, 112));
    expect(onMove).toHaveBeenCalledWith(0, 2);
    sort.dispose();
  });
});

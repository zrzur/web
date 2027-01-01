import { createRoot } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { floating } from "../../directives/floating";

vi.mock("@revolt/common", () => ({ useDevice: () => ({ isIOSTouch: false }) }));

// jsdom has no PointerEvent
vi.stubGlobal("PointerEvent", class extends MouseEvent {});

let dispose: () => void;
let element: HTMLElement;
/** what the menus were told to hang from instead of the pointer */
let told: number[][];
const listen = (event: MouseEvent) => told.push([event.clientX, event.clientY]);

beforeEach(async () => {
  told = [];
  element = document.createElement("div");
  element.getBoundingClientRect = () =>
    ({ left: 10, right: 110, top: 20, bottom: 60 }) as DOMRect;
  document.body.append(element);
  createRoot((done) => {
    dispose = done;
    floating(element, () => ({ contextMenu: () => null }));
  });
  await Promise.resolve();
  document.addEventListener("pointermove", listen);
});

afterEach(() => {
  document.removeEventListener("pointermove", listen);
  dispose();
  document.body.innerHTML = "";
});

/** Chrome counts no presses (`detail` 0) for any of them */
function open(button: number, pointerType: string) {
  const event = new MouseEvent("contextmenu", { bubbles: true, button });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  element.dispatchEvent(event);
}

it("a right click opens the menu at the pointer", () => {
  open(2, "mouse");
  open(0, "touch"); // held down
  open(0, "mouse"); // Ctrl and click on a Mac
  expect(told).toEqual([]);
});

it("the menu key opens it at the element, on the side text starts", () => {
  open(0, "");
  expect(told).toEqual([[10, 60]]);
  element.style.direction = "rtl";
  open(0, "");
  expect(told[1]).toEqual([110, 60]);
});

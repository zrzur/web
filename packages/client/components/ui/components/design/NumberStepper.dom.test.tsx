import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NumberStepper } from "./NumberStepper";

vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));

let dispose: (() => void) | undefined;
let value: () => number | undefined;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

function mount(start: number | undefined, min = 0, max = 5) {
  const [get, set] = createSignal<number | undefined>(start);
  value = get;
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <NumberStepper
          value={get()}
          onChange={set}
          min={min}
          max={max}
          aria-label="Score"
          data-testid="n"
          id="n"
        />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
}

const $ = (id: string) =>
  document.querySelector(`[data-testid="${id}"]`) as HTMLInputElement;
const key = (k: string) =>
  $("n").dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
const type = (text: string) => {
  $("n").value = text;
  $("n").dispatchEvent(new InputEvent("input", { bubbles: true }));
};

describe("NumberStepper", () => {
  it("is a text field with a spinbutton role, not a native number box", () => {
    mount(2);
    expect($("n").type).toBe("text");
    expect($("n").getAttribute("role")).toBe("spinbutton");
    expect($("n").getAttribute("inputmode")).toBe("numeric");
    expect($("n").getAttribute("aria-valuenow")).toBe("2");
  });

  it("steps with the buttons and stops at the limits", () => {
    mount(4);
    ($("n-more") as unknown as HTMLButtonElement).click();
    expect(value()).toBe(5);
    expect(($("n-more") as unknown as HTMLButtonElement).disabled).toBe(true);
    ($("n-less") as unknown as HTMLButtonElement).click();
    expect(value()).toBe(4);
  });

  // the buttons say what they do: "Increase" and "Decrease", never "More"
  it("names its buttons by what they do", () => {
    mount(2);
    expect($("n-more").getAttribute("aria-label")).toBe("Increase");
    expect($("n-less").getAttribute("aria-label")).toBe("Decrease");
  });

  it("steps with the keyboard like a native spin button", () => {
    mount(1);
    key("ArrowUp");
    expect(value()).toBe(2);
    key("ArrowDown");
    key("ArrowDown");
    key("ArrowDown");
    expect(value()).toBe(0);
    key("End");
    expect(value()).toBe(5);
    key("Home");
    expect(value()).toBe(0);
  });

  it("reads Arabic-Indic digits and leaves an empty field empty", () => {
    mount(0, 0, 99);
    type("١٢");
    expect(value()).toBe(12);
    type("");
    expect(value()).toBeUndefined();
  });

  it("does not clamp what is typed, so the form can say what is wrong", () => {
    mount(0);
    type("9");
    expect(value()).toBe(9);
  });
});

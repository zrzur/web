import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createMutable } from "solid-js/store";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", async () => ({
  ...(await import("@revolt/ui/components/design/Settings")),
  Toggle: (await import("@revolt/ui/components/design/Toggle")).Toggle,
  Segmented: (await import("@revolt/ui/components/design/Segmented")).Segmented,
  Column: (props: { children?: unknown }) => (
    <div>{props.children as never}</div>
  ),
  Slider: (props: { value: number; "aria-label": string }) => (
    <input type="range" aria-label={props["aria-label"]} value={props.value} />
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));

const navigate = vi.fn();
vi.mock("../Settings", () => ({
  useSettingsNavigation: () => ({ navigate }),
}));

const state = createMutable({
  motion: {
    mode: "on" as "off" | "auto" | "on",
    reduce: "system" as "system" | "on" | "off",
    deviceReduced: false,
    setReduce(value: "system" | "on" | "off") {
      state.motion.reduce = value;
    },
  },
  theme: {
    messageSize: 14,
    blur: true,
    appearancePreset: "signature-dark",
    applyAppearancePreset(preset: { id: string }) {
      state.theme.appearancePreset = preset.id;
    },
    toggleBlur() {
      state.theme.blur = !state.theme.blur;
    },
  },
});
vi.mock("@revolt/state", () => ({ useState: () => state }));

import { AccessibilitySettings } from "./Accessibility";

let dispose: (() => void) | undefined;

function mount() {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <AccessibilitySettings />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const switchNamed = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="switch"]')].find(
    (el) =>
      document.getElementById(el.getAttribute("aria-labelledby")!)
        ?.textContent === name,
  )!;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  state.motion.mode = "on";
  state.motion.reduce = "system";
  state.theme.appearancePreset = "signature-dark";
  state.theme.blur = true;
  navigate.mockReset();
});
afterEach(() => dispose?.());

describe("accessibility page", () => {
  it("is not empty: motion, text and contrast", () => {
    mount();
    const text = document.body.textContent ?? "";
    for (const part of [
      "Motion",
      "Reduce motion",
      "Message text size",
      "Contrast",
      "High Contrast",
      "Transparency and blur",
    ]) {
      expect(text).toContain(part);
    }
  });

  it("sets reduce motion in the same place as Appearance", () => {
    mount();
    const reduce = [...document.querySelectorAll("button")].find(
      (el) => el.textContent === "Reduce",
    )!;
    reduce.click();
    expect(state.motion.reduce).toBe("on");
  });

  it("says when animations are off", () => {
    state.motion.mode = "off";
    mount();
    expect(document.body.textContent).toContain(
      "Animations are off now, so nothing moves.",
    );
  });

  it("opens the animation settings under Appearance", () => {
    mount();
    const row = [...document.querySelectorAll<HTMLElement>("*")].find(
      (el) =>
        el.textContent === "All animation settings" &&
        el.closest("[role='button'], button, a"),
    );
    (row!.closest("[role='button'], button, a") as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith("appearance");
  });

  it("turns high contrast on and back to the theme before", () => {
    state.theme.appearancePreset = "paper";
    mount();
    const toggle = switchNamed("High Contrast");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    toggle.click();
    expect(state.theme.appearancePreset).toBe("high-contrast");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    toggle.click();
    expect(state.theme.appearancePreset).toBe("paper");
  });

  it("turns transparency and blur off", () => {
    mount();
    switchNamed("Transparency and blur").click();
    expect(state.theme.blur).toBe(false);
  });
});

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createMutable } from "solid-js/store";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", async () => ({
  ...(await import("@revolt/ui/components/design/Settings")),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));

const voice = createMutable({
  cameraBackground: "off" as string,
  cameraBackgroundImage: "dusk" as string,
});
vi.mock("@revolt/state", () => ({ useState: () => ({ voice }) }));

let supported = true;
vi.mock("../../../../../rtc/cameraBackground", async (original) => ({
  ...(await original<typeof import("../../../../../rtc/cameraBackground")>()),
  backgroundEffectSupported: () => supported,
}));

import { setCustomBackground } from "../../../../../rtc/cameraBackground";

import { CameraBackgroundOptions } from "./CameraBackgroundOptions";

let dispose: (() => void) | undefined;

function mount() {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <CameraBackgroundOptions />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

const radios = () =>
  [...document.querySelectorAll('[role="radio"]')] as HTMLElement[];
const byName = (name: string) =>
  radios().find((radio) => radio.textContent?.includes(name))!;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  voice.cameraBackground = "off";
  voice.cameraBackgroundImage = "dusk";
  supported = true;
  localStorage.clear();
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

describe("camera background picker", () => {
  it("offers off, blur and the four pictures, off chosen", () => {
    mount();
    expect(radios().map((radio) => radio.textContent)).toEqual([
      "Off",
      "Blur",
      "Dusk",
      "Raspberry",
      "Aurora",
      "Studio",
    ]);
    expect(byName("Off").getAttribute("aria-checked")).toBe("true");
  });

  it("remembers blur and a picture", () => {
    mount();
    byName("Blur").click();
    expect(voice.cameraBackground).toBe("blur");
    expect(byName("Blur").getAttribute("aria-checked")).toBe("true");

    byName("Aurora").click();
    expect(voice.cameraBackground).toBe("image");
    expect(voice.cameraBackgroundImage).toBe("aurora");
    expect(byName("Blur").getAttribute("aria-checked")).toBe("false");
  });

  it("works from the keyboard", () => {
    mount();
    byName("Studio").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(voice.cameraBackgroundImage).toBe("studio");
  });

  it("only lets 'Off' be chosen where the browser cannot do it", () => {
    supported = false;
    voice.cameraBackground = "blur";
    mount();
    expect(document.body.textContent).toContain("needs WebGL 2");
    byName("Aurora").click();
    expect(voice.cameraBackground).toBe("blur");
    expect(byName("Aurora").getAttribute("aria-disabled")).toBe("true");
    byName("Off").click();
    expect(voice.cameraBackground).toBe("off");
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it("shows the person's own picture and removes it", () => {
    setCustomBackground("data:image/jpeg;base64,AAAA");
    expect(localStorage.getItem("zrzur:camera-background")).toBe(
      "data:image/jpeg;base64,AAAA",
    );
    voice.cameraBackground = "image";
    voice.cameraBackgroundImage = "custom";
    mount();
    expect(byName("Your picture").getAttribute("aria-checked")).toBe("true");
    (
      document.querySelector(
        'button[aria-label="Remove your picture"]',
      ) as HTMLButtonElement
    ).click();
    expect(localStorage.getItem("zrzur:camera-background")).toBeNull();
    expect(voice.cameraBackground).toBe("off");
  });
});

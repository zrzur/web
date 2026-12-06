import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { createMutable } from "solid-js/store";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", async () => ({
  Slider: (await import("@revolt/ui/components/design/Slider")).Slider,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
// plain rows for the menu's own (tested elsewhere) chrome
vi.mock("@revolt/app/menus/ContextMenu", () => ({
  ContextMenu: (props: { children: unknown }) => (
    <div role="menu">{props.children as never}</div>
  ),
  ContextMenuDivider: () => <hr />,
  ContextMenuButton: (props: Record<string, unknown>) => (
    <button
      role={props.role as "menuitemradio"}
      aria-checked={props["aria-checked"] as boolean}
      aria-disabled={props["aria-disabled"] as boolean}
      data-device={props["data-device"] as string}
      data-voice-settings={props["data-voice-settings"] as string}
      onClick={props.onClick as () => void}
    >
      {props.children as never}
    </button>
  ),
}));

const voiceState = createMutable({
  preferredAudioInputDevice: undefined as string | undefined,
  preferredAudioOutputDevice: undefined as string | undefined,
  inputVolume: 1,
  outputVolume: 1,
});
const switchActiveDevice = vi.fn(() => Promise.resolve(true));
const [room, setRoom] = createSignal<unknown>(undefined);
const openModal = vi.fn();
vi.mock("@revolt/state", () => ({ useState: () => ({ voice: voiceState }) }));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal }) }));
vi.mock("@revolt/rtc", () => ({
  stoatSinkName: "stoat-virtual-source",
  useVoice: () => ({ room }),
}));
const [devices, setDevices] = createSignal<
  { deviceId: string; label: string }[]
>([]);
const useMediaDevices = vi.fn((_kind: string) => devices);
vi.mock("@revolt/app/interface/settings/user/voice/mediaDevices", () => ({
  useMediaDevices: (kind: string) => useMediaDevices(kind),
}));

import { DeviceMenu } from "./DeviceMenu";

let dispose: (() => void) | undefined;
const mount = (kind: "audioinput" | "audiooutput") => {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <DeviceMenu kind={kind} />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
};
const rows = () =>
  [...document.querySelectorAll<HTMLElement>("[data-device]")].map(
    (row) => row.dataset.device,
  );

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  voiceState.preferredAudioInputDevice = undefined;
  voiceState.preferredAudioOutputDevice = undefined;
  voiceState.inputVolume = 1;
  setRoom(undefined);
  setDevices([
    { deviceId: "default", label: "Default - Built-in" },
    { deviceId: "usb", label: "USB mic" },
  ]);
  switchActiveDevice.mockClear();
  openModal.mockClear();
  useMediaDevices.mockClear();
  Object.defineProperty(HTMLMediaElement.prototype, "setSinkId", {
    configurable: true,
    value: () => Promise.resolve(),
  });
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  delete (HTMLMediaElement.prototype as { setSinkId?: unknown }).setSinkId;
});

describe("device menu beside the microphone", () => {
  it("lists the devices only once built, default checked", () => {
    expect(useMediaDevices).not.toHaveBeenCalled();
    mount("audioinput");
    expect(useMediaDevices).toHaveBeenCalledWith("audioinput");
    expect(rows()).toEqual(["default", "usb"]);
    expect(
      document
        .querySelector('[data-device="default"]')!
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("choosing a device saves it and switches a running call", () => {
    setRoom({ switchActiveDevice });
    mount("audioinput");
    document.querySelector<HTMLElement>('[data-device="usb"]')!.click();
    expect(voiceState.preferredAudioInputDevice).toBe("usb");
    expect(switchActiveDevice).toHaveBeenCalledWith("audioinput", "usb");
  });

  it("choosing default clears the saved device", () => {
    voiceState.preferredAudioInputDevice = "usb";
    mount("audioinput");
    document.querySelector<HTMLElement>('[data-device="default"]')!.click();
    expect(voiceState.preferredAudioInputDevice).toBeUndefined();
  });

  it("the input volume slider writes the input volume", () => {
    mount("audioinput");
    const range = document.querySelector<HTMLInputElement>(
      'input[type="range"]',
    )!;
    range.value = "2";
    range.dispatchEvent(new Event("input", { bubbles: true }));
    expect(voiceState.inputVolume).toBe(2);
  });

  it("Voice settings opens the voice page", () => {
    mount("audioinput");
    document.querySelector<HTMLElement>("[data-voice-settings]")!.click();
    expect(openModal).toHaveBeenCalledWith({
      type: "settings",
      config: "user",
      context: { page: "voice" },
    });
  });
});

describe("device menu beside the headphones", () => {
  it("without setSinkId the list is disabled, with a note, and nothing changes", () => {
    delete (HTMLMediaElement.prototype as { setSinkId?: unknown }).setSinkId;
    setRoom({ switchActiveDevice });
    mount("audiooutput");
    const row = document.querySelector<HTMLElement>('[data-device="usb"]')!;
    expect(row.getAttribute("aria-disabled")).toBe("true");
    row.click();
    expect(voiceState.preferredAudioOutputDevice).toBeUndefined();
    expect(switchActiveDevice).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("own speaker choice");
  });

  it("with setSinkId a speaker can be chosen", () => {
    setRoom({ switchActiveDevice });
    mount("audiooutput");
    document.querySelector<HTMLElement>('[data-device="usb"]')!.click();
    expect(voiceState.preferredAudioOutputDevice).toBe("usb");
    expect(switchActiveDevice).toHaveBeenCalledWith("audiooutput", "usb");
  });
});

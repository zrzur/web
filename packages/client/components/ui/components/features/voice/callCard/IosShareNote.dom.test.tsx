// Owner, 2026-11-29: sharing from Chrome on an iPhone stopped when he left
// the browser. iOS pauses every web page in the background; the call now
// says so while the screen is shared there.
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const device = vi.hoisted(() => ({ isIOSTouch: true }));
const [sharing, setSharing] = createSignal(true);

vi.mock("@revolt/common", () => ({ useDevice: () => device }));
vi.mock("@revolt/rtc", () => ({ useVoice: () => ({ screenshare: sharing }) }));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));

import { IosShareNote } from "./IosShareNote";

let dispose: (() => void) | undefined;
const note = () => document.querySelector("[data-ios-share-note]");

function mount() {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <IosShareNote />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  device.isIOSTouch = true;
  setSharing(true);
});
afterEach(() => dispose?.());

it("an iPhone sharing its screen is told it stops outside the browser", () => {
  mount();
  expect(note()?.textContent).toContain("leave the browser");
});

it("nothing while not sharing, nor on other devices", () => {
  setSharing(false);
  mount();
  expect(note()).toBeNull();
  dispose?.();
  device.isIOSTouch = false;
  setSharing(true);
  mount();
  expect(note()).toBeNull();
});

it("closes, and stays closed for the visit", () => {
  mount();
  (
    document.querySelector("[data-ios-share-note-close]") as HTMLElement
  ).click();
  expect(note()).toBeNull();
  setSharing(false);
  setSharing(true);
  expect(note()).toBeNull();
});

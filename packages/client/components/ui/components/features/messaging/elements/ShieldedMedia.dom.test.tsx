import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));

import { mediaShield, mediaShieldMode } from "@revolt/client/shield";

import { ShieldedMedia } from "./ShieldedMedia";

// Zrzur Shield on a picture in a direct message: what a person under 18
// sees from someone who isn't their friend, and from a friend.

let dispose: (() => void) | undefined;

function mount(view: () => unknown) {
  dispose = render(
    () => <I18nProvider i18n={i18n}>{view() as never}</I18nProvider>,
    document.body.firstElementChild as HTMLElement,
  );
}

/** The shield a minor gets in a DM, by who sent the picture */
const forMinor = (fromFriend: boolean) =>
  mediaShield({
    mode: mediaShieldMode(true),
    channelType: "DirectMessage",
    fromSelf: false,
    fromFriend,
  });

const picture = () => document.querySelector<HTMLImageElement>("img");
const cover = () => document.querySelector("[data-shield='blur']");
const showButton = () =>
  [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Show",
  );

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
});
afterEach(() => dispose?.());

describe("media from someone who isn't a friend, under 18", () => {
  it("is blurred under a cover that says why, with Show", () => {
    mount(() => (
      <ShieldedMedia shield={forMinor(false)} fill>
        <img src="https://files.test/attachments/1" alt="" />
      </ShieldedMedia>
    ));
    expect(cover()).not.toBeNull();
    expect(cover()!.textContent).toContain("Zrzur Shield blurred this");
    // drawn blurred and out of reach until Show
    const blurred = picture()!.parentElement!;
    expect(blurred.hasAttribute("data-blurred")).toBe(true);
    expect(blurred.getAttribute("aria-hidden")).toBe("true");
    expect(showButton()).toBeDefined();
  });

  it("shows as it is after Show", () => {
    mount(() => (
      <ShieldedMedia shield={forMinor(false)} fill>
        <img src="https://files.test/attachments/2" alt="" />
      </ShieldedMedia>
    ));
    showButton()!.click();
    expect(cover()).toBeNull();
    expect(picture()).not.toBeNull();
    expect(picture()!.parentElement!.hasAttribute("data-blurred")).toBe(false);
  });

  it("is not in the page at all when hiding was chosen", () => {
    mount(() => (
      <ShieldedMedia shield="block" fill>
        <img src="https://files.test/attachments/3" alt="" />
      </ShieldedMedia>
    ));
    expect(picture()).toBeNull();
    expect(
      document.querySelector("[data-shield='block']")!.textContent,
    ).toContain("Media hidden by Zrzur Shield");
  });
});

describe("media from a friend, under 18", () => {
  it("shows normally", () => {
    mount(() => (
      <ShieldedMedia shield={forMinor(true)} fill>
        <img src="https://files.test/attachments/4" alt="" />
      </ShieldedMedia>
    ));
    expect(cover()).toBeNull();
    expect(showButton()).toBeUndefined();
    expect(picture()).not.toBeNull();
    expect(picture()!.parentElement!.hasAttribute("data-blurred")).toBe(false);
  });
});

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ProfileTiles, ProfileTilesMore } from "./ProfileTiles";
import {
  type ProfileSize,
  ProfileSizeContext,
  ProfileWidthContext,
} from "./profileSize";

const tiles = ["Moon halo", "Falling stars", "Egypt", "Crystal cave"].map(
  (name) => ({
    key: name,
    name,
    note: "Decoration",
    picture: <span />,
    onPress: () => {},
  }),
);

let dispose: (() => void) | undefined;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
});
afterEach(() => dispose?.());

/** Wearing as the profile draws it, in a profile this wide */
function mount(size: ProfileSize, width?: number) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ProfileSizeContext.Provider value={() => size}>
          <ProfileWidthContext.Provider value={() => width}>
            <ProfileTilesMore
              count={tiles.length}
              open={false}
              onPress={() => {}}
            />
            <ProfileTiles tiles={tiles} />
          </ProfileWidthContext.Provider>
        </ProfileSizeContext.Provider>
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
  const grid = document.querySelector<HTMLElement>("[style*='--tiles']")!;
  return {
    perRow: grid.style.getPropertyValue("--tiles"),
    shown: grid.querySelectorAll("button").length,
    narrow: grid.hasAttribute("data-narrow"),
    more: [...document.querySelectorAll("button")].some(
      (b) => b.textContent === "Show more",
    ),
  };
}

describe("Wearing and creations tiles", () => {
  it("the full profile on a desktop shows three too, with Show more", () => {
    expect(mount("full", 428)).toEqual({
      perRow: "3",
      shown: 3,
      more: true,
      narrow: false,
    });
  });

  it("the full profile on a phone without a frame shows three", () => {
    expect(mount("full", 343)).toEqual({
      perRow: "3",
      shown: 3,
      more: true,
      narrow: false,
    });
  });

  it("a narrow framed profile on a phone shows three, with Show more", () => {
    // 375 px screen, frame room 28 + 12 each side, 16 px padding each side
    expect(mount("full", 263)).toEqual({
      perRow: "3",
      shown: 3,
      more: true,
      narrow: true,
    });
  });

  it("the card keeps three at any width", () => {
    expect(mount("card", 328)).toEqual({
      perRow: "3",
      shown: 3,
      more: true,
      narrow: false,
    });
  });

  it("a framed card on a phone (inset from the edges) gives names two lines", () => {
    // 375 px screen, frame room and 12 px on each side: 263 px of content;
    // names were cut short there ("Moon h…", "Falling s…")
    expect(mount("card", 263)).toEqual({
      perRow: "3",
      shown: 3,
      more: true,
      narrow: true,
    });
  });

  it("before the profile is measured, the size alone decides", () => {
    expect(mount("full")).toEqual({
      perRow: "3",
      shown: 3,
      more: true,
      narrow: false,
    });
  });
});

describe("Wearing: wide designs and square ones", () => {
  const plate = {
    key: "Nameplate",
    name: "Aurora",
    note: "Nameplate",
    wide: true,
    picture: <span data-worn-plate />,
    onPress: () => {},
  };

  function mountWorn(size: ProfileSize, list = [plate, ...tiles], all = false) {
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <ProfileSizeContext.Provider value={() => size}>
            <ProfileWidthContext.Provider value={() => undefined}>
              <ProfileTiles tiles={list} all={all} />
            </ProfileWidthContext.Provider>
          </ProfileSizeContext.Provider>
        </I18nProvider>
      ),
      document.getElementById("root")!,
    );
    const buttons = [...document.querySelectorAll("button")];
    const grid = document.querySelector<HTMLElement>("[style*='--tiles']");
    return { buttons, grid };
  }

  it("all shown: a nameplate takes a row of its own, first", () => {
    const { buttons, grid } = mountWorn("full", undefined, true);
    expect(buttons[0].title).toBe("Aurora");
    expect(buttons[0].hasAttribute("data-wide")).toBe(true);
    // the plate is drawn whole, not squeezed into the 48 px picture box
    expect(buttons[0].firstElementChild?.hasAttribute("data-worn-plate")).toBe(
      true,
    );
    expect(grid!.contains(buttons[0])).toBe(false);
    expect(grid!.querySelectorAll("button")).toHaveLength(4);
  });

  it("before Show more: one row of three equal tiles, the plate among them", () => {
    const square = { ...plate, squarePicture: <span data-plate-tile /> };
    const { buttons, grid } = mountWorn("card", [square, ...tiles]);
    // owner, 2026-11-29: only three, all the same size
    expect(buttons).toHaveLength(3);
    expect(buttons.filter((b) => b.hasAttribute("data-wide"))).toHaveLength(0);
    expect(grid!.querySelectorAll("button")).toHaveLength(3);
    expect(buttons[0].querySelector("[data-plate-tile]")).not.toBeNull();
  });

  it("each tile keeps its name and its kind", () => {
    const { buttons } = mountWorn("full", undefined, true);
    expect(buttons[0].querySelector("bdi")!.textContent).toBe("Aurora");
    expect(buttons[0].textContent).toContain("Nameplate");
    expect(buttons[1].querySelector("bdi")!.textContent).toBe("Moon halo");
  });

  it("only a nameplate: a single tile", () => {
    const { buttons } = mountWorn("card", [plate]);
    expect(buttons).toHaveLength(1);
  });
});

describe("tiles built again from new objects", () => {
  it("keep their buttons: only a changed name draws a tile again (no refresh)", async () => {
    const { createSignal } = await import("solid-js");
    const make = (names: string[], tag: string) =>
      names.map((name) => ({
        key: name,
        name,
        note: tag,
        picture: <span data-pic={tag} />,
        onPress: () => {},
      }));
    const [list, setList] = createSignal(make(["Moon", "Stars", "Egypt"], "a"));
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <ProfileSizeContext.Provider value={() => "full"}>
            <ProfileWidthContext.Provider value={() => 428}>
              <ProfileTiles tiles={list()} all />
            </ProfileWidthContext.Provider>
          </ProfileSizeContext.Provider>
        </I18nProvider>
      ),
      document.getElementById("root")!,
    );
    const before = [...document.querySelectorAll("button")];
    const pictures = [...document.querySelectorAll("[data-pic]")];
    // the same designs, the list built again (details arrived)
    setList(make(["Moon", "Stars", "Egypt"], "b"));
    const after = [...document.querySelectorAll("button")];
    expect(after).toHaveLength(3);
    after.forEach((button, i) => expect(button).toBe(before[i]));
    [...document.querySelectorAll("[data-pic]")].forEach((pic, i) =>
      expect(pic).toBe(pictures[i]),
    );
    // a renamed design shows its new name; a new one gets its own tile
    setList([
      ...make(["Moon", "Stars"], "b"),
      ...make(["Egypt 2", "Nile"], "b"),
    ]);
    const titles = [...document.querySelectorAll("button")].map((b) => b.title);
    expect(titles).toEqual(["Moon", "Stars", "Egypt 2", "Nile"]);
    expect(document.querySelectorAll("button")[0]).toBe(before[0]);
  });
});

describe("what Show more leaves out", () => {
  it("leaves out whatever is past one row", async () => {
    const { tilesLeftOut } = await import("./ProfileTiles");
    expect(tilesLeftOut(4, 3)).toBe(true);
    expect(tilesLeftOut(3, 3)).toBe(false);
  });
});

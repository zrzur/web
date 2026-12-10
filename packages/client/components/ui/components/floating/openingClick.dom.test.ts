// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { isOpeningClick } from "./openingClick";

describe("the click that ends a context menu's opening press", () => {
  const picture = document.createElement("div");
  const inside = document.createElement("span");
  picture.append(inside);
  const elsewhere = document.createElement("div");

  it("is ignored on the same element just after the menu opened", () => {
    expect(isOpeningClick(40, picture, inside)).toBe(true);
    expect(isOpeningClick(40, picture, picture)).toBe(true);
  });

  it("closes the menu when it is somewhere else", () => {
    expect(isOpeningClick(40, picture, elsewhere)).toBe(false);
  });

  it("closes the menu when it comes later, even on the same element", () => {
    expect(isOpeningClick(800, picture, inside)).toBe(false);
  });

  it("closes the menu when the element or target is unknown", () => {
    expect(isOpeningClick(40, undefined, inside)).toBe(false);
    expect(isOpeningClick(40, picture, null)).toBe(false);
  });
});

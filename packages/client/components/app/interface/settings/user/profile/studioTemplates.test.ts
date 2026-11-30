import { describe, expect, it } from "vitest";

import {
  decorationAvatarRadius,
  effectMarks,
  plateGuide,
  plateMarks,
  plateVisibility,
} from "./studioTemplates";

describe("the nameplate template", () => {
  const guide = plateGuide();

  it("shows the whole image: the plate fills the row's box, nothing is cut", () => {
    expect(guide.crop).toBe(0);
    expect(guide.bottom - guide.top).toBe(192);
    expect(guide.top + guide.bottom).toBeCloseTo(192);
  });

  it("puts the avatar where the row does, at both ends", () => {
    expect(guide.radius * 2).toBeCloseTo(134.8, 1);
    expect(guide.avatar.ltr).toBeCloseTo(101.1, 1);
    expect(guide.avatar.rtl).toBeCloseTo(922.9, 1);
    expect(guide.avatar.ltr + guide.avatar.rtl).toBeCloseTo(1024);
  });

  it("starts the name after the avatar, mirrored", () => {
    expect(guide.name.ltr.from).toBeCloseTo(202.3, 1);
    expect(guide.name.rtl.to).toBeCloseTo(821.7, 1);
    expect(guide.name.height).toBeCloseTo(78.5, 1);
  });

  it("fades as the member list does: faint under the name, whole from the middle", () => {
    // decorations.css --z-plate-fade
    expect(plateVisibility(0, "ltr")).toBeCloseTo(0.02);
    expect(plateVisibility(256, "ltr")).toBeCloseTo(0.15);
    expect(plateVisibility(384, "ltr")).toBeCloseTo(0.45);
    expect(plateVisibility(448, "ltr")).toBeCloseTo(0.7);
    expect(plateVisibility(512, "ltr")).toBe(1);
    expect(plateVisibility(1024, "ltr")).toBe(1);
    // where the name starts the art is still faint
    expect(plateVisibility(guide.name.ltr.from, "ltr")).toBeLessThan(0.1);
    expect(guide.full.ltr).toBe(512);
  });

  it("is the same file in right-to-left languages: the plate is turned over whole", () => {
    for (const x of [0, 100, 307, 512, 800, 1024]) {
      expect(plateVisibility(x, "rtl")).toBeCloseTo(plateVisibility(x, "ltr"));
    }
    expect(guide.full.rtl).toBe(guide.full.ltr);
  });

  it("gives the studio marks in the same places", () => {
    expect(plateMarks()).toEqual({
      crop: "0.00%",
      avatarInset: "3.29%",
      avatarSize: "13.17%",
      nameInset: "19.75%",
      nameSize: "22.22%",
      nameEdge: "29.55%",
    });
  });
});

describe("the decoration template", () => {
  it("draws the avatar at two thirds of the art", () => {
    expect((decorationAvatarRadius() * 2) / 1024).toBeCloseTo(2 / 3);
  });
});

describe("the effect template", () => {
  // the profile card (UserCard) as measured: 360 x 640, an effect covers it
  const marks = effectMarks();
  it("puts the avatar on the start side, where the card has it", () => {
    expect(marks.avatarX * 360).toBeCloseTo(61);
    expect(marks.avatarY * 640).toBeCloseTo(121);
    expect(marks.avatarSize * 360).toBeCloseTo(80);
    // never in the middle, as the template once drew it
    expect(marks.avatarX).toBeLessThan(0.25);
  });

  it("ends the banner and starts the name where the card does", () => {
    expect(marks.banner * 640).toBeCloseTo(120);
    expect(marks.nameFrom * 640).toBeCloseTo(169);
    expect(marks.textFrom).toBeGreaterThan(marks.nameFrom);
  });

  it("marks the ends a usual, shorter card cuts", () => {
    // a card of about 480 px: (640 - 480) / 2 / 640 at each end
    expect(marks.cut).toBeCloseTo((640 - 480) / 2 / 640);
  });
});

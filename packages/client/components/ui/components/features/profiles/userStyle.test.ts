import { describe, expect, it, vi } from "vitest";

import { setSaveData } from "../../../../common/lib/saveData";

import { NAME_GRADIENTS, NAME_SOLIDS, NAME_SPECTRA } from "./nameStyles";
import {
  type UserStyle,
  NAME_EFFECTS,
  NAME_FONTS,
  nameColourForDark,
  nameColourForLight,
  nameOutline,
  nameStyle,
  nameplateBackground,
  readStoredDrawns,
  setNameView,
  themeColours,
  userStyleOf,
  writeStoredDrawns,
} from "./userStyle";
import {
  STYLE_FIELDS,
  communityShownUrl,
  effectFileUrl,
  effectStillUrl,
  sendableStyle,
} from "./userStyleExtras";

/** WCAG contrast of two `#rrggbb` colours */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("community images", () => {
  const style = { nameplate: "c:1", nameplate_file: "abc" };

  it("stays still unless the caller says it may move", () => {
    expect(nameplateBackground(style, "https://cdn")).toContain(
      'url("https://cdn/decorations/abc")',
    );
    expect(nameplateBackground(style, "https://cdn")).not.toContain("original");
    expect(
      nameplateBackground(style, "https://cdn", { moving: true }),
    ).toContain("/decorations/abc/original");
  });
});

describe("user style", () => {
  it("draws a solid or gradient name and keeps the font without colour", () => {
    expect(nameStyle({ name_colour: ["#ff0000"] }).color).toBe("#ff0000");
    const gradient = nameStyle({ name_colour: ["#ff0000", "#0000ff"] });
    expect(gradient["background-image"]).toContain("#ff0000");
    expect(gradient.color).toBe("transparent");
    const fontOnly = nameStyle(
      { name_font: "serif", name_colour: ["#ff0000"] },
      { colour: false },
    );
    expect(fontOnly["font-family"]).toContain("Georgia");
    expect(fontOnly.color).toBeUndefined();
  });

  it("never passes anything but #rrggbb colours into styles", () => {
    expect(nameStyle({ name_colour: ["red;background:url(x)"] })).toEqual({});
    expect(themeColours({ theme: ["url(javascript:x)"] })).toBeUndefined();
    expect(themeColours({ theme: ["#112233"] })).toEqual({
      top: "#112233",
      bottom: "#112233",
    });
  });

  it("ignores unknown fonts and missing styles", () => {
    expect(nameStyle({ name_font: "comic-sans" })).toEqual({});
    expect(nameStyle(undefined)).toEqual({});
    expect(userStyleOf({})).toBeUndefined();
    expect(userStyleOf({ style: { decoration: "c:01ABC" } })?.decoration).toBe(
      "c:01ABC",
    );
  });

  it("treats a built-in design still stored on a user as none", () => {
    // the built-in designs became creators' designs on 2026-11-26; a value
    // saved before then draws nothing, and saving must not send it back
    const style = userStyleOf({
      style: {
        decoration: "lightning",
        decoration_file: "x",
        nameplate: "flag-sy",
        nameplate_file: "y",
        effect: "snow",
        effect_file: "z",
        profile_frame: "crystal",
        profile_frame_file: "w",
        name_font: "serif",
        name_colour: ["#ff0000"],
        theme: ["#112233"],
      },
    });
    expect(style).toEqual({
      name_font: "serif",
      name_colour: ["#ff0000"],
      theme: ["#112233"],
    });
    for (const old of ["headphones", "galaxy", "aurora", "rank-gold", "khatam"])
      expect(userStyleOf({ style: { decoration: old } })?.decoration).toBe(
        undefined,
      );
  });

  it("keeps every creator's design", () => {
    const worn = {
      decoration: "c:01ABC",
      decoration_file: "a",
      nameplate: "c:01ABD",
      nameplate_file: "b",
      effect: "c:01ABE",
      effect_file: "c",
      profile_frame: "c:01ABF",
      profile_frame_file: "d",
    };
    expect(userStyleOf({ style: worn })).toEqual(worn);
  });

  it("has no art for a built-in nameplate", () => {
    for (const nameplate of ["flag-sy", "aurora", "zodiac-leo", "arcade-night"])
      expect(nameplateBackground({ nameplate }, "https://cdn")).toBeUndefined();
  });

  it("matches the server's allow-lists", () => {
    // keep in sync with USER_STYLE_FONTS (Rust)
    expect(NAME_FONTS).toHaveLength(30);
    expect(new Set(NAME_FONTS.map((f) => f.id)).size).toBe(30);
  });

  it("keeps every name colour readable on dark surfaces", () => {
    expect(NAME_GRADIENTS.length).toBeGreaterThanOrEqual(60);
    for (const surface of ["#171925", "#1D1F2D", "#242638"]) {
      for (const colour of [
        ...NAME_SOLIDS,
        ...NAME_GRADIENTS.flat(),
        ...NAME_SPECTRA.flat(),
      ]) {
        expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("a creator's effect", () => {
  it("has a file address for playing and one for its still", () => {
    expect(effectFileUrl("https://cdn", "abc")).toBe(
      "https://cdn/effects/abc/original",
    );
    expect(effectStillUrl("https://cdn", "abc")).toBe(
      "https://cdn/effects/abc",
    );
    expect(effectFileUrl("https://cdn", "../x")).toBeUndefined();
    expect(effectStillUrl("https://cdn", undefined)).toBeUndefined();
  });
});

describe("a community design shown to someone saving data", () => {
  it("comes as its still frame, for decorations, nameplates and effects", () => {
    expect(communityShownUrl("https://cdn", "Decoration", "abc", true)).toBe(
      "https://cdn/decorations/abc",
    );
    expect(communityShownUrl("https://cdn", "Nameplate", "abc", true)).toBe(
      "https://cdn/decorations/abc",
    );
    expect(communityShownUrl("https://cdn", "Effect", "abc", true)).toBe(
      "https://cdn/effects/abc",
    );
  });

  it("comes as uploaded for everyone else", () => {
    expect(communityShownUrl("https://cdn", "Decoration", "abc", false)).toBe(
      "https://cdn/decorations/abc/original",
    );
    expect(communityShownUrl("https://cdn", "Effect", "abc", false)).toBe(
      "https://cdn/effects/abc/original",
    );
  });

  it("is nothing without a file", () => {
    expect(
      communityShownUrl("https://cdn", "Decoration", undefined, true),
    ).toBeUndefined();
  });
});

describe("name effects", () => {
  const still = { plain: false, light: false, still: false };

  it("draws a spectrum of three to five colours, still unless asked", () => {
    setNameView(still);
    const five = ["#ff5c8a", "#ffb347", "#7ee081", "#6dd5ed", "#b794ff"];
    const css = nameStyle({ name_colour: five });
    expect(css["background-image"]).toContain("#b794ff");
    expect(css.animation).toBeUndefined();
    expect(
      nameStyle({ name_colour: five }, { moving: true }).animation,
    ).toContain("z-name-flow");
    // a sixth colour is never drawn
    const six = nameStyle({ name_colour: [...five, "#000000"] });
    expect(six["background-image"]).not.toContain("#000000");
  });

  it("draws each effect and ignores unknown ones", () => {
    setNameView(still);
    for (const effect of NAME_EFFECTS) {
      const css = nameStyle({ name_colour: ["#6dd5ed"], name_effect: effect });
      expect(
        css["text-shadow"] ?? css.filter ?? css["background-image"],
      ).toBeTruthy();
    }
    const unknown = nameStyle({
      name_colour: ["#6dd5ed"],
      name_effect: "x;background:url(y)",
    });
    expect(unknown).toEqual({ color: "#6dd5ed" });
  });

  it("keeps an effect with a role colour, as a filter", () => {
    setNameView(still);
    const css = nameStyle(
      { name_colour: ["#6dd5ed"], name_effect: "halo" },
      { colour: false },
    );
    expect(css.color).toBeUndefined();
    expect(css.filter).toContain("drop-shadow");
  });

  // owner, 2026-11-29: Opero's glow made a box round his name in a role
  // colour; it belongs on the letters
  it("draws an effect round each letter in a plain role colour", () => {
    setNameView(still);
    const css = nameStyle(
      { name_colour: ["#6dd5ed"], name_effect: "halo" },
      { colour: false, ink: "#ec4899" },
    );
    // neon letters are a pale tint of that colour
    expect(css.color).toContain("#ec4899");
    expect(css.filter).toBeUndefined();
    expect(css["text-shadow"]).toContain("#ec4899");
  });

  it("stops moving under reduced motion", () => {
    setNameView({ ...still, still: true });
    const css = nameStyle(
      { name_colour: ["#b794ff", "#ff8ac4"], name_effect: "sheen" },
      { moving: true },
    );
    expect(css.animation).toBeUndefined();
    setNameView(still);
  });

  it("darkens colours on light surfaces until they read", () => {
    for (const colour of [
      ...NAME_SOLIDS,
      ...NAME_GRADIENTS.flat(),
      ...NAME_SPECTRA.flat(),
    ]) {
      const shade = nameColourForLight(colour);
      for (const surface of ["#FFFFFF", "#F3F4FA", "#EEF0F7", "#E4E6F0"]) {
        expect(contrast(shade, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
    // a colour that already reads stays as it is
    expect(nameColourForLight("#171925")).toBe("#171925");
    setNameView({ ...still, light: true });
    expect(nameStyle({ name_colour: ["#ffffff"] }).color).not.toBe("#ffffff");
    expect(
      nameStyle({ name_colour: ["#ffffff"] }, { surface: "dark" }).color,
    ).toBe("#ffffff");
    setNameView(still);
  });

  it("lifts a colour that is lost on the dark page, and only that one", () => {
    expect(nameColourForDark("#35D0A5")).toBe("#35D0A5");
    const lifted = nameColourForDark("#101014");
    expect(contrast(lifted, "#12121C")).toBeGreaterThanOrEqual(3);
    expect(nameStyle({ name_colour: ["#101014"] }).color).toBe(lifted);
    // a ring in a second colour makes dark letters read: left as chosen
    expect(
      nameStyle({ name_colour: ["#101014", "#ffffff"], name_effect: "edge" })[
        "background-image"
      ],
    ).toContain("#101014");
  });

  it("gives every effect a look of its own, in one colour and in two", () => {
    setNameView(still);
    for (const name_colour of [["#ff5fa8"], ["#ff5fa8", "#4cc9ff"]]) {
      const looks = NAME_EFFECTS.map((name_effect) =>
        JSON.stringify(nameStyle({ name_colour, name_effect })),
      );
      expect(new Set(looks).size).toBe(NAME_EFFECTS.length);
    }
    // the second colour of a pop is its shadow, of a cartoon its ring
    const pop = nameStyle({
      name_colour: ["#ffb03a", "#3b2fd0"],
      name_effect: "lifted",
    });
    expect(pop.color).toBe("#ffb03a");
    expect(pop["text-shadow"]).toContain("#3b2fd0");
  });

  it("sets a cartoon's line off from its letters, in its own hue", () => {
    expect(nameOutline("#ffffff", "#101014")).toBe("#ffffff");
    for (const [line, letters] of NAME_GRADIENTS)
      expect(contrast(nameOutline(line, letters), letters)).toBeGreaterThan(
        2.59,
      );
  });

  it("leaves room for low letters under a clipped fill, and takes it back", () => {
    const css = nameStyle({ name_colour: ["#ff5fa8", "#4cc9ff"] });
    expect(css["margin-block"]).toBe(`-${css["padding-block"]}`);
  });

  it("keeps every sheen stop readable on light surfaces", () => {
    setNameView({ ...still, light: true });
    const pairs = [
      ...NAME_SOLIDS.map((c) => [c]),
      ...NAME_GRADIENTS,
      ...NAME_SPECTRA,
    ];
    for (const colours of pairs) {
      const image = nameStyle({
        name_colour: colours,
        name_effect: "sheen",
      })["background-image"] as string;
      const stops = image.match(/#[0-9a-fA-F]{6}/g) ?? [];
      // two colours and the band: nothing left as a colour-mix or white
      expect(stops.length, image).toBe(3);
      expect(image).not.toContain("color-mix");
      for (const stop of stops) {
        for (const surface of ["#FFFFFF", "#F3F4FA", "#EEF0F7", "#E4E6F0"]) {
          expect(
            contrast(stop, surface),
            `${stop} in ${image}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    setNameView(still);
  });

  it("shows every name plain when the viewer turns name styles off", () => {
    setNameView({ ...still, plain: true });
    const style = { name_font: "serif", name_colour: ["#ff0000"] };
    expect(nameStyle(style)).toEqual({});
    // the editor's own preview still draws
    expect(nameStyle(style, { always: true }).color).toBe("#ff0000");
    setNameView(still);
  });
});

describe("a style sent to be saved", () => {
  it("keeps every choice the server stores, and no file but an effect's", () => {
    const full: Required<UserStyle> = {
      theme: ["#112233", "#445566"],
      name_font: "serif",
      name_colour: ["#ff5c8a", "#ffb347", "#7ee081"],
      name_effect: "sheen",
      decoration: "c:01M5TGZFE80SKMC8JVGJKBHS2A",
      decoration_file: "dfile",
      nameplate: "c:01M5TGZFE80SKMC8JVGJKBHS2C",
      nameplate_file: "pfile",
      effect: "c:01M5TGZFE80SKMC8JVGJKBHS2B",
      effect_file: "efile",
      profile_frame: "c:01M5TGZFE80SKMC8JVGJKBHS2D",
      profile_frame_file: "ffile",
    };
    // the test's style names every field the type has
    expect(Object.keys(full).sort()).toEqual(Object.keys(STYLE_FIELDS).sort());
    const sent = sendableStyle(full);
    for (const [key, kind] of Object.entries(STYLE_FIELDS)) {
      const field = key as keyof UserStyle;
      if (kind === "choice") expect(sent[field], key).toEqual(full[field]);
    }
    expect(sent.name_effect).toBe("sheen");
    expect(sent.effect_file).toBe("efile");
    expect(sent.decoration_file).toBeUndefined();
    expect(sent.nameplate_file).toBeUndefined();
    expect(sent.profile_frame_file).toBeUndefined();
  });

  it("never sends a built-in design", () => {
    expect(
      sendableStyle({
        decoration: "laurel",
        nameplate: "flag-sy",
        effect: "snow",
        effect_file: "z",
        profile_frame: "crystal",
        name_font: "serif",
      }),
    ).toEqual({ name_font: "serif" });
    expect(
      sendableStyle({ decoration: "c:01ABC", profile_frame: "c:01ABD" }),
    ).toEqual({ decoration: "c:01ABC", profile_frame: "c:01ABD" });
  });

  it("leaves out empty parts", () => {
    expect(
      sendableStyle({ theme: [], name_colour: [], name_effect: "" }),
    ).toEqual({});
  });
});

describe("name fonts and Save data", () => {
  it("downloads a name font only while Save data is off", () => {
    const load = vi.fn(() => Promise.resolve());
    const probe = { id: "save-data-probe", family: "'Probe', serif", load };
    NAME_FONTS.push(probe);
    try {
      setSaveData(true);
      const saving = nameStyle({ name_font: probe.id }, { always: true });
      expect(load).not.toHaveBeenCalled();
      // the name still takes the font's family (its fallbacks show)
      expect(saving["font-family"]).toBe(probe.family);
      setSaveData(false);
      nameStyle({ name_font: probe.id }, { always: true });
      expect(load).toHaveBeenCalledTimes(1);
    } finally {
      setSaveData(false);
      NAME_FONTS.splice(NAME_FONTS.indexOf(probe), 1);
    }
  });
});

describe("stored nameplate measurements", () => {
  const drawn = {
    width: 448,
    height: 84,
    box: { minX: 2, minY: 3, maxX: 440, maxY: 80 },
  };

  it("come back as they were saved", () => {
    const saved = writeStoredDrawns(new Map([["abc", drawn]]));
    expect(readStoredDrawns(saved).get("abc")).toEqual(drawn);
  });

  it("leave out files that could not be read", () => {
    const saved = writeStoredDrawns(
      new Map([
        ["abc", drawn],
        ["bad", null],
      ]),
    );
    expect([...readStoredDrawns(saved).keys()]).toEqual(["abc"]);
  });

  it("keep the newest 400", () => {
    const many = new Map(
      Array.from({ length: 450 }, (_, i) => [`f${i}`, drawn] as const),
    );
    const read = readStoredDrawns(writeStoredDrawns(many));
    expect(read.size).toBe(400);
    expect(read.has("f449")).toBe(true);
    expect(read.has("f0")).toBe(false);
  });

  it("ignore damaged or missing storage", () => {
    expect(readStoredDrawns(null).size).toBe(0);
    expect(readStoredDrawns("{not json").size).toBe(0);
    expect(readStoredDrawns('{"a":[1,2],"b":"x"}').size).toBe(0);
  });
});

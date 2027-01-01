import { describe, expect, it } from "vitest";

import { Permission } from "@zrzur/sdk";

import {
  SAME_RIGHTS,
  isId,
  plain,
  playingAnswer,
  playingOf,
  readCame,
  rightsOf,
  writeCame,
} from "./known";
import table from "./protocol-1.json";

describe("what a page may say and be told", () => {
  it("writes plain words only", () => {
    for (const [said, kept] of table.plainText)
      expect(plain(said!, 128)).toBe(kept);
    expect(plain("a\u202eb", 128)).toBe("ab");
    // an address is not hidden behind signs that are not drawn
    expect(plain("evil\u200b.example", 128)).toBeNull();
    expect(plain("المرحلة الثالثة", 7)).toBe("المرحلة");
    expect(plain("x".repeat(500), 128)).toHaveLength(128);
  });

  it("gives a right only where it means the same", () => {
    for (const [name] of SAME_RIGHTS) expect(Permission).toHaveProperty(name);
    expect(SAME_RIGHTS).toHaveLength(33);
    expect(rightsOf(0n)).toBe(0n);
    expect(rightsOf(Permission.Speak | Permission.Connect)).toBe(
      (1n << 21n) | (1n << 20n),
    );
    // those of ours that Discord does not know are not said
    expect(rightsOf(Permission.BypassSlowmode)).toBe(0n);
  });

  it("shows of a game only words, times and how many", () => {
    const now = 1_800_000_000_000;
    const p = playingOf(
      {
        details: "Dungeon",
        state: "In a group",
        timestamps: { start: 1_799_999_990 },
        party: { id: "x", size: [2, 4] },
        assets: { large_image: "https://a.example/x.png" },
        buttons: [{ label: "Win", url: "https://a.example" }],
        secrets: { join: "s" },
        details_url: "https://a.example",
      },
      now,
    )!;
    expect(p.start).toBe(1_799_999_990_000);
    const said = JSON.stringify(playingAnswer(p, "B", "Chess"));
    expect(said).not.toContain("a.example");
    expect(said).not.toContain("secrets");
    expect(said).toContain('"size":[2,4]');
    expect(playingOf(null, now)).toBeNull();
    expect(playingOf("x", now)).toBeUndefined();
    expect(playingOf({ details: 5 }, now)).toBeUndefined();
    // times that make no sense, and sizes
    expect(
      playingOf(
        {
          timestamps: { start: now + 5000, end: now + 14 * 86_400_000 },
          party: { size: [5, 4] },
        },
        now,
      ),
    ).toEqual({
      details: null,
      state: null,
      start: null,
      end: null,
      party: null,
    });
  });

  it("reads what a link says, or nothing of it", () => {
    expect(readCame("")).toEqual({});
    expect(readCame("&custom=a.b~c&referrer=x_y")).toEqual({
      custom: "a.b~c",
      referrer: "x_y",
    });
    for (const bad of [
      "&referrer=a&custom=b",
      "&custom=",
      "&custom=a b",
      "&custom=a&custom=b",
      "&x=1",
      `&custom=${"a".repeat(65)}`,
    ])
      expect(readCame(bad), bad).toBeUndefined();
    expect(writeCame({ custom: "a", referrer: "b" })).toBe(
      "&custom=a&referrer=b",
    );
    expect(isId("01HZZZZZZZZZZZZZZZZZZZZZZZ")).toBe(true);
    expect(isId("01HZZZZZZZZZZZZZZZZZZZZZZI")).toBe(false);
  });
});

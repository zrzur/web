import { describe, expect, it } from "vitest";

import {
  SEGMENTS,
  classifyLines,
  clock,
  filledSegments,
  nextTickIn,
  parseBar,
  progressAt,
  segmentsFromStart,
  splitDescription,
} from "./progressBar";

const barAt = (line: string) => {
  const bar = parseBar(line);
  return bar ? Math.round(bar.ratio * 100) / 100 : undefined;
};

describe("text bars (the same cases as the native app)", () => {
  it("reads real bot bars", () => {
    expect(barAt("▬▬▬▬🔘▬▬▬▬▬▬")).toBe(0.4);
    expect(barAt("▬▬●▬▬▬▬")).toBe(0.33);
    expect(barAt("🔘▬▬▬▬▬▬▬▬▬")).toBe(0);
    expect(barAt("▬▬▬▬▬▬▬▬▬🔘")).toBe(1);
    expect(barAt("━━━━━━●──────────")).toBe(0.38);
    expect(barAt("▶ ▬▬▬🔘▬▬▬▬▬▬")).toBe(0.33);
    expect(barAt("⚪▬▬▬▬▬▬▬▬▬")).toBe(0);
    expect(barAt("▬▬▬⚪️▬▬▬▬▬▬")).toBe(0.33);
    expect(barAt("──────◯──────")).toBe(0.5);
    expect(barAt("▰▰▰▱▱▱▱▱▱▱")).toBe(0.3);
    expect(barAt("■■■■■□□□□□")).toBe(0.5);
    expect(barAt("████░░░░░░")).toBe(0.4);
    expect(barAt("━━━━━━━━──")).toBe(0.8);
    expect(barAt("[=====-----]")).toBe(0.5);
    expect(barAt("[▬▬▬▬🔘▬▬▬▬▬▬]")).toBe(0.4);
    expect(barAt("────|──────")).toBe(0.4);
  });

  it("takes the times from the same line", () => {
    const b = parseBar("▬▬▬▬🔘▬▬▬▬▬▬ 0:44 / 3:39")!;
    expect(b.times).toEqual(["0:44", "3:39"]);
    expect(b.ratio).toBeCloseTo(44 / 219, 4);
    expect(parseBar("`0:44` ▬▬▬▬🔘▬▬▬▬▬▬ `3:39`")!.times).toEqual([
      "0:44",
      "3:39",
    ]);
    expect(parseBar("▬▬▬🔘▬▬▬▬▬▬ [00:44/03:39]")!.times).toEqual([
      "00:44",
      "03:39",
    ]);
    expect(parseBar("⏸ ━━━━●───── 1:02:03 | 2:00:00")!.times).toEqual([
      "1:02:03",
      "2:00:00",
    ]);
  });

  it("takes the times from the next or the previous line", () => {
    let k = classifyLines(["▬▬●▬▬▬▬▬▬▬▬", "0:44 / 3:39"]);
    expect(k[0]).toMatchObject({
      kind: "bar",
      bar: { times: ["0:44", "3:39"] },
    });
    expect(k[1].kind).toBe("consumed");
    k = classifyLines(["[0:44/3:39]", "▬▬●▬▬▬▬▬▬▬▬"]);
    expect(k[0].kind).toBe("consumed");
    expect(k[1]).toMatchObject({
      kind: "bar",
      bar: { times: ["0:44", "3:39"] },
    });
    // one empty line between
    k = classifyLines(["▬▬●▬▬▬▬▬▬▬▬", "", "0:44 / 3:39"]);
    expect(k.map((x) => x.kind)).toEqual(["bar", "text", "consumed"]);
    // not two lines away with words between
    k = classifyLines(["▬▬●▬▬▬▬▬▬▬▬", "Requested by Maher", "0:44 / 3:39"]);
    expect(k[0]).toMatchObject({ kind: "bar" });
    expect(k[0].kind === "bar" && k[0].bar.times).toBeUndefined();
    expect(k[2].kind).toBe("text");
  });

  it("keeps Arabic text around the bar", () => {
    const k = classifyLines([
      "يعمل الآن: سيف عامر",
      "▬▬▬🔘▬▬▬▬▬▬",
      "0:44 / 3:39",
      "طلب من ماهر",
    ]);
    expect(k.map((x) => x.kind)).toEqual(["text", "bar", "consumed", "text"]);
    expect(parseBar("التقدم ▬▬▬🔘▬▬▬▬▬▬")).toBeUndefined();
  });

  it("finds no bars in dividers, dots and patterns", () => {
    for (const line of [
      "●",
      "● online",
      "──",
      "────",
      "─────────────",
      "-----",
      "==========",
      "▬▬▬▬▬▬▬▬",
      "━━━━━━━━━━",
      "Hello world",
      "0:44 / 3:39",
      "a ▬▬▬🔘▬▬▬ b",
      "●●●●●",
      "▬▬🔘▬▬🔘▬▬",
      "▰▱▰▱▰▱▰▱",
      "▱▱▱▱▱▱▱▱",
      "■■■■■",
      "□□□□□ todo",
      "|-----",
      "-----|",
      "Score: 3:2 ▬",
      "[==-]",
      "",
    ]) {
      expect(parseBar(line), line).toBeUndefined();
    }
    expect(classifyLines(["0:44 / 3:39"])).toEqual([{ kind: "text" }]);
    expect(classifyLines([null, "0:44 / 3:39"])).toEqual([
      { kind: "text" },
      { kind: "text" },
    ]);
  });
});

describe("descriptions", () => {
  const card = "**Song name**\n▬▬▬🔘▬▬▬▬▬▬\n0:44 / 3:39\nRequested by Maher";

  it("split around a text bar", () => {
    const parts = splitDescription(card);
    expect(parts.map((p) => p.kind)).toEqual(["text", "bar", "text"]);
    expect(parts[0]).toEqual({ kind: "text", text: "**Song name**" });
    expect(parts[2]).toEqual({ kind: "text", text: "Requested by Maher" });
  });

  it("leave the text bar out when the card has a live bar", () => {
    expect(splitDescription(card, true)).toEqual([
      { kind: "text", text: "**Song name**" },
      { kind: "text", text: "Requested by Maher" },
    ]);
  });

  it("stay whole without a bar, and in code blocks", () => {
    expect(splitDescription("Hello\nworld")).toEqual([
      { kind: "text", text: "Hello\nworld" },
    ]);
    const code = "```\n▬▬▬🔘▬▬▬▬▬▬\n```";
    expect(splitDescription(code)).toEqual([{ kind: "text", text: code }]);
  });
});

describe("live bars", () => {
  const bar = { startedAt: 10_000, durationMs: 200_000, pausedAt: null };

  it("stand where the clock says", () => {
    const at = progressAt(bar, 54_000);
    expect(at.elapsedMs).toBe(44_000);
    expect(at.ratio).toBeCloseTo(0.22);
    expect(at.paused || at.ended).toBe(false);
    expect(progressAt(bar, 0).elapsedMs).toBe(0);
    const end = progressAt(bar, 500_000);
    expect(end.elapsedMs).toBe(200_000);
    expect(end.ended).toBe(true);
    const paused = progressAt({ ...bar, pausedAt: 30_000 }, 999_999);
    expect(paused.elapsedMs).toBe(20_000);
    expect(paused.paused).toBe(true);
  });

  it("tick on the whole second", () => {
    expect(nextTickIn(bar, 10_000)).toBe(1005);
    expect(nextTickIn(bar, 10_400)).toBe(605);
    expect(nextTickIn(bar, 9_900)).toBe(105);
  });
});

describe("drawing", () => {
  it("formats times and fills segments", () => {
    expect(clock(44_000)).toBe("0:44");
    expect(clock(219_000)).toBe("3:39");
    expect(clock(3_723_000)).toBe("1:02:03");
    expect(filledSegments(0)).toBe(0);
    expect(filledSegments(1)).toBe(SEGMENTS);
    expect(filledSegments(44 / 219)).toBe(3);
    expect(filledSegments(0.5)).toBe(7);
  });

  it("fills from the start side", () => {
    const s = segmentsFromStart(0.25);
    expect(s).toHaveLength(SEGMENTS);
    expect(s.filter(Boolean)).toHaveLength(4);
    expect(s[0] && s[3] && !s[4]).toBe(true);
  });
});

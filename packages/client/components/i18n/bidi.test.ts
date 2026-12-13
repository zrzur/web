// @vitest-environment jsdom
import { setupI18n } from "@lingui/core";
import { describe, expect, it } from "vitest";

import {
  FSI,
  PDI,
  isolate,
  isolateTranslationValues,
  isolateValues,
  textDirection,
} from "./bidi";

/**
 * Owner, 2026-12-13 (desktop app in German, server "Quran"): the message
 * box read "schreiben آية-اليوم" and Arabic paragraphs started on the left.
 * A name or line someone wrote reads in its own direction; the sentence
 * round it keeps the interface's.
 */

describe("textDirection", () => {
  it("takes the first letter", () => {
    expect(textDirection("مرحبا Quran")).toBe("rtl");
    expect(textDirection("Quran القرآن")).toBe("ltr");
    expect(textDirection("שלום")).toBe("rtl");
    expect(textDirection("Привет")).toBe("ltr");
    expect(textDirection("你好")).toBe("ltr");
  });

  it("skips markup, numbers and punctuation", () => {
    expect(textDirection("> **١٢٣ - آية**")).toBe("rtl");
    expect(textDirection("- 42. مرحبا")).toBe("rtl");
    expect(textDirection("123 !?")).toBeUndefined();
    expect(textDirection("")).toBeUndefined();
  });

  it("does not let a mention, a channel or an emoji code decide", () => {
    expect(textDirection("<@01HZXABCDEF> أهلاً")).toBe("rtl");
    expect(textDirection("<#01HZXABCDEF> مرحبا")).toBe("rtl");
    expect(textDirection(":smile: مرحبا")).toBe("rtl");
  });
});

describe("isolate", () => {
  it("isolates a name in the other direction only", () => {
    expect(isolate("آية-اليوم", "ltr")).toBe(`${FSI}آية-اليوم${PDI}`);
    expect(isolate("general", "rtl")).toBe(`${FSI}general${PDI}`);
    expect(isolate("القرآن على مدار الساعة / Quran", "ltr")).toBe(
      `${FSI}القرآن على مدار الساعة / Quran${PDI}`,
    );
    // the common case keeps its text byte for byte
    expect(isolate("general", "ltr")).toBe("general");
    expect(isolate("عام", "rtl")).toBe("عام");
    expect(isolate("12:30", "rtl")).toBe("12:30");
  });

  it("never isolates twice", () => {
    const once = isolate("عام", "ltr");
    expect(isolate(once, "ltr")).toBe(once);
  });

  it("leaves numbers and elements alone", () => {
    const element = { nodeType: 1 };
    const values = { 0: "عام", count: 3, part: element };
    const out = isolateValues(values, "ltr");
    expect(out).toEqual({ 0: `${FSI}عام${PDI}`, count: 3, part: element });
    expect(values[0]).toBe("عام");
    const same = { 0: "general" };
    expect(isolateValues(same, "ltr")).toBe(same);
  });
});

describe("translations", () => {
  // catalogs as `lingui compile` writes them
  function make(locale: string, messages: Record<string, unknown>) {
    const i18n = setupI18n();
    i18n.load(locale, messages as never);
    i18n.activate(locale);
    isolateTranslationValues(i18n);
    return i18n;
  }

  it("keeps an Arabic channel name inside the German sentence", () => {
    document.documentElement.dir = "ltr";
    const i18n = make("de", { msg: [["0"], " schreiben"] });
    expect(i18n._("msg", { 0: "آية-اليوم" })).toBe(
      `${FSI}آية-اليوم${PDI} schreiben`,
    );
    // the macro's descriptor form, and `t`
    expect(
      i18n._({ id: "msg", message: "Message {0}", values: { 0: "آية" } }),
    ).toBe(`${FSI}آية${PDI} schreiben`);
    expect(i18n.t("msg", { 0: "آية" })).toBe(`${FSI}آية${PDI} schreiben`);
  });

  it("keeps a Latin name inside the Arabic sentence", () => {
    document.documentElement.dir = "rtl";
    const i18n = make("ar", { msg: ["أرسله ", ["0"], " عبر البوت"] });
    expect(i18n._("msg", { 0: "Bob_99" })).toBe(
      `أرسله ${FSI}Bob_99${PDI} عبر البوت`,
    );
    expect(i18n._("msg", { 0: "أحمد" })).toBe("أرسله أحمد عبر البوت");
    document.documentElement.dir = "";
  });

  it("leaves plurals as they are", () => {
    document.documentElement.dir = "rtl";
    const i18n = make("ar", {
      msg: [["0", "plural", { one: ["#", " رسالة"], other: ["#", " رسائل"] }]],
    });
    expect(i18n._("msg", { 0: 3 })).toBe("3 رسائل");
    document.documentElement.dir = "";
  });
});

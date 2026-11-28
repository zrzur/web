import { describe, expect, it } from "vitest";

import {
  CONSOLE_WARNING_LINK,
  showConsoleWarning,
  warningCalls,
  warningLanguage,
} from "./consoleWarning";

describe("console warning", () => {
  it("speaks the app's language, then the browser's, then English", () => {
    expect(warningLanguage("ar", ["en-US"])).toBe("ar");
    expect(warningLanguage(undefined, ["de-AT", "en"])).toBe("de");
    expect(warningLanguage("zh-CN")).toBe("zh-Hans");
    expect(warningLanguage("pt-BR", ["ja"])).toBe("en");
  });

  it("has a big title, the scam explained and where to read more, in all seven languages", () => {
    for (const lang of ["en", "ar", "de", "es", "fr", "ru", "zh-Hans"]) {
      const calls = warningCalls(lang);
      expect(calls.length, lang).toBe(5);
      expect(calls[0][1], lang).toContain("font-size: 56px");
      expect(calls.at(-1)![0], lang).toContain(CONSOLE_WARNING_LINK);
      for (const [text, style] of calls) {
        expect(text.startsWith("%c"), lang).toBe(true);
        expect(style, lang).toBeTruthy();
      }
    }
    expect(warningCalls("ar")[1][1]).toContain("direction: rtl");
  });

  it("prints once, every line styled", () => {
    const printed: unknown[][] = [];
    showConsoleWarning(
      { log: (...args: unknown[]) => printed.push(args) },
      "en",
    );
    expect(printed).toHaveLength(5);
    expect(printed[0][0]).toBe("%cStop!");
  });
});

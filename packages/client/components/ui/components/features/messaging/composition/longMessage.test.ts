import { describe, expect, it } from "vitest";

import {
  LONG_MESSAGE_FILE_NAME,
  canBecomeFile,
  longMessageFile,
  messageLength,
  pasteBecomesFile,
  textFileSize,
} from "./longMessage";

const rules = {
  maxLength: 2000,
  canUpload: true,
  maxFileSize: 20_000_000,
  filesInDraft: 0,
  maxFiles: 5,
};

describe("message length, counted as the server counts", () => {
  it("counts Arabic letters once each", () => {
    expect(messageLength("مرحبا")).toBe(5);
  });

  it("counts an emoji outside the basic plane once, not twice", () => {
    expect("😀".length).toBe(2);
    expect(messageLength("😀")).toBe(1);
    expect(messageLength("a😀b")).toBe(3);
  });

  it("counts joined emoji as their characters, as Rust chars() does", () => {
    // man, zero width joiner, woman, joiner, girl
    expect(messageLength("👨‍👩‍👧")).toBe(5);
    // two regional indicators
    expect(messageLength("🇸🇾")).toBe(2);
  });

  it("counts a lone half of a pair as one character", () => {
    expect(messageLength("\ud83d")).toBe(1);
    expect(messageLength("\ude00x")).toBe(2);
  });
});

describe("pasted text that becomes message.txt", () => {
  it("is pasted as text exactly at the limit", () => {
    expect(pasteBecomesFile("a".repeat(2000), "", "", rules)).toBe(false);
  });

  it("becomes a file one character over the limit", () => {
    expect(pasteBecomesFile("a".repeat(2001), "", "", rules)).toBe(true);
  });

  it("counts emoji as the server does: 2000 emoji fit", () => {
    expect(pasteBecomesFile("😀".repeat(2000), "", "", rules)).toBe(false);
    expect(pasteBecomesFile("😀".repeat(2001), "", "", rules)).toBe(true);
  });

  it("judges a paste in the middle on the whole message", () => {
    const before = "س".repeat(1000);
    const after = "ص".repeat(500);
    expect(pasteBecomesFile("ع".repeat(500), before, after, rules)).toBe(false);
    expect(pasteBecomesFile("ع".repeat(501), before, after, rules)).toBe(true);
  });

  it("ignores spaces the box trims before sending", () => {
    expect(pasteBecomesFile(`  ${"a".repeat(2000)}\n\n`, "", "", rules)).toBe(
      false,
    );
  });

  it("follows the person's own limit (Plus: 4000)", () => {
    const plus = { ...rules, maxLength: 4000 };
    expect(pasteBecomesFile("a".repeat(3000), "", "", plus)).toBe(false);
    expect(pasteBecomesFile("a".repeat(4001), "", "", plus)).toBe(true);
  });

  it("stays text where files can't be sent", () => {
    const noFiles = { ...rules, canUpload: false };
    expect(pasteBecomesFile("a".repeat(5000), "", "", noFiles)).toBe(false);
  });

  it("stays text when the draft already holds the most files", () => {
    const full = { ...rules, filesInDraft: 5 };
    expect(pasteBecomesFile("a".repeat(5000), "", "", full)).toBe(false);
  });

  it("stays text when the file would be over the size limit", () => {
    const small = { ...rules, maxFileSize: 1000 };
    expect(pasteBecomesFile("a".repeat(2500), "", "", small)).toBe(false);
  });
});

describe("the whole message as a file", () => {
  it("needs some text", () => {
    expect(canBecomeFile("   ", rules)).toBe(false);
    expect(canBecomeFile("hello", rules)).toBe(true);
  });

  it("measures the file in UTF-8 bytes (Arabic letters are two)", () => {
    expect(textFileSize("abc")).toBe(3);
    expect(textFileSize("مرحبا")).toBe(10);
    expect(textFileSize("😀")).toBe(4);
    expect(
      canBecomeFile("م".repeat(600), { ...rules, maxFileSize: 1000 }),
    ).toBe(false);
  });

  it("is a plain text file named message.txt, text kept as written", async () => {
    const text = "سطر أول\nsecond line 😀\n";
    const file = longMessageFile(text);
    expect(file.name).toBe(LONG_MESSAGE_FILE_NAME);
    expect(file.name).toBe("message.txt");
    expect(file.type).toBe("text/plain");
    expect(file.size).toBe(textFileSize(text));
    expect(await file.text()).toBe(text);
  });
});

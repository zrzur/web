import { describe, expect, it } from "vitest";

import { passwordStrength } from "./passwordStrength";

describe("passwordStrength", () => {
  it("is empty for no password", () => {
    expect(passwordStrength("")).toBe(0);
  });

  it("is weak when short or repetitive", () => {
    expect(passwordStrength("Ab1!")).toBe(1);
    expect(passwordStrength("aaaaaaaaaaaa")).toBe(1);
    expect(passwordStrength("121212121212")).toBe(1);
    expect(passwordStrength("abcdefghij")).toBe(1);
  });

  it("grows with variety and length", () => {
    expect(passwordStrength("abcdefgh12")).toBe(2);
    expect(passwordStrength("Abcdefgh12")).toBe(2);
    expect(passwordStrength("Abcdefgh12!x")).toBe(3);
    expect(passwordStrength("Abcdefgh12!xyz")).toBe(4);
    expect(passwordStrength("correct horse battery staple")).toBe(3);
  });

  it("counts letters of scripts without case", () => {
    expect(passwordStrength("كلمة سر طويلة 2026")).toBe(3);
    expect(passwordStrength("كلمة سر طويلة جدًا 2026!")).toBe(4);
  });
});

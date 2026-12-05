import { describe, expect, it } from "vitest";

import { handoffCode } from "./voiceSignInCode";

describe("handoffCode", () => {
  it("takes a code as the server makes them", () => {
    expect(handoffCode("?code=AbCdEfGhIjKlMnOpQrSt_-12")).toBe(
      "AbCdEfGhIjKlMnOpQrSt_-12",
    );
  });

  it("sends nothing for anything else", () => {
    expect(handoffCode("")).toBeUndefined();
    expect(handoffCode("?code=short")).toBeUndefined();
    expect(handoffCode("?code=../../users/@me/aaaaaaaaaaaa")).toBeUndefined();
    expect(handoffCode("?code=AbCdEfGhIjKlMnOpQrSt_-12x")).toBeUndefined();
  });
});

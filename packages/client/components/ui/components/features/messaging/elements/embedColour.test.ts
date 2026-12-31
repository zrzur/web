import { describe, expect, it } from "vitest";

import { embedColour } from "./embedColour";

describe("embedColour", () => {
  it("takes plain colours", () => {
    for (const colour of [
      "#fff",
      "#E0195F",
      "#e0195f80",
      "red",
      "rgb(1, 2, 3)",
    ])
      expect(embedColour(colour)).toBe(colour);
  });

  it("takes nothing that could load or change more than a colour", () => {
    for (const colour of [
      undefined,
      null,
      "",
      "url(https://example.com/a.png)",
      "var(--z-accent)",
      "linear-gradient(red, blue)",
      "red; background: url(x)",
    ])
      expect(embedColour(colour)).toBeUndefined();
  });
});

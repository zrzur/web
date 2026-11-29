import { describe, expect, it } from "vitest";

import { pickerOrigin } from "./pickerOrigin";

describe("where the emoji and GIF picker grows from", () => {
  it("the corner of its button, in English", () => {
    // above the button, its end edge on the button's: the bottom right
    expect(pickerOrigin("top-end", false)).toBe("100% 100%");
    expect(pickerOrigin("top-start", false)).toBe("0% 100%");
    expect(pickerOrigin("bottom", false)).toBe("50% 0%");
  });

  it("the mirrored corner in Arabic, where the end is on the left", () => {
    expect(pickerOrigin("top-end", true)).toBe("0% 100%");
    expect(pickerOrigin("top-start", true)).toBe("100% 100%");
  });

  it("the side facing its button when placed beside it", () => {
    expect(pickerOrigin("left", false)).toBe("100% 50%");
    expect(pickerOrigin("right", true)).toBe("0% 50%");
  });
});

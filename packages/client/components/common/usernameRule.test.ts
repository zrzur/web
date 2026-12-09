import { describe, expect, it } from "vitest";

import { usernameProblem } from "./usernameRule";

// The server's username rule, said while typing: Latin letters, digits,
// _ and ., no two dots in a row, at least 2 characters.

describe("usernameProblem", () => {
  it("accepts Latin names with digits, _ and .", () => {
    for (const name of ["layla", "Omar_99", "nour.alhuda", "x2"]) {
      expect(usernameProblem(name)).toBeUndefined();
    }
  });

  it("refuses other scripts, spaces and dashes", () => {
    for (const name of ["ليلى", "Reemريم", "a b", "khaled-1", "Ꭺdmin"]) {
      expect(usernameProblem(name)).toBe("characters");
    }
  });

  it("refuses two dots in a row and a single character", () => {
    expect(usernameProblem("nour..x")).toBe("dots");
    expect(usernameProblem("a")).toBe("short");
  });
});

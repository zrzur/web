import { describe, expect, it } from "vitest";

import { roleInk } from "./roleInk";

describe("roleInk", () => {
  it("is the role colour itself", () => {
    expect(roleInk("#ec4899")).toBe("#ec4899");
    expect(roleInk("rgb(236, 72, 153)")).toBe("rgb(236, 72, 153)");
  });

  it("is the first colour of a role gradient", () => {
    expect(roleInk("linear-gradient(90deg, #ff0080, #7928ca)")).toBe("#ff0080");
    expect(
      roleInk("linear-gradient(to right, rgb(1, 2, 3) 0%, #fff 100%)"),
    ).toBe("rgb(1, 2, 3)");
  });

  it("says nothing of a gradient it can't read", () => {
    expect(roleInk("linear-gradient(90deg, red, blue)")).toBeUndefined();
  });
});

import { expect, test } from "vitest";

import { sizeUnit } from "./sizeUnit";

test("a size carries the unit of the reader's language", () => {
  expect(["en", "de", "es", "zh-Hans"].map((l) => sizeUnit("MB", l))).toEqual(
    Array(4).fill("MB"),
  );
  expect(sizeUnit("MB", "fr")).toBe("Mo");
  expect(sizeUnit("KB", "ru")).toBe("КБ");
  expect(sizeUnit("MB", "ar")).toBe("م.ب");
  expect(sizeUnit("B")).toBe("B");
});

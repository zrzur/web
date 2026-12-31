import { beforeAll, expect, test } from "vitest";

import { humanFileSize } from "./humanFileSize";

beforeAll(() => {
  document.documentElement.lang = "en";
});

test("a round limit is written in its own unit", () => {
  expect(humanFileSize(1_000_000)).toBe("1 MB");
  expect(humanFileSize(1_000)).toBe("1 KB");
  expect(humanFileSize(999)).toBe("999 B");
  expect(humanFileSize(3_500_000)).toBe("3.5 MB");
});

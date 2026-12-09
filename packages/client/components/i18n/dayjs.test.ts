import { i18n } from "@lingui/core";
import { beforeAll, describe, expect, it } from "vitest";

import { loadTimeLocale, timeLocale } from "./dayjs";
import { Languages } from "./Languages";

describe("loadTimeLocale", () => {
  // the calendar strings go through Lingui, which needs an active locale
  beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));

  it("keeps the newest language when an older load finishes last", async () => {
    // German comes from a file (slower), Arabic is already in the app
    const older = loadTimeLocale(Languages.de, {});
    const newer = loadTimeLocale(Languages.ar, {});
    await Promise.all([older, newer]);
    expect(timeLocale()[0]).toBe("ar");
  });
});

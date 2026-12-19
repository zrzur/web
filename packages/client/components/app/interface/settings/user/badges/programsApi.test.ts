import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  PROGRAM_BADGE,
  failureCode,
  informationOnly,
  programOf,
  programsApi,
} from "./programsApi";

describe("badge programs", () => {
  it("each program leads to its badge and back", () => {
    expect(programOf("partner")).toBe("partner");
    // Verified Server Owner is cancelled (owner, 2026-11-24): the Verified
    // Server program leads to the server's mark, applied for in server settings
    expect(programOf("verified_server_owner")).toBeUndefined();
    expect(PROGRAM_BADGE.verified_server).toBe("server_verified");
    expect(programOf("verified_bot_developer")).toBe("verified_bot");
    expect(programOf("creator")).toBeUndefined();
    expect(PROGRAM_BADGE.verified_bot).toBe("verified_bot_developer");
  });

  it("reads the code of a refused request, nothing else", () => {
    expect(
      failureCode({ type: "FailedValidation", error: "reapply_wait" }),
    ).toBe("reapply_wait");
    expect(
      failureCode(
        JSON.stringify({
          type: "FailedValidation",
          error: "not_eligible:members",
        }),
      ),
    ).toBe("not_eligible:members");
    expect(failureCode({ type: "NotFound" })).toBeUndefined();
    expect(failureCode("not json")).toBeUndefined();
    expect(failureCode(undefined)).toBeUndefined();
  });

  it("calls the program routes with their bodies", async () => {
    const calls: [string, string, unknown][] = [];
    const api = {
      get: vi.fn(
        async (path: string, params?: object) => (
          calls.push(["GET", path, params]),
          []
        ),
      ),
      post: vi.fn(
        async (path: string, body?: object) => (
          calls.push(["POST", path, body]),
          {}
        ),
      ),
      patch: vi.fn(
        async (path: string, body?: object) => (
          calls.push(["PATCH", path, body]),
          {}
        ),
      ),
    };
    const client = { api } as never;
    await programsApi.eligibility(client, "verified_server", "S1", true);
    await programsApi.create(client, {
      program: "partner",
      target_id: "S2",
      authorized: true,
    });
    await programsApi.challenge(client, "A1", "dns", "example.org");
    await programsApi.challenge(
      client,
      "A1",
      "discord",
      "https://discord.gg/studio",
    );
    await programsApi.appeal(client, "A1", "Our site links to the server now.");
    expect(calls).toEqual([
      [
        "GET",
        "/badges/programs/verified_server/eligibility",
        { target: "S1", exception: true },
      ],
      [
        "POST",
        "/badges/applications",
        { program: "partner", target_id: "S2", authorized: true },
      ],
      [
        "POST",
        "/badges/applications/A1/ownership",
        { method: "dns", domain: "example.org" },
      ],
      [
        "POST",
        "/badges/applications/A1/ownership",
        { method: "discord", domain: "https://discord.gg/studio" },
      ],
      [
        "POST",
        "/badges/applications/A1/appeal",
        { text: "Our site links to the server now." },
      ],
    ]);
  });

  it("Verified Server's members and age are information only (K36)", () => {
    expect(informationOnly("verified_server", { code: "members" })).toBe(true);
    expect(informationOnly("verified_server", { code: "age" })).toBe(true);
    expect(informationOnly("verified_server", { code: "owner" })).toBe(false);
    expect(informationOnly("partner", { code: "members" })).toBe(false);
  });

  it("Verified Server's verified-elsewhere texts are in seven languages (K36)", () => {
    const texts = [
      "Show that it is officially yours",
      "Verified elsewhere: a Discord server",
      "Verified elsewhere: an account on another platform",
      "Discord invite link",
      "Link to the verified account",
      "Discord shows your code on {0}, a server Discord has verified.",
      "Discord does not mark this server as verified or partnered. Use the official domain or a verified account instead.",
      "information for the reviewer, not a condition",
      "Genuine human members: {value}",
      "Verified. The mark is on your server now.",
    ];
    for (const locale of ["en", "ar", "de", "fr", "es", "ru", "zh-Hans"]) {
      const po = readFileSync(
        new URL(
          `../../../../../i18n/catalogs/${locale}/messages.po`,
          import.meta.url,
        ),
        "utf-8",
      );
      for (const text of texts) {
        const at = po.indexOf(`msgid ${JSON.stringify(text)}`);
        expect(at, `${locale}: ${text}`).toBeGreaterThan(-1);
        const translated = JSON.parse(
          /msgstr (".*")/.exec(po.slice(at))![1],
        ) as string;
        expect(translated.length, `${locale}: ${text}`).toBeGreaterThan(0);
        if (locale === "ar") expect(translated).toMatch(/[؀-ۿ]/);
        // the same placeholders in every language
        expect(translated.match(/\{\w+\}/g) ?? []).toEqual(
          text.match(/\{\w+\}/g) ?? [],
        );
      }
    }
  });

  it("every program text is translated in ar and de", () => {
    const json = JSON.parse(
      readFileSync(
        new URL(
          "../../../../../../scripts/i18n/ui-2026112403.json",
          import.meta.url,
        ),
        "utf-8",
      ),
    ) as Record<string, [string, string]>;
    const catalog = (locale: string) =>
      readFileSync(
        new URL(
          `../../../../../i18n/catalogs/${locale}/messages.po`,
          import.meta.url,
        ),
        "utf-8",
      );
    const ar = catalog("ar");
    const de = catalog("de");
    expect(Object.keys(json).length).toBeGreaterThan(90);
    for (const [english, [arabic, german]] of Object.entries(json)) {
      expect(arabic, english).toMatch(/[؀-ۿ]/);
      expect(german.length, english).toBeGreaterThan(0);
      expect(ar).toContain(`msgstr ${JSON.stringify(arabic)}`);
      expect(de).toContain(`msgstr ${JSON.stringify(german)}`);
      // the same placeholders in every language
      const holes = (text: string) =>
        [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(holes(arabic), english).toEqual(holes(english));
      expect(holes(german), english).toEqual(holes(english));
    }
  });
});

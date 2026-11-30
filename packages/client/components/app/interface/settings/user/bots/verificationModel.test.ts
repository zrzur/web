import { describe, expect, it } from "vitest";

import { linkChanges, linkProblem, linksOf } from "./botLinks";
import {
  VerificationState,
  canApplyNow,
  missingIntents,
  requirements,
  stageOf,
  teamLines,
} from "./verificationModel";

const request = (status: string, extra = {}) => ({
  _id: "r",
  bot_id: "b",
  statement: "x",
  status,
  created_at: 1,
  ...extra,
});

describe("stageOf", () => {
  it.each([
    [{ verified: false }, "draft"],
    [{ verified: false, request: request("Pending") }, "waiting"],
    [{ verified: false, request: request("ChangesRequested") }, "changes"],
    [{ verified: true, request: request("Approved") }, "verified"],
    [{ verified: false, request: request("Denied") }, "refused"],
    [{ verified: false, request: request("Revoked") }, "removed"],
    [{ verified: false, request: request("Withdrawn") }, "withdrawn"],
    // a verified bot asking for more intents waits like any request
    [{ verified: true, request: request("Pending") }, "waiting"],
    [{ verified: true, request: request("Withdrawn") }, "verified"],
  ] as [VerificationState, string][])("%o is %s", (state, stage) => {
    expect(stageOf(state)).toBe(stage);
  });
});

describe("canApplyNow", () => {
  const now = 1_000;
  it("asks once, never twice at a time", () => {
    expect(canApplyNow({ verified: false }, 0, now)).toBe(true);
    expect(
      canApplyNow({ verified: false, request: request("Pending") }, 0, now),
    ).toBe(false);
    expect(
      canApplyNow(
        { verified: false, request: request("ChangesRequested") },
        0,
        now,
      ),
    ).toBe(false);
  });
  it("waits after a refusal until the date the server gives", () => {
    const refused = {
      verified: false,
      request: request("Denied"),
      can_apply_at: now + 1,
    };
    expect(canApplyNow(refused, 0, now)).toBe(false);
    expect(canApplyNow(refused, 0, now + 1)).toBe(true);
    expect(
      canApplyNow({ verified: false, request: request("Withdrawn") }, 0, now),
    ).toBe(true);
  });
  it("lets a verified bot ask only for intents it doesn't have", () => {
    const verified = { verified: true, request: request("Approved") };
    expect(canApplyNow(verified, 0, now)).toBe(false);
    expect(canApplyNow(verified, 1024, now)).toBe(true);
    expect(missingIntents(1024 | 2048, 1024)).toBe(2048);
  });
});

describe("requirements", () => {
  it("lists the bot's details, then the owner's lines", () => {
    const list = requirements({
      description: " ",
      privacy: "https://example.org/p",
      terms: "",
      checks: [
        { code: "owner", met: true },
        { code: "bot_active", met: true },
        { code: "bot_age", value: 3, needed: 30 },
        { code: "email", met: true },
        { code: "adult", met: false },
      ],
    });
    expect(list.map((line) => [line.code, line.met])).toEqual([
      ["description", false],
      ["privacy", true],
      ["terms", false],
      ["email", true],
      ["adult", false],
    ]);
  });
  it("shows a suspended bot, and the lines the team weighs apart", () => {
    const checks = [
      { code: "bot_active", met: false },
      { code: "bot_age", value: 3, needed: 30 },
      { code: "legit_servers", value: 0, needed: 25 },
    ];
    expect(
      requirements({ description: "a", privacy: "a", terms: "a", checks })
        .map((line) => line.code)
        .includes("bot_active"),
    ).toBe(true);
    expect(teamLines(checks).map((line) => line.code)).toEqual([
      "bot_age",
      "legit_servers",
    ]);
  });
});

describe("bot links", () => {
  it("accepts https links only, and empty", () => {
    expect(linkProblem("")).toBeUndefined();
    expect(linkProblem(" https://example.org/privacy ")).toBeUndefined();
    expect(linkProblem("http://example.org")).toBe("https");
    expect(linkProblem("javascript:alert(1)")).toBe("https");
    expect(linkProblem("https://u:p@example.org")).toBe("https");
    expect(linkProblem(`https://example.org/${"a".repeat(200)}`)).toBe("long");
  });
  it("sends only what changed, and removes emptied links", () => {
    const saved = linksOf({
      privacy_policy_url: "https://a.org/p",
      terms_of_service_url: "https://a.org/t",
    });
    expect(linkChanges(saved, { ...saved })).toBeUndefined();
    expect(
      linkChanges(saved, {
        ...saved,
        privacy_policy_url: " https://a.org/p2 ",
        terms_of_service_url: "",
        website_url: "https://a.org",
      }),
    ).toEqual({
      privacy_policy_url: "https://a.org/p2",
      website_url: "https://a.org",
      remove: ["TermsOfServiceURL"],
    });
  });
});

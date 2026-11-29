import { describe, expect, it } from "vitest";

import {
  draftProblem,
  findPresetRule,
  INSULT_WORDS,
  INSULTS_RULE_ID,
  insultsRule,
  newRule,
  parseList,
  PRESET_RULE_ID,
  presetTrigger,
  togglePreset,
  upsertRule,
  withPresetAllow,
} from "./automod";

describe("AutoMod drafts", () => {
  it("reads lists one per line or comma separated, Arabic comma too", () => {
    expect(parseList("spam\n free nitro ,scam*،  احتيال\n\n")).toEqual([
      "spam",
      "free nitro",
      "scam*",
      "احتيال",
    ]);
  });

  it("gives new rules a free id and a block action", () => {
    const first = newRule("Keywords", []);
    const second = newRule("MentionSpam", [first]);
    expect(first.id).not.toBe(second.id);
    expect(second.actions.block).toBe(true);
  });

  it("says what is missing before saving", () => {
    const rule = newRule("Keywords", []);
    expect(draftProblem(rule)).toBe("name");
    rule.name = "Bad words";
    expect(draftProblem(rule)).toBe("words");
    rule.trigger = { type: "Keywords", words: ["spam"] };
    expect(draftProblem(rule)).toBeUndefined();
    rule.actions = {};
    expect(draftProblem(rule)).toBe("action");

    const links = newRule("LinkSpam", []);
    links.name = "Links";
    links.trigger = { type: "LinkSpam", allowed_domains: [] };
    expect(draftProblem(links)).toBe("links");
  });

  it("replaces an edited rule in place", () => {
    const a = { ...newRule("Keywords", []), name: "a" };
    const b = { ...newRule("MentionSpam", [a]), name: "b" };
    expect(upsertRule([a, b], { ...a, name: "A" }).map((r) => r.name)).toEqual([
      "A",
      "b",
    ]);
    expect(upsertRule([a], b)).toHaveLength(2);
  });
});

describe("the optional insults list", () => {
  it("is an ordinary rule that blocks, with a fixed id", () => {
    const rule = insultsRule("Arabic insults");
    expect(rule.id).toBe(INSULTS_RULE_ID);
    expect(rule.enabled).toBe(true);
    expect(rule.actions.block).toBe(true);
    expect(rule.trigger).toEqual({
      type: "Keywords",
      words: INSULT_WORDS,
      allow: [],
    });
  });
});

describe("commonly flagged words (Zrzur Shield)", () => {
  const other = { ...newRule("MentionSpam", []), name: "Mentions" };

  it("keeps every chosen preset in one blocking rule", () => {
    let rules = togglePreset([other], "SexualContent", "Flagged words");
    expect(rules).toHaveLength(2);
    const rule = findPresetRule(rules)!;
    expect(rule.id).toBe(PRESET_RULE_ID);
    expect(rule.name).toBe("Flagged words");
    expect(rule.actions.block).toBe(true);
    expect(draftProblem(rule)).toBeUndefined();

    rules = togglePreset(rules, "InsultsAndSlurs", "ignored");
    expect(rules).toHaveLength(2);
    expect(rules[0]).toBe(other);
    // in the server's order, whatever order they were switched on in
    expect(presetTrigger(findPresetRule(rules)!)).toEqual({
      type: "Preset",
      presets: ["InsultsAndSlurs", "SexualContent"],
      allow: [],
    });
  });

  it("keeps the actions and the allow list, and goes with the last preset", () => {
    let rules = togglePreset([], "SevereProfanity", "Flagged words");
    rules = [
      withPresetAllow(
        { ...rules[0], actions: { alert_channel: "C1", timeout_minutes: 10 } },
        ["fine", "fine", "x".repeat(61)],
      ),
    ];
    rules = togglePreset(rules, "InsultsAndSlurs", "Flagged words");
    const rule = findPresetRule(rules)!;
    expect(rule.actions).toEqual({ alert_channel: "C1", timeout_minutes: 10 });
    expect(presetTrigger(rule)!.allow).toEqual(["fine"]);

    rules = togglePreset(rules, "InsultsAndSlurs", "Flagged words");
    rules = togglePreset(rules, "SevereProfanity", "Flagged words");
    expect(rules).toEqual([]);
  });

  it("cuts the allow list to what the server takes", () => {
    const [rule] = togglePreset([], "SexualContent", "Flagged words");
    const words = Array.from({ length: 150 }, (_, n) => `word${n}`);
    expect(presetTrigger(withPresetAllow(rule, words))!.allow).toHaveLength(
      100,
    );
  });

  it("is not a preset rule when it is any other rule", () => {
    expect(presetTrigger(other)).toBeUndefined();
    expect(findPresetRule([other])).toBeUndefined();
  });
});

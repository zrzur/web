import type { AutoModRule, AutoModTrigger } from "@zrzur/sdk/solid";

export type TriggerType = AutoModTrigger["type"];

export const TRIGGER_TYPES: TriggerType[] = [
  "Keywords",
  "MentionSpam",
  "LinkSpam",
  "RepeatedMessages",
];

/** Most rules a server may have (the server refuses more) */
export const MAX_RULES = 10;

/** Fixed id: the optional list shows as switched on when this rule exists */
export const INSULTS_RULE_ID = "preset-arabic-insults";

/** Words that left the platform list: each server decides about them */
export const INSULT_WORDS = ["يا كلب", "يا حمار", "عاهرة"];

/** The optional list as an ordinary rule, which the owner can then edit */
export function insultsRule(name: string): AutoModRule {
  return {
    ...newRule("Keywords", []),
    id: INSULTS_RULE_ID,
    name,
    trigger: { type: "Keywords", words: [...INSULT_WORDS], allow: [] },
  };
}

/** A word list kept by Zrzur Shield ("Commonly flagged words") */
export type AutoModPreset =
  | "InsultsAndSlurs"
  | "SexualContent"
  | "SevereProfanity";

export const PRESETS: AutoModPreset[] = [
  "InsultsAndSlurs",
  "SexualContent",
  "SevereProfanity",
];

/** The trigger of the preset rule (newer than the SDK's types) */
export type PresetTrigger = {
  type: "Preset";
  presets: AutoModPreset[];
  allow?: string[];
};

/** Fixed id of the one rule that holds the chosen presets */
export const PRESET_RULE_ID = "preset-shield";

/** Longest allow list of the preset rule, and longest word on it */
export const PRESET_ALLOW_MAX = 100;
export const PRESET_WORD_MAX = 60;

/** The preset trigger of a rule, when it has one */
export function presetTrigger(rule: AutoModRule): PresetTrigger | undefined {
  const trigger = rule.trigger as AutoModTrigger | PresetTrigger;
  return trigger.type === "Preset" ? trigger : undefined;
}

/** The rule that holds the presets, if the server has one */
export function findPresetRule(rules: AutoModRule[]) {
  return rules.find((rule) => presetTrigger(rule));
}

/**
 * The rules after a preset is switched on or off: the presets live in one
 * rule (it counts as one of the server's rules), which goes when the last
 * preset is switched off. A new rule blocks, like the other rules.
 */
export function togglePreset(
  rules: AutoModRule[],
  preset: AutoModPreset,
  name: string,
): AutoModRule[] {
  const current = findPresetRule(rules);
  const chosen = new Set(current ? presetTrigger(current)!.presets : []);
  if (chosen.has(preset)) chosen.delete(preset);
  else chosen.add(preset);
  const presets = PRESETS.filter((entry) => chosen.has(entry));
  if (!presets.length) return rules.filter((rule) => rule !== current);
  const trigger: PresetTrigger = {
    type: "Preset",
    presets,
    allow: current ? (presetTrigger(current)!.allow ?? []) : [],
  };
  const rule: AutoModRule = {
    ...(current ?? { ...newRule("Keywords", rules), id: PRESET_RULE_ID }),
    name: current?.name || name,
    trigger: trigger as unknown as AutoModTrigger,
  };
  return current
    ? rules.map((entry) => (entry === current ? rule : entry))
    : [...rules, rule];
}

/** The preset rule with a new allow list, cut to what the server takes */
export function withPresetAllow(rule: AutoModRule, allow: string[]) {
  const trigger = presetTrigger(rule)!;
  const words = [...new Set(allow)]
    .filter((word) => word.length <= PRESET_WORD_MAX)
    .slice(0, PRESET_ALLOW_MAX);
  return {
    ...rule,
    trigger: { ...trigger, allow: words } as unknown as AutoModTrigger,
  };
}

/** A list typed one per line or separated by commas */
export function parseList(text: string): string[] {
  return text
    .split(/[\n,،]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function formatList(items?: string[]): string {
  return (items ?? []).join("\n");
}

/** The trigger a new rule of this type starts with */
export function defaultTrigger(type: TriggerType): AutoModTrigger {
  switch (type) {
    case "Keywords":
      return { type, words: [], allow: [] };
    case "MentionSpam":
      return { type, max: 5 };
    case "LinkSpam":
      return { type, new_member_minutes: 10, allowed_domains: [] };
    case "RepeatedMessages":
      return { type, channels: 3, seconds: 30 };
  }
}

/** A new rule with a free id */
export function newRule(
  type: TriggerType,
  existing: AutoModRule[],
): AutoModRule {
  let n = existing.length + 1;
  while (existing.some((rule) => rule.id === `rule${n}`)) n++;
  return {
    id: `rule${n}`,
    name: "",
    enabled: true,
    trigger: defaultTrigger(type),
    actions: { block: true },
    exempt_roles: [],
    exempt_channels: [],
  };
}

/** Why a draft can't be saved yet, or undefined when it can */
export function draftProblem(
  rule: AutoModRule,
): "name" | "words" | "number" | "links" | "action" | undefined {
  if (!rule.name.trim()) return "name";
  const trigger = rule.trigger;
  if (trigger.type === "Keywords" && !trigger.words.length) return "words";
  if (
    trigger.type === "MentionSpam" &&
    !(trigger.max >= 1 && trigger.max <= 50)
  )
    return "number";
  if (
    trigger.type === "RepeatedMessages" &&
    !(
      trigger.channels >= 2 &&
      trigger.channels <= 20 &&
      trigger.seconds >= 1 &&
      trigger.seconds <= 3600
    )
  )
    return "number";
  if (
    trigger.type === "LinkSpam" &&
    !trigger.new_member_minutes &&
    !trigger.allowed_domains?.length
  )
    return "links";
  const actions = rule.actions;
  if (!actions.block && !actions.alert_channel && !actions.timeout_minutes)
    return "action";
  return undefined;
}

/** Replace or add a rule, keeping the order */
export function upsertRule(rules: AutoModRule[], rule: AutoModRule) {
  return rules.some((entry) => entry.id === rule.id)
    ? rules.map((entry) => (entry.id === rule.id ? rule : entry))
    : [...rules, rule];
}

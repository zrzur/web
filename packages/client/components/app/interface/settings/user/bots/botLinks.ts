import { isHttpsLink } from "./verificationLinks";

/**
 * A bot's links (General tab). They can be changed at any time: before a
 * verification request, while it waits, after approval and after a
 * refusal (owner, 2026-11-30). The server takes them on `PATCH /bots/{id}`
 * and clears one with `remove`.
 */
export const BOT_LINKS = [
  { key: "privacy_policy_url", remove: "PrivacyPolicyURL" },
  { key: "terms_of_service_url", remove: "TermsOfServiceURL" },
  { key: "website_url", remove: "WebsiteURL" },
  { key: "support_url", remove: "SupportURL" },
] as const;

export type BotLinkKey = (typeof BOT_LINKS)[number]["key"];
export type BotLinks = Record<BotLinkKey, string>;

/** The server's limit for one link */
export const LINK_MAX = 200;

/** The links as the server sent them (a missing one is empty) */
export function linksOf(record?: Partial<Record<BotLinkKey, unknown>>) {
  const links = {} as BotLinks;
  for (const { key } of BOT_LINKS) {
    const value = record?.[key];
    links[key] = typeof value === "string" ? value : "";
  }
  return links;
}

/** Why a link can't be saved, or undefined; empty means "no link" */
export function linkProblem(value: string): "https" | "long" | undefined {
  const text = value.trim();
  if (!text) return undefined;
  if ([...text].length > LINK_MAX) return "long";
  return isHttpsLink(text) ? undefined : "https";
}

/**
 * What to send to save `next` over `saved`: changed links are set, emptied
 * ones removed, the rest left out. Undefined when nothing changed.
 */
export function linkChanges(saved: BotLinks, next: BotLinks) {
  const changes: Partial<BotLinks> & { remove?: string[] } = {};
  const remove: string[] = [];
  for (const { key, remove: field } of BOT_LINKS) {
    const before = saved[key].trim();
    const after = next[key].trim();
    if (before === after) continue;
    if (after) changes[key] = after;
    else remove.push(field);
  }
  if (remove.length) changes.remove = remove;
  return Object.keys(changes).length ? changes : undefined;
}

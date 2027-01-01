import {
  type OwnLinkOptions,
  parseOwnLink,
} from "@revolt/modal/modals/ownLink";

/** At most this many cards under one message */
const CARDS = 5;

/**
 * The pieces outside a pair of marks: every second one is inside, but for
 * the last after a mark that is never closed
 */
const outside = (text: string, mark: string) =>
  text.split(mark).filter((_, i, all) => i % 2 === 0 || i + 1 === all.length);

/** What of a message may have a card: nothing in code or behind a spoiler */
export const openText = (content: string) =>
  outside(content, "```")
    .flatMap((text) => outside(text, "`"))
    .flatMap((text) => outside(text, "||"));

/**
 * The codes of our invite links in a message, each once, in their order: a
 * card stands under the text for each. Not for links in code, behind a
 * spoiler or in `<…>`, which asks for no card.
 */
export function inviteCodes(
  content: string | undefined | null,
  options: OwnLinkOptions = {},
): string[] {
  if (!content?.includes("://")) return [];
  const codes = new Set<string>();
  for (const text of openText(content)) {
    for (const part of text.split(/[\s()[\]"«»]+/)) {
      const word = part.replace(/^[*_~]+/, "").replace(/[.,!?;:،؛؟*_~]+$/, "");
      if (!/^https?:\/\//i.test(word)) continue;
      const own = parseOwnLink(word, options);
      if (own?.kind === "invite") codes.add(own.code);
      if (codes.size === CARDS) return [...codes];
    }
  }
  return [...codes];
}

import type { I18n } from "@lingui/core";

/**
 * Text direction of things people and bots write, apart from the interface.
 *
 * The interface reads in its language's direction (Arabic right to left);
 * a name, a message line or a channel title reads in its own. Two tools:
 *
 * - `textDirection` finds the direction a piece of text reads in, from its
 *   first letter (Unicode's "first strong character" rule), for places that
 *   must set `dir` themselves (an editor line; jsdom has no `dir="auto"`).
 * - `isolateValues` wraps the names put into a translated sentence in
 *   FIRST STRONG ISOLATE … POP DIRECTIONAL ISOLATE, so an Arabic channel name
 *   in "Message {0}" (German "{0} schreiben") cannot pull the sentence round
 *   it, nor a Latin name the Arabic one. Every Lingui `t`, `_` and `<Trans>`
 *   goes through `isolateTranslationValues` (I18nProvider).
 */

/** Hebrew, Arabic, Syriac, Thaana, N'Ko, Samaritan, Mandaic and their forms */
const RTL_LETTER =
  /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]|\uD802[\uDC00-\uDFFF]|\uD803[\uDC00-\uDE7F]|\uD83A[\uDC00-\uDFFF]|\uD83B[\uDC00-\uDEFF]/;

/** A letter of any script (strong characters are letters, near enough) */
const LETTER = /\p{L}/u;

/** Mentions, channel links, custom emoji and timestamps in raw message text */
const TOKENS = /<[@#%&:!][^>\s]*>|:[A-Za-z0-9_~-]+:/g;

/** First strong (letter) character's direction, or undefined if none */
export function textDirection(text: string): "ltr" | "rtl" | undefined {
  for (const char of text.replace(TOKENS, " ")) {
    if (RTL_LETTER.test(char)) return "rtl";
    if (LETTER.test(char)) return "ltr";
  }
  return undefined;
}

/** Does the text hold a letter of the given direction anywhere? */
function hasLetterOf(text: string, dir: "ltr" | "rtl") {
  for (const char of text) {
    if (
      dir === "rtl"
        ? RTL_LETTER.test(char)
        : LETTER.test(char) && !RTL_LETTER.test(char)
    )
      return true;
  }
  return false;
}

export const FSI = "\u2068";
export const PDI = "\u2069";

/**
 * Isolate a value for a sentence in the given direction: only when it holds
 * letters of the other direction, so the text of the common case (an English
 * name in English) stays byte for byte the same.
 */
export function isolate(value: string, uiDir: "ltr" | "rtl") {
  if (value.startsWith(FSI)) return value;
  return hasLetterOf(value, uiDir === "rtl" ? "ltr" : "rtl")
    ? FSI + value + PDI
    : value;
}

/** Interface direction, as `applyDocumentDirection` set it on <html> */
export function interfaceDirection(): "ltr" | "rtl" {
  return typeof document !== "undefined" &&
    document.documentElement.dir === "rtl"
    ? "rtl"
    : "ltr";
}

/**
 * Isolate the string values of a translation. Numbers (plurals) and elements
 * (`<Trans>` parts) are left alone; the catalogs use no `select`, whose key
 * must stay as written.
 */
export function isolateValues<T extends Record<string, unknown> | undefined>(
  values: T,
  uiDir = interfaceDirection(),
): T {
  if (!values) return values;
  let changed: Record<string, unknown> | undefined;
  for (const key in values) {
    const value = values[key];
    if (typeof value !== "string") continue;
    const isolated = isolate(value, uiDir);
    if (isolated === value) continue;
    changed ??= { ...values };
    changed[key] = isolated;
  }
  return (changed ?? values) as T;
}

type Translate = (id: unknown, values?: unknown, options?: unknown) => string;

/** Route an I18n instance's `_` and `t` through `isolateValues`, once */
export function isolateTranslationValues(instance: I18n) {
  const i18n = instance as unknown as {
    _: Translate;
    t: Translate;
    __isolated?: boolean;
  };
  if (i18n.__isolated) return;
  i18n.__isolated = true;
  const translate = i18n._.bind(instance);
  const wrapped: Translate = (id, values, options) => {
    // the macro passes one descriptor { id, message, values }
    if (id && typeof id === "object" && "values" in id) {
      const descriptor = id as { values?: Record<string, unknown> };
      return translate(
        { ...descriptor, values: isolateValues(descriptor.values) },
        values,
        options,
      );
    }
    return translate(
      id,
      isolateValues(values as Record<string, unknown> | undefined),
      options,
    );
  };
  i18n._ = wrapped;
  i18n.t = wrapped;
}

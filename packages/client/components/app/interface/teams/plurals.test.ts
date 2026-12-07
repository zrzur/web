import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every count in the Teams texts is an ICU plural, and each offered
 * language has the forms its grammar needs (Arabic six: "3 فرق", "11 فريقًا",
 * "100 فريق"; Russian four). The catalogs are read as committed.
 */

const LOCALES = ["en", "ar", "de", "fr", "es", "ru", "zh-Hans"];
const FORMS: Record<string, string[]> = {
  ar: ["zero", "one", "two", "few", "many", "other"],
  ru: ["one", "few", "many", "other"],
  "zh-Hans": ["other"],
};

/** Live entries of a catalog (obsolete ones left out), with their sources */
function catalog(locale: string) {
  const text = readFileSync(
    join(__dirname, "../../../i18n/catalogs", locale, "messages.po"),
    "utf8",
  );
  const entries = new Map<string, { text: string; refs: string[] }>();
  for (const block of text.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/);
    if (lines.some((line) => line.startsWith("#~"))) continue;
    const field = (name: string) => {
      const at = lines.findIndex((line) => line.startsWith(`${name} `));
      if (at < 0) return undefined;
      let value = JSON.parse(lines[at].slice(name.length + 1));
      for (let i = at + 1; i < lines.length && lines[i].startsWith('"'); i++)
        value += JSON.parse(lines[i]);
      return value as string;
    };
    const id = field("msgid");
    if (id === undefined || lines.some((line) => line.startsWith("msgctxt")))
      continue;
    entries.set(id, {
      text: field("msgstr") ?? "",
      refs: lines.filter((line) => line.startsWith("#:")),
    });
  }
  return entries;
}

/** The text inside the braces that open at `from` */
function braced(text: string, from: number) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === "{") depth++;
    if (text[i] === "}" && --depth === 0) return text.slice(from + 1, i);
  }
  throw new Error(`unbalanced: ${text}`);
}

/** The forms of each `{n, plural, …}` in a message */
function pluralForms(text: string) {
  const all: Record<string, string>[] = [];
  for (const match of text.matchAll(/\{(\w+), plural, /g)) {
    const body = braced(text, match.index!).slice(match[0].length - 1);
    const forms: Record<string, string> = {};
    let rest = body;
    for (;;) {
      const key = rest.match(/^\s*(=?\w+)\s*\{/);
      if (!key) break;
      const inner = braced(rest, key[0].length - 1);
      forms[key[1]] = inner;
      rest = rest.slice(key[0].length + inner.length + 1);
    }
    all.push(forms);
  }
  return all;
}

/** A message as ICU MessageFormat writes it (plural and plain arguments) */
function format(text: string, locale: string, values: number[]): string {
  const rules = new Intl.PluralRules(locale);
  let out = "";
  for (let i = 0; i < text.length; ) {
    if (text[i] !== "{") {
      out += text[i++];
      continue;
    }
    const inner = braced(text, i);
    i += inner.length + 2;
    const plural = inner.match(/^(\d+), plural, /);
    const value = values[Number(plural ? plural[1] : inner)];
    if (!plural) {
      out += String(value);
      continue;
    }
    const forms = pluralForms(`{${inner}}`)[0];
    const chosen =
      forms[`=${value}`] ?? forms[rules.select(value)] ?? forms.other;
    out += format(chosen.replaceAll("#", String(value)), locale, values);
  }
  return out;
}

const english = catalog("en");
const teamIds = [...english.entries()]
  .filter(([, entry]) =>
    entry.refs.some((ref) => ref.includes("/interface/teams/")),
  )
  .map(([id]) => id);

describe("Teams counts", () => {
  it("leaves no count without a plural", () => {
    // a number right before a counted word: "{0} teams", "{1} members"
    const bare = teamIds.filter((id) =>
      /\{\d+\} (teams?|members?|games?|questions?|invites?|co-captains?)\b/.test(
        id.replace(/\{\d+, plural,[^]*$/, ""),
      ),
    );
    expect(bare).toEqual([]);
  });

  it("gives every plural the forms of each language", () => {
    const plurals = teamIds.filter((id) => id.includes(", plural, "));
    expect(plurals.length).toBeGreaterThanOrEqual(7);
    for (const locale of LOCALES) {
      const entries = catalog(locale);
      for (const id of plurals) {
        const text = entries.get(id)?.text ?? "";
        expect(text, `${locale}: ${id}`).not.toBe("");
        const needed = FORMS[locale] ?? ["one", "other"];
        for (const forms of pluralForms(text))
          expect(Object.keys(forms), `${locale}: ${id}`).toEqual(
            expect.arrayContaining(needed),
          );
      }
    }
  });

  it("reads right in Arabic", () => {
    const ar = catalog("ar");
    const say = (id: string, ...values: number[]) =>
      format(ar.get(id)!.text, "ar", values);
    const members = "{0} of {1, plural, one {# member} other {# members}}";
    expect(say(members, 1, 50)).toBe("1 من 50 عضوًا");
    expect(say(members, 3, 10)).toBe("3 من 10 أعضاء");
    const invites =
      "{0, plural, one {You have # team invite.} other {You have # team invites.}}";
    expect(say(invites, 2)).toBe("لديك دعوتان إلى فرق.");
    expect(say(invites, 3)).toBe("لديك 3 دعوات إلى فرق.");
    expect(say(invites, 11)).toBe("لديك 11 دعوةً إلى فرق.");
    const teams =
      "{0, plural, one {A person can be in up to # team.} other {A person can be in up to # teams.}}";
    expect(say(teams, 3)).toBe("يمكن للشخص أن يكون في 3 فرق كحد أقصى.");
    const feather =
      "Up to {0, plural, one {# member} other {# members}} and {1, plural, one {# co-captain} other {# co-captains}} with Feather";
    expect(say(feather, 50, 5)).toBe("حتى 50 عضوًا و5 نواب للقائد مع ريشة");
  });

  it("reads right in Russian and English", () => {
    const ru = catalog("ru");
    const games = "{0, plural, one {Up to # game.} other {Up to # games.}}";
    expect(format(ru.get(games)!.text, "ru", [5])).toBe("До 5 игр.");
    expect(format(ru.get(games)!.text, "ru", [1])).toBe("До 1 игры.");
    expect(format(english.get(games)!.text, "en", [1])).toBe("Up to 1 game.");
  });
});

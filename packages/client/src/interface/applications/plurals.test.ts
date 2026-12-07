import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { i18n } from "@lingui/core";
import { describe, expect, it } from "vitest";

/**
 * The counts of the applications screens, as each language writes them:
 * every count is an ICU plural, so Arabic says «7 أيام», not «7 يومًا»,
 * and a new account or member reads "less than a day", not "0 days".
 */
const catalog = (locale: string) => {
  const text = readFileSync(
    resolve(
      import.meta.dirname,
      `../../../components/i18n/catalogs/${locale}/messages.po`,
    ),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const messages: Record<string, string> = {};
  for (const block of text.split("\n\n")) {
    if (block.includes("#~ msgid")) continue;
    const id = block.match(/^msgid (".*")$/m);
    const str = block.match(/^msgstr (".*")$/m);
    if (id && str) messages[JSON.parse(id[1])] = JSON.parse(str[1]);
  }
  return messages;
};

const COOLDOWN =
  "{0, plural, one {After a refusal, you can apply again after # day.} other {After a refusal, you can apply again after # days.}}";
const ACCOUNT =
  "{days, plural, =0 {Account: less than a day old} one {Account: # day old} other {Account: # days old}}";
const MEMBER =
  "{days, plural, =0 {Member for less than a day} one {Member for # day} other {Member for # days}}";
const MIN_ACCOUNT =
  "{min_account_age_days, plural, one {Your account is at least # day old.} other {Your account is at least # days old.}}";
const MIN_MEMBER =
  "{min_member_days, plural, one {You have been a member for at least # day.} other {You have been a member for at least # days.}}";
const VOTE_YES = "{voter}: yes";
const BY = "By {who} · {at}";

const LOCALES = ["en", "ar", "de", "fr", "es", "ru", "zh-Hans"];

function say(locale: string, id: string, values: Record<string, unknown>) {
  i18n.load(locale, catalog(locale));
  i18n.activate(locale);
  return i18n._(id, values);
}

describe("counts in the applications screens", () => {
  it("are translated in every language", () => {
    for (const locale of LOCALES) {
      const messages = catalog(locale);
      for (const id of [COOLDOWN, ACCOUNT, MEMBER, MIN_ACCOUNT, MIN_MEMBER])
        expect(messages[id], `${locale}: ${id}`).toMatch(/plural/);
      for (const id of [VOTE_YES, BY])
        expect(messages[id], `${locale}: ${id}`).toBeTruthy();
    }
  });

  it("take the Arabic plural forms", () => {
    expect(say("ar", COOLDOWN, { 0: 7 })).toBe(
      "بعد الرفض، يمكنك التقديم مجددًا بعد 7 أيام.",
    );
    expect(say("ar", COOLDOWN, { 0: 2 })).toBe(
      "بعد الرفض، يمكنك التقديم مجددًا بعد يومين.",
    );
    expect(say("ar", COOLDOWN, { 0: 14 })).toBe(
      "بعد الرفض، يمكنك التقديم مجددًا بعد 14 يومًا.",
    );
    expect(say("ar", ACCOUNT, { days: 0 })).toBe("الحساب: عمره أقل من يوم");
    expect(say("ar", MEMBER, { days: 0 })).toBe("عضو منذ أقل من يوم");
    expect(say("ar", MEMBER, { days: 1 })).toBe("عضو منذ يوم واحد");
    expect(say("ar", MIN_ACCOUNT, { min_account_age_days: 100 })).toBe(
      "عمر حسابك 100 يوم على الأقل.",
    );
  });

  it("say less than a day, not zero days, in every language", () => {
    for (const locale of LOCALES) {
      expect(say(locale, ACCOUNT, { days: 0 })).not.toMatch(/0/);
      expect(say(locale, MEMBER, { days: 0 })).not.toMatch(/0/);
    }
  });

  it("take the Russian and German forms", () => {
    expect(say("ru", MEMBER, { days: 5 })).toBe("В сервере 5 дней");
    expect(say("ru", MEMBER, { days: 22 })).toBe("В сервере 22 дня");
    expect(say("de", COOLDOWN, { 0: 1 })).toBe(
      "Nach einer Ablehnung kannst du dich nach 1 Tag erneut bewerben.",
    );
  });

  it("keep the names in their place", () => {
    expect(say("ar", VOTE_YES, { voter: "maher" })).toBe("maher: نعم");
    expect(say("ar", BY, { who: "maher", at: "2026/12/07" })).toBe(
      "بواسطة maher · 2026/12/07",
    );
  });
});

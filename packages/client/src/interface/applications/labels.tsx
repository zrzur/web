import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";

import { useTime } from "@revolt/i18n";

import type { ApplicationForm, ApplicationStatus } from "./applicationApi";
import type { FormProblem } from "./rules";

/**
 * A name, a title or a date inside a sentence, kept whole: its own
 * direction does not mix with the sentence's (first strong isolate … pop)
 */
export const isolate = (text: string) => `\u2068${text}\u2069`;

/** The words of the feature that more than one screen uses */
export function useApplicationLabels() {
  const { t, i18n } = useLingui();
  const dayjs = useTime();

  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

  /** A day (and time), as the app writes dates (Settings → Language) */
  const date = (ms: number, withTime = false) =>
    Number.isNaN(ms) ? "" : dayjs(ms).format(withTime ? "L LT" : "L");

  /** How old an account is, in whole days (less than one: "less than a day") */
  const accountAge = (days: number) =>
    t`${plural(days, {
      0: "Account: less than a day old",
      one: "Account: # day old",
      other: "Account: # days old",
    })}`;

  /** How long someone has been a member, in whole days */
  const memberFor = (days: number) =>
    t`${plural(days, {
      0: "Member for less than a day",
      one: "Member for # day",
      other: "Member for # days",
    })}`;

  /** A span of whole days on its own, for a fact under its label */
  const days = (value: number) =>
    t`${plural(value, {
      0: "Less than a day",
      one: "# day",
      other: "# days",
    })}`;

  const status = (value: ApplicationStatus) => {
    switch (value) {
      case "Pending":
        return t({ message: "Waiting", context: "application status" });
      case "Accepted":
        return t({ message: "Accepted", context: "application status" });
      case "Refused":
        return t({ message: "Refused", context: "application status" });
      case "Withdrawn":
        return t({ message: "Withdrawn", context: "application status" });
    }
  };

  const formProblem = (problem: FormProblem) => {
    switch (problem) {
      case "title":
        return t`The form needs a title.`;
      case "title_long":
        return t`The title is at most 64 characters.`;
      case "description_long":
        return t`The description is at most 1000 characters.`;
      case "no_questions":
        return t`Add at least one question.`;
      case "too_many_questions":
        return t`This form has more questions than the server's level allows.`;
      case "too_many_roles":
        return t`More roles are given than the server's level allows.`;
      case "file_upload":
        return t`An application form can't ask for files.`;
    }
  };

  /** What a form asks of the person applying, one line each */
  const rules = (
    form: ApplicationForm,
    roleName: (id: string) => string | undefined,
  ) => {
    const out: string[] = [];
    const { min_account_age_days, min_member_days, roles_any } =
      form.requirements;
    if (min_account_age_days)
      out.push(
        t`${plural(min_account_age_days, {
          one: "Your account is at least # day old.",
          other: "Your account is at least # days old.",
        })}`,
      );
    if (min_member_days)
      out.push(
        t`${plural(min_member_days, {
          one: "You have been a member for at least # day.",
          other: "You have been a member for at least # days.",
        })}`,
      );
    const roles = roles_any.map(roleName).filter(Boolean).join(", ");
    if (roles) out.push(t`You have one of these roles: ${roles}`);
    if (form.cooldown_days)
      out.push(
        t`${plural(form.cooldown_days, {
          one: "After a refusal, you can apply again after # day.",
          other: "After a refusal, you can apply again after # days.",
        })}`,
      );
    return out;
  };

  return {
    number,
    date,
    accountAge,
    memberFor,
    days,
    status,
    formProblem,
    rules,
  };
}

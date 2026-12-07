import { useLingui } from "@lingui/solid/macro";

import type { ApplicationForm, ApplicationStatus } from "./applicationApi";
import type { FormProblem } from "./rules";

/** The words of the feature that more than one screen uses */
export function useApplicationLabels() {
  const { t, i18n } = useLingui();

  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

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
        t`Your account is at least ${number(min_account_age_days)} days old.`,
      );
    if (min_member_days)
      out.push(
        t`You have been a member for at least ${number(min_member_days)} days.`,
      );
    const roles = roles_any.map(roleName).filter(Boolean).join(", ");
    if (roles) out.push(t`You have one of these roles: ${roles}`);
    if (form.cooldown_days)
      out.push(
        t`After a refusal, you can apply again after ${number(form.cooldown_days)} days.`,
      );
    return out;
  };

  return { number, status, formProblem, rules };
}

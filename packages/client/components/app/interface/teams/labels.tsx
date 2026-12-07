import { useLingui } from "@lingui/solid/macro";

import type {
  TeamBadgeName,
  TeamDraftProblem,
  TeamRegion,
  TeamRequestStatus,
  TeamRole,
} from "@revolt/client/teams";

/**
 * Every word of the feature that names a value of the API, in the reader's
 * language; one place, so a role reads the same on every page.
 */
export function useTeamLabels() {
  const { t, i18n } = useLingui();

  const role = (value: TeamRole | string) =>
    ({
      Captain: t({ message: "Captain", context: "team role" }),
      CoCaptain: t({ message: "Co-captain", context: "team role" }),
      Member: t({ message: "Member", context: "team role" }),
    })[value as TeamRole] ?? value;

  const region = (value?: TeamRegion | string) =>
    value
      ? ({
          All: t({ message: "All regions", context: "team region" }),
          Gulf: t({ message: "Gulf", context: "team region" }),
          Levant: t({ message: "Levant", context: "team region" }),
          Egypt: t({ message: "Egypt", context: "team region" }),
          Maghreb: t({ message: "Maghreb", context: "team region" }),
        }[value as TeamRegion] ?? value)
      : "";

  const requestStatus = (value: TeamRequestStatus) =>
    ({
      Pending: t({ message: "Waiting", context: "team request" }),
      Accepted: t({ message: "Accepted", context: "team request" }),
      Refused: t({ message: "Refused", context: "team request" }),
      Withdrawn: t({ message: "Withdrawn", context: "team request" }),
    })[value] ?? value;

  /** A language code in the reader's language ("ar" → "Arabic") */
  const language = (code: string) => {
    try {
      return (
        new Intl.DisplayNames([i18n().locale], { type: "language" }).of(code) ??
        code
      );
    } catch {
      return code;
    }
  };

  const problem = (value: TeamDraftProblem) =>
    ({
      name_length: t`A team name has 2 to 32 characters.`,
      tag_format: t`A tag has 2 to 4 letters (A–Z or Arabic) or digits.`,
      description_length: t`The description is too long.`,
      games_count: t`A team lists at most 5 games.`,
      question_length: t`A question has at most 100 characters.`,
    })[value];

  /** "1st", "2nd"… for a trophy */
  const placed = (value: number) =>
    value === 1 ? t`Champion` : value === 2 ? t`Runner-up` : t`Place ${value}`;

  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

  const date = (value?: string | number) => {
    if (value === undefined || value === null || value === "") return "";
    const when = new Date(value);
    if (Number.isNaN(when.getTime())) return "";
    try {
      // one date format for teams and tournaments: «7 ديسمبر 2026»
      return new Intl.DateTimeFormat(i18n().locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(when);
    } catch {
      return when.toDateString();
    }
  };
  const badge = (value: TeamBadgeName | string) =>
    ({
      sword: t({ message: "Sword", context: "team badge" }),
      shield: t({ message: "Shield", context: "team badge" }),
      crown: t({ message: "Crown", context: "team badge" }),
      flame: t({ message: "Flame", context: "team badge" }),
      star: t({ message: "Star", context: "team badge" }),
      bolt: t({ message: "Lightning", context: "team badge" }),
      skull: t({ message: "Skull", context: "team badge" }),
      dragon: t({ message: "Dragon", context: "team badge" }),
      wolf: t({ message: "Wolf", context: "team badge" }),
      falcon: t({ message: "Falcon", context: "team badge" }),
      lion: t({ message: "Lion", context: "team badge" }),
      bird: t({ message: "Bird", context: "team badge" }),
      trophy: t({ message: "Trophy", context: "team badge" }),
      target: t({ message: "Target", context: "team badge" }),
      rocket: t({ message: "Rocket", context: "team badge" }),
      gem: t({ message: "Gem", context: "team badge" }),
      heart: t({ message: "Heart", context: "team badge" }),
      moon: t({ message: "Moon", context: "team badge" }),
      sun: t({ message: "Sun", context: "team badge" }),
      leaf: t({ message: "Leaf", context: "team badge" }),
      wave: t({ message: "Wave", context: "team badge" }),
      mountain: t({ message: "Mountain", context: "team badge" }),
      ghost: t({ message: "Ghost", context: "team badge" }),
      controller: t({ message: "Controller", context: "team badge" }),
    })[value as TeamBadgeName] ?? value;
  return {
    role,
    region,
    badge,
    requestStatus,
    language,
    problem,
    placed,
    number,
    date,
  };
}

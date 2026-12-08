import { useLingui } from "@lingui/solid/macro";

import { useRegionName } from "@revolt/app/interface/regionNames";

import type {
  TeamBadgeName,
  TeamDraftProblem,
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

  const region = useRegionName();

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
  const crestShape = (value: string) =>
    (
      ({
        shield: t({ message: "Shield", context: "crest shape" }),
        round: t({ message: "Round", context: "crest shape" }),
        hexagon: t({ message: "Hexagon", context: "crest shape" }),
        diamond: t({ message: "Diamond", context: "crest shape" }),
        badge: t({ message: "Badge", context: "crest shape" }),
        pennant: t({ message: "Pennant", context: "crest shape" }),
        blade: t({ message: "Blade", context: "crest shape" }),
        royal: t({ message: "Royal", context: "crest shape" }),
        winged: t({ message: "Winged", context: "crest shape" }),
        roundel: t({ message: "Roundel", context: "crest shape" }),
        star: t({ message: "Star", context: "crest shape" }),
        chevron: t({ message: "Chevron", context: "crest shape" }),
      }) as Record<string, string>
    )[value] ?? value;
  const crestColour = (value: string) =>
    (
      ({
        raspberry: t({ message: "Raspberry", context: "crest colour" }),
        ember: t({ message: "Ember", context: "crest colour" }),
        gold: t({ message: "Gold", context: "crest colour" }),
        lime: t({ message: "Lime", context: "crest colour" }),
        emerald: t({ message: "Emerald", context: "crest colour" }),
        teal: t({ message: "Teal", context: "crest colour" }),
        sky: t({ message: "Sky", context: "crest colour" }),
        cobalt: t({ message: "Cobalt", context: "crest colour" }),
        violet: t({ message: "Violet", context: "crest colour" }),
        rose: t({ message: "Rose", context: "crest colour" }),
        slate: t({ message: "Slate", context: "crest colour" }),
        night: t({ message: "Night", context: "crest colour" }),
        crimson: t({ message: "Crimson", context: "crest colour" }),
        aurum: t({ message: "Gold metal", context: "crest colour" }),
        silver: t({ message: "Silver", context: "crest colour" }),
        bronze: t({ message: "Bronze", context: "crest colour" }),
        obsidian: t({ message: "Obsidian", context: "crest colour" }),
      }) as Record<string, string>
    )[value] ?? value;
  const crestFigure = (value: string) =>
    (
      ({
        wolf: t({ message: "Wolf", context: "crest figure" }),
        eagle: t({ message: "Eagle", context: "crest figure" }),
        lion: t({ message: "Lion", context: "crest figure" }),
        dragon: t({ message: "Dragon", context: "crest figure" }),
        tiger: t({ message: "Tiger", context: "crest figure" }),
        shark: t({ message: "Shark", context: "crest figure" }),
        bull: t({ message: "Bull", context: "crest figure" }),
        panther: t({ message: "Panther", context: "crest figure" }),
        fox: t({ message: "Fox", context: "crest figure" }),
        bear: t({ message: "Bear", context: "crest figure" }),
        viper: t({ message: "Viper", context: "crest figure" }),
        raven: t({ message: "Raven", context: "crest figure" }),
        phoenix: t({ message: "Phoenix", context: "crest figure" }),
        spartan: t({ message: "Spartan", context: "crest figure" }),
        knight: t({ message: "Knight", context: "crest figure" }),
        viking: t({ message: "Viking", context: "crest figure" }),
        samurai: t({ message: "Samurai", context: "crest figure" }),
        ninja: t({ message: "Ninja", context: "crest figure" }),
        reaper: t({ message: "Reaper", context: "crest figure" }),
        cyborg: t({ message: "Cyborg", context: "crest figure" }),
        astronaut: t({ message: "Astronaut", context: "crest figure" }),
        oni: t({ message: "Oni", context: "crest figure" }),
        demon: t({ message: "Demon", context: "crest figure" }),
        golem: t({ message: "Golem", context: "crest figure" }),
        cyclops: t({ message: "Cyclops", context: "crest figure" }),
      }) as Record<string, string>
    )[value] ?? badge(value);
  return {
    role,
    crestShape,
    crestFigure,
    crestColour,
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

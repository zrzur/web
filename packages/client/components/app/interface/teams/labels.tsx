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
      tag_format: t`A short name has 2 to 4 letters (A–Z or Arabic) or digits.`,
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
        gamepad: t({ message: "Controller", context: "crest figure" }),
        headset: t({ message: "Headset", context: "crest figure" }),
        "crossed-swords": t({
          message: "Crossed swords",
          context: "crest figure",
        }),
        bow: t({ message: "Bow and arrow", context: "crest figure" }),
        "royal-crown": t({ message: "Crown", context: "crest figure" }),
        cup: t({ message: "Trophy", context: "crest figure" }),
        lightning: t({ message: "Lightning bolt", context: "crest figure" }),
        fire: t({ message: "Flame", context: "crest figure" }),
        bullseye: t({ message: "Target", context: "crest figure" }),
        "sword-shield": t({
          message: "Sword and shield",
          context: "crest figure",
        }),
        "rocket-ship": t({ message: "Rocket", context: "crest figure" }),
        dice: t({ message: "Dice", context: "crest figure" }),
        starling: t({ message: "Starling", context: "crest figure" }),
        feather: t({ message: "Feather", context: "crest figure" }),
        wings: t({ message: "Wings", context: "crest figure" }),
        crescent: t({ message: "Crescent moon", context: "crest figure" }),
        comet: t({ message: "Comet", context: "crest figure" }),
        "north-star": t({ message: "North star", context: "crest figure" }),
        storm: t({ message: "Storm", context: "crest figure" }),
        jasmine: t({ message: "Damascene jasmine", context: "crest figure" }),
        khatam: t({ message: "Eight-pointed star", context: "crest figure" }),
        lantern: t({ message: "Lantern", context: "crest figure" }),
        khanjar: t({ message: "Khanjar", context: "crest figure" }),
        saker: t({ message: "Hooded falcon", context: "crest figure" }),
        horse: t({ message: "Arabian horse", context: "crest figure" }),
        olive: t({ message: "Olive branch", context: "crest figure" }),
        palm: t({ message: "Date palm", context: "crest figure" }),
        "wolf-head": t({ message: "Wolf", context: "crest figure" }),
        "lion-head": t({ message: "Lion", context: "crest figure" }),
        "eagle-head": t({ message: "Eagle", context: "crest figure" }),
        "dragon-head": t({ message: "Dragon", context: "crest figure" }),
        "viper-head": t({ message: "Viper", context: "crest figure" }),
        "bear-head": t({ message: "Bear", context: "crest figure" }),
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

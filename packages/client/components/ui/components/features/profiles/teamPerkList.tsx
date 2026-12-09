import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";

import type { TeamLimits } from "@revolt/client/teams";
import type { IconName } from "@revolt/ui/icons/registry";

/** One line of what a team level gives */
export type TeamPerkLine = {
  icon: IconName;
  value: string;
  label: string;
  /** The line on its own, labelled, for compact lists ("10 members") */
  short: string;
  /** Not at this level */
  off?: boolean;
};

/**
 * What a team level unlocks, line by line, in the same shape as a server
 * level's perks (the Wings window and the team's Wings page)
 */
export function useTeamPerkLines() {
  const { t, i18n } = useLingui();
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale, { numberingSystem: "latn" }).format(
      value,
    );
  return (limits: Partial<TeamLimits>): TeamPerkLine[] => {
    const members = limits.members ?? 10;
    const cocaptains = limits.cocaptains ?? 1;
    return [
      {
        icon: "seal-check",
        value: t`Team tag`,
        short: t`Team tag`,
        label: t`With a badge, after members' names`,
        off: !limits.tag,
      },
      {
        icon: "image",
        value: t`Banner`,
        short: t`Banner`,
        label: t`On the team page and Discover`,
        off: !limits.banner,
      },
      {
        icon: "palette",
        value: t`Tag colour`,
        short: t`Tag colour`,
        label: t`The team colour on the tag`,
        off: !limits.tag_colour,
      },
      {
        icon: "gif",
        value: t`Animated logo`,
        short: t`Animated logo`,
        label: t`A moving team logo`,
        off: !limits.animated_logo,
      },
      {
        icon: "users",
        value: number(members),
        label: t`Members`,
        short: t`${plural(members, { one: "# member", other: "# members" })}`,
      },
      {
        icon: "crown",
        value: number(cocaptains),
        label: t`Co-captains`,
        short: t`${plural(cocaptains, {
          one: "# co-captain",
          other: "# co-captains",
        })}`,
      },
      {
        icon: "megaphone",
        value: t`Featured on Discover`,
        short: t`Featured on Discover`,
        label: t`Highlighted in Recruiting now`,
        off: !limits.featured,
      },
    ];
  };
}

import { useLingui } from "@lingui/solid/macro";

import type { TeamLimits } from "@revolt/client/teams";
import type { IconName } from "@revolt/ui/icons/registry";

/** One line of what a team level gives */
export type TeamPerkLine = {
  icon: IconName;
  value: string;
  label: string;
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
  return (limits: Partial<TeamLimits>): TeamPerkLine[] => [
    {
      icon: "seal-check",
      value: t`Team tag`,
      label: t`With a badge, after members' names`,
      off: !limits.tag,
    },
    {
      icon: "image",
      value: t`Banner`,
      label: t`On the team page and Discover`,
      off: !limits.banner,
    },
    {
      icon: "palette",
      value: t`Tag colour`,
      label: t`The team colour on the tag`,
      off: !limits.tag_colour,
    },
    {
      icon: "gif",
      value: t`Animated logo`,
      label: t`A moving team logo`,
      off: !limits.animated_logo,
    },
    {
      icon: "users",
      value: number(limits.members ?? 10),
      label: t`Members`,
    },
    {
      icon: "crown",
      value: number(limits.cocaptains ?? 1),
      label: t`Co-captains`,
    },
    {
      icon: "megaphone",
      value: t`Featured`,
      label: t`Highlighted in Recruiting now`,
      off: !limits.featured,
    },
  ];
}

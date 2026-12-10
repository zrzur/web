import { useLingui } from "@lingui/solid/macro";

import { useTeamLabels } from "@revolt/app/interface/teams/labels";

/**
 * The words of server tags and perks (proposal 0025): perk names and the
 * names of the badges, read out by screen readers and shown on hover. The
 * base badges keep the names they had as team badges.
 */
export function useServerTagLabels() {
  const { t } = useLingui();
  const team = useTeamLabels();

  const perk = (id: string) =>
    (
      ({
        server_tag: t`Server tag`,
        badges_critters: t({ message: "Critters", context: "badge pack" }),
        badges_pets: t({ message: "Pets", context: "badge pack" }),
        badges_plants: t({ message: "Plants", context: "badge pack" }),
        badges_flex: t({ message: "Flex", context: "badge pack" }),
      }) as Record<string, string>
    )[id] ?? id;

  const badge = (value: string) =>
    (
      ({
        beetle: t({ message: "Beetle", context: "server tag badge" }),
        spider: t({ message: "Spider", context: "server tag badge" }),
        butterfly: t({ message: "Butterfly", context: "server tag badge" }),
        snail: t({ message: "Snail", context: "server tag badge" }),
        bee: t({ message: "Bee", context: "server tag badge" }),
        ant: t({ message: "Ant", context: "server tag badge" }),
        cat: t({ message: "Cat", context: "server tag badge" }),
        dog: t({ message: "Dog", context: "server tag badge" }),
        rabbit: t({ message: "Rabbit", context: "server tag badge" }),
        fish: t({ message: "Fish", context: "server tag badge" }),
        hamster: t({ message: "Hamster", context: "server tag badge" }),
        parrot: t({ message: "Parrot", context: "server tag badge" }),
        rose: t({ message: "Rose", context: "server tag badge" }),
        cactus: t({ message: "Cactus", context: "server tag badge" }),
        mushroom: t({ message: "Mushroom", context: "server tag badge" }),
        clover: t({ message: "Clover", context: "server tag badge" }),
        tulip: t({ message: "Tulip", context: "server tag badge" }),
        tree: t({ message: "Tree", context: "server tag badge" }),
        medal: t({ message: "Medal", context: "server tag badge" }),
        ring: t({ message: "Ring", context: "server tag badge" }),
        sparkles: t({ message: "Sparkles", context: "server tag badge" }),
        key: t({ message: "Key", context: "server tag badge" }),
        coin: t({ message: "Coin", context: "server tag badge" }),
        laurel: t({ message: "Laurel", context: "server tag badge" }),
      }) as Record<string, string>
    )[value] ?? team.badge(value);

  return { perk, badge };
}

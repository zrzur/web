import { useLingui } from "@lingui/solid/macro";

import { useTeamLabels } from "@revolt/app/interface/teams/labels";

/**
 * The words of server tags and perks (proposal 0025): perk names, badge
 * group names and the names of the badges, read out by screen readers and
 * shown on hover. The base badges keep the names they had as team badges.
 */
export function useServerTagLabels() {
  const { t } = useLingui();
  const team = useTeamLabels();

  const perk = (id: string) =>
    (
      ({
        server_tag: t`Server tag`,
      }) as Record<string, string>
    )[id] ?? id;

  const group = (id: string) =>
    (
      ({
        animals: t({ message: "Animals", context: "badge group" }),
        food: t({ message: "Plants and food", context: "badge group" }),
        things: t({ message: "Things", context: "badge group" }),
        sky: t({ message: "Sky and weather", context: "badge group" }),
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
        fox: t({ message: "Fox", context: "server tag badge" }),
        owl: t({ message: "Owl", context: "server tag badge" }),
        panda: t({ message: "Panda", context: "server tag badge" }),
        penguin: t({ message: "Penguin", context: "server tag badge" }),
        turtle: t({ message: "Turtle", context: "server tag badge" }),
        frog: t({ message: "Frog", context: "server tag badge" }),
        whale: t({ message: "Whale", context: "server tag badge" }),
        octopus: t({ message: "Octopus", context: "server tag badge" }),
        duck: t({ message: "Duck", context: "server tag badge" }),
        shark: t({ message: "Shark", context: "server tag badge" }),
        apple: t({ message: "Apple", context: "server tag badge" }),
        cherry: t({ message: "Cherry", context: "server tag badge" }),
        pizza: t({ message: "Pizza", context: "server tag badge" }),
        donut: t({ message: "Donut", context: "server tag badge" }),
        coffee: t({ message: "Coffee", context: "server tag badge" }),
        icecream: t({ message: "Ice cream", context: "server tag badge" }),
        watermelon: t({ message: "Watermelon", context: "server tag badge" }),
        burger: t({ message: "Burger", context: "server tag badge" }),
        cake: t({ message: "Cake", context: "server tag badge" }),
        dice: t({ message: "Dice", context: "server tag badge" }),
        note: t({ message: "Music note", context: "server tag badge" }),
        headphones: t({ message: "Headphones", context: "server tag badge" }),
        guitar: t({ message: "Guitar", context: "server tag badge" }),
        book: t({ message: "Book", context: "server tag badge" }),
        camera: t({ message: "Camera", context: "server tag badge" }),
        palette: t({ message: "Palette", context: "server tag badge" }),
        balloon: t({ message: "Balloon", context: "server tag badge" }),
        planet: t({ message: "Planet", context: "server tag badge" }),
        comet: t({ message: "Comet", context: "server tag badge" }),
        rainbow: t({ message: "Rainbow", context: "server tag badge" }),
        cloud: t({ message: "Cloud", context: "server tag badge" }),
        umbrella: t({ message: "Umbrella", context: "server tag badge" }),
        bulb: t({ message: "Light bulb", context: "server tag badge" }),
        hourglass: t({ message: "Hourglass", context: "server tag badge" }),
        bell: t({ message: "Bell", context: "server tag badge" }),
        feather: t({ message: "Feather", context: "server tag badge" }),
      }) as Record<string, string>
    )[value] ?? team.badge(value);

  return { perk, group, badge };
}

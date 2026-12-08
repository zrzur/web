/**
 * Regions for teams and tournaments, the same list for both (the server's
 * `TournamentRegion`). Zrzur is used all over the world: world regions,
 * with the Middle East and North Africa as one of them. The four finer
 * Arab regions came first: what was saved with them still reads and shows,
 * and the server counts them inside `Mena` when filtering.
 */
export type WorldRegion =
  | "All"
  | "Europe"
  | "NorthAmerica"
  | "SouthAmerica"
  | "Mena"
  | "Africa"
  | "Asia"
  | "Oceania";

/** Saved before the world regions; shown, no longer offered */
export type OlderRegion = "Gulf" | "Levant" | "Egypt" | "Maghreb";

export type Region = WorldRegion | OlderRegion;

/** What can be chosen, "All" first */
export const REGION_CHOICES: WorldRegion[] = [
  "All",
  "Europe",
  "NorthAmerica",
  "SouthAmerica",
  "Mena",
  "Africa",
  "Asia",
  "Oceania",
];

/**
 * The choices for a form: the world regions, and the one already saved if
 * it is an older one (so the field still shows it)
 */
export function regionChoices(current?: string): string[] {
  return current && !REGION_CHOICES.includes(current as WorldRegion)
    ? [...REGION_CHOICES, current]
    : REGION_CHOICES;
}

/**
 * Languages people can say they play in (codes; names come from Intl): the
 * most spoken languages of players around the world
 */
export const PLAY_LANGUAGES = [
  "ar",
  "en",
  "es",
  "pt",
  "fr",
  "de",
  "it",
  "nl",
  "pl",
  "ru",
  "uk",
  "tr",
  "fa",
  "ur",
  "hi",
  "id",
  "vi",
  "th",
  "zh",
  "ja",
  "ko",
];

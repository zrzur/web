import { useLingui } from "@lingui/solid/macro";

import type { Region } from "@revolt/client/regions";

/** A region's name in the reader's language (teams and tournaments) */
export function useRegionName() {
  const { t } = useLingui();
  return (value?: Region | string) => {
    if (!value) return "";
    const names: Record<Region, () => string> = {
      All: () => t({ message: "All regions", context: "world region" }),
      Europe: () => t({ message: "Europe", context: "world region" }),
      NorthAmerica: () =>
        t({ message: "North America", context: "world region" }),
      SouthAmerica: () =>
        t({ message: "South America", context: "world region" }),
      Mena: () =>
        t({ message: "Middle East & North Africa", context: "world region" }),
      Africa: () => t({ message: "Africa", context: "world region" }),
      Asia: () => t({ message: "Asia", context: "world region" }),
      Oceania: () => t({ message: "Oceania", context: "world region" }),
      Gulf: () => t({ message: "Gulf", context: "world region" }),
      Levant: () => t({ message: "Levant", context: "world region" }),
      Egypt: () => t({ message: "Egypt", context: "world region" }),
      Maghreb: () => t({ message: "Maghreb", context: "world region" }),
    };
    return names[value as Region]?.() ?? value;
  };
}

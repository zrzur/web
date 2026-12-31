const UNITS: Record<string, Record<Unit, string>> = {
  ar: { B: "بايت", KB: "ك.ب", MB: "م.ب", GB: "ج.ب" },
  fr: { B: "o", KB: "Ko", MB: "Mo", GB: "Go" },
  ru: { B: "Б", KB: "КБ", MB: "МБ", GB: "ГБ" },
};

export type Unit = "B" | "KB" | "MB" | "GB";

/**
 * The unit of a size as the reader's language writes it, the same as in the
 * catalogs ("{0} Mo", "{0} МБ"). Without a language: the page's own.
 */
export function sizeUnit(unit: Unit, locale?: string) {
  const lang =
    locale ??
    (typeof document === "undefined" ? "" : document.documentElement.lang);
  return UNITS[lang.split(/[-_]/)[0]]?.[unit] ?? unit;
}

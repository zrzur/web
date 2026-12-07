/**
 * Ids the app handles itself on a server's application panel (proposal
 * 0011): `za:apply:<form>` opens that form, `za:apply` (a menu, the value
 * is the form) the chosen one. No bot is asked; the server checks who may
 * apply.
 */
export const isApplicationAction = (customId: string) =>
  customId === "za:apply" || customId.startsWith("za:apply:");

/** The form a panel's button or menu names, if any */
export function applicationFormOf(customId: string, values?: string[]) {
  return customId === "za:apply"
    ? values?.[0]
    : customId.slice("za:apply:".length) || undefined;
}

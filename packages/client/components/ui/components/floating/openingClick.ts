/**
 * Is this click the end of the press that just opened a context menu on
 * `element` (the same element, within half a second)?
 */
export function isOpeningClick(
  sinceOpened: number,
  element: Element | undefined,
  target: Node | null,
) {
  return sinceOpened < 500 && !!element && !!target && element.contains(target);
}

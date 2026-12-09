/**
 * Whether the Wings window's give button is off. A Wing of your own (free
 * from Feather, or bought and taken off another server) is placed without
 * paying; buying one needs the store open, the price known and the
 * start-now box ticked, as in the Feather checkout.
 */
export function giveBlocked(state: {
  pending: boolean;
  /** Wings of yours not on any server */
  unplaced: number;
  checkoutOpen: boolean;
  consent: boolean;
  plansLoaded: boolean;
}) {
  if (state.pending) return true;
  if (state.unplaced > 0) return false;
  return !state.checkoutOpen || !state.plansLoaded || !state.consent;
}

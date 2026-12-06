// =====================================================================
// TRADERMATH, FROM BRAINTEASERS (Step 120).
// ---------------------------------------------------------------------
// Career > Brainteasers lets members train for free; Tradermath, a partner
// company, has the full bank, and members have a discount code for it in
// My Profile > Membership. A round button with Tradermath's mark sits on
// Brainteasers alone, above the help button, opening into a line once each
// time Brainteasers is opened (Step 121; then only when pointed at), and
// leads to that code. It is shown only to someone who has the
// code (member_benefits() gives codes to members alone), so an applicant,
// an alumnus or a visitor never sees it. The shadow is in Tradermath's own
// colour, as the President asked, to say that it is a partner's and not
// part of the workspace. No network and no browser access here, so the
// tests run it as it is.
// =====================================================================

/** The partner, as Website > Partnerships names it. */
export function isTradermath(b: { name?: string | null; url?: string | null }): boolean {
  return /trader\s*math/i.test(b?.name ?? '') || /tradermath\./i.test(b?.url ?? '');
}

/** What the button says when it opens, in turn. */
export const TRADERMATH_LINES = [
  'Need more training? Discounted Tradermath is here.',
  'Want to level up? Try the full Tradermath.',
];

/** Its accessible name, the same whatever it says. */
export const TRADERMATH_NAME = 'Your Tradermath member discount: open your code';

/** Less often than the lion: the page is for practising. */
export const TRADERMATH_TIMING = {
  /** After the page opens, before it first opens (at the reader's next pause). */
  firstOpenMs: 7000,
  /** How long it stays open. */
  openForMs: 5200,
  /** Between one opening and the next. */
  everyMs: 90000,
  /** Step 121: once each time Brainteasers is opened; then only when pointed at. */
  perPage: 1,
} as const;

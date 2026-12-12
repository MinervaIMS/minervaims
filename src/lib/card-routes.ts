// =====================================================================
// THE CARD PAGES (Step 129): one list, read by everything that paints
// them.
// ---------------------------------------------------------------------
// A card page is one white card on the dark wallpaper: signing in, the
// password pages, applying, an event's registration, a form, the Division
// Fit test. Four things have to agree about which pages those are, from
// the very first frame to the last:
//
//   - the head script of index.html, which marks <html> before anything
//     is drawn, so the first ground the browser paints is already the
//     wallpaper's (it keeps its own copy of the two lists below, held
//     equal to them by scripts/step129.test.mjs);
//   - the page loader, which waits on the dark ground instead of a white
//     one while a card page's code arrives;
//   - RouteChrome, which colours the browser's bars and the overscroll;
//   - the Header, which floats clear over the card.
//
// They used to keep three lists of their own that had drifted apart, so
// a page could start purple, flash white, and only then turn dark, and
// two card pages (a certificate check and an event's cancellation) kept a
// white overscroll under a dark page.
// =====================================================================

/** The wallpaper's own colour, under every card page. */
export const CARD_GROUND = '#05030F';

export const CARD_ROUTES_EXACT: readonly string[] = [
  '/auth',
  '/check-email',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/password-reset-success',
  '/pending-approval',
  '/session-expired',
  '/unsubscribe',
  '/access-denied',
  '/apply',
  '/application-check-email',
  '/verify',
  // The Division Fit test (Step 118): one white card on the forms' stage.
  '/join/division-fit',
];

/** Card layouts on dynamic paths: an event's registration and
 *  cancellation, a certificate check, a form, and the short links that
 *  open an event or a form (they wait on the same card). */
export const CARD_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/events\/[^/]+\/register$/,
  /^\/events\/[^/]+\/cancel$/,
  /^\/verify\/[^/]+$/,
  /^\/forms\/[^/]+$/,
  /^\/e\/[^/]+$/,
  /^\/f\/[^/]+$/,
];

const EXACT = new Set(CARD_ROUTES_EXACT);

/** A trailing slash is the same page. */
function normalise(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function isCardRoute(pathname: string): boolean {
  const path = normalise(pathname || '/');
  return EXACT.has(path) || CARD_ROUTE_PATTERNS.some((re) => re.test(path));
}

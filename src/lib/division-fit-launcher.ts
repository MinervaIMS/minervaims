// =====================================================================
// division-fit-launcher: the lion that invites to the Division Fit test
// from every page of the public website (Step 118).
// ---------------------------------------------------------------------
// A round button in the bottom right corner that opens the test. Now and
// then it opens into a short line of invitation and closes again: a few
// seconds after a page opens, then once more a while later, at most twice
// a page and six times a visit, never while the reader scrolls, never
// once they have opened the test in this visit, and never under reduced
// motion. It is not shown where it would get in the way of the one thing
// a page is for: the test itself, the workspace and the Payoff Lab,
// signing in, applying, a form, an event registration and the other
// single-card pages. No network and no browser access here, so the tests
// run it as it is.
// =====================================================================

/** Where the lion stays out of the way. */
const NO_LAUNCHER_EXACT = new Set([
  '/join/division-fit', '/lab', '/apply', '/auth', '/forgot-password', '/reset-password', '/password-reset-success',
  '/check-email', '/application-check-email', '/verify-email', '/session-expired', '/access-denied', '/pending-approval',
  '/unsubscribe', '/verify',
]);
const NO_LAUNCHER_PATTERNS = [
  /^\/workspace(\/|$)/, /^\/admin(\/|$)/, /^\/events\/[^/]+\/(register|cancel)$/, /^\/forms\/[^/]+$/, /^\/verify\/[^/]+$/,
  /^\/e\/[^/]+$/, /^\/f\/[^/]+$/,
];

export function fitLauncherShown(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (NO_LAUNCHER_EXACT.has(path)) return false;
  return !NO_LAUNCHER_PATTERNS.some((re) => re.test(path));
}

/** What the lion says when it opens, in turn: short, warm, one line, and always about the division. */
export const FIT_LAUNCHER_LINES = [
  'Which division is yours?',
  'Your division in three minutes!',
  'Which division suits you best?',
];

/** Its accessible name, the same whatever it says. */
export const FIT_LAUNCHER_NAME = 'Take the Division Fit test: which division suits you best?';

export const FIT_LAUNCHER_TIMING = {
  /** After the page opens, before the lion appears. */
  appearMs: 1200,
  /** After it appears, before it first opens. */
  firstOpenMs: 4000,
  /** How long it stays open. */
  openForMs: 4500,
  /** Between one opening and the next. */
  everyMs: 40000,
  /** At most, per page and per visit. */
  perPage: 2,
  perVisit: 6,
} as const;

// =====================================================================
// THIS VISIT, IN MEMORY ONLY. How often the lion has opened, and whether
// the test has been opened, are kept in the page's memory for as long as
// the website stays open in the tab, and forgotten on a reload: nothing is
// written to the browser's storage, so nothing joins the Cookie Policy's
// list (section 05).
// =====================================================================
const visit = { opened: 0, taken: false };

/** How often the lion has opened by itself in this visit. */
export const fitLauncherOpened = () => visit.opened;
export function noteFitLauncherOpened(): number { visit.opened += 1; return visit.opened; }
/** Whether the test has been opened in this visit. */
export const fitTaken = () => visit.taken;
export function markFitTaken() { visit.taken = true; }

// =====================================================================
// THE TEST'S BACKGROUND (Step 119). The President keeps the pure black
// look ('black', with stronger purple accents since Step 119) and keeps
// the Abstract look ('abstract', a little less saturated) in the code for
// later: one word here changes it for everybody (FitBackdrop.tsx draws
// both; their styles are in the Step 118 block of index.css).
// =====================================================================
export type FitBackdropLook = 'black' | 'abstract';
export const FIT_BACKDROP_LOOKS: FitBackdropLook[] = ['black', 'abstract'];
export const FIT_BACKDROP_LOOK: FitBackdropLook = 'black';

/** The colour under each look, for the overscroll. */
export const FIT_BACKDROP_BASE: Record<FitBackdropLook, string> = { black: '#000000', abstract: '#07051A' };

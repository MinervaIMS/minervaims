// What more than one public page says: the way to the career figures (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

/**
 * The day the words in this folder last changed: the sitemap gives it as the
 * last change of the pages built from them, unless their records changed
 * later. Move it forward when a sentence of any of these files changes.
 */
export const CONTENT_UPDATED = '2026-12-12';

/** Where the career figures are, and the words every link to them uses. */
export const CAREERS_LINK = {
  href: '/track-record#alumni-careers',
  label: 'Alumni career areas and employers',
  /** What comes before the link where it stands on a line of its own. */
  lead: "Where the Society's alumni work:",
} as const;
export const CAREERS_ANCHOR = 'alumni-careers';
export const FIRMS_ANCHOR = 'alumni-firms';

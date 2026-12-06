// =====================================================================
// THE HELP BUTTON'S LINE (Step 121).
// ---------------------------------------------------------------------
// The workspace's "?" button rolls a line out to its left that says what
// it is for ("Guided tours and help for this page"), as Brainteasers'
// Tradermath button does: once when a session in the workspace starts
// (a sign-in, or the workspace opened afresh), a moment after the first
// page opens, and back again after a few seconds; after that, only when
// the reader points at the button. On a computer alone: on a phone or a
// tablet the dock fills the row the line would need (index.css, the help
// button's line). Remembered in memory only (nothing is written to the
// browser's storage, so the Cookie Policy's list stays true). No network
// and no browser access here, so the tests run it as it is.
// =====================================================================

/** What the line says. */
export const HELP_ROLLOUT_LINE = 'Guided tours and help for this page';

export const HELP_ROLLOUT_TIMING = {
  /** After the first page of the session opens, before the line rolls out. */
  delayMs: 1600,
  /** How long it stays out. */
  openForMs: 4800,
} as const;

/** Where the line may roll out: a computer with a mouse (never a phone or a tablet). */
export const HELP_ROLLOUT_MEDIA = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';

/**
 * The session the line has rolled out for: the account and the moment it
 * signed in, so a new sign-in is a new session and a page change is not.
 */
export function helpRolloutKey(user: { id: string; last_sign_in_at?: string | null } | null | undefined): string | null {
  return user?.id ? `${user.id}:${user.last_sign_in_at ?? ''}` : null;
}

const session = { rolledFor: null as string | null };
/** Whether the line has rolled out by itself for this session. */
export const helpRolledFor = (key: string | null) => !!key && session.rolledFor === key;
export function noteHelpRolled(key: string) { session.rolledFor = key; }

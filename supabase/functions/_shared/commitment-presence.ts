// =====================================================================
// WHERE A MEMBER IS THIS SEMESTER (Step 124).
// ---------------------------------------------------------------------
// ONE FILE, MIRRORED: supabase/functions/_shared/commitment-presence.ts is
// a byte-for-byte copy (scripts/step124.test.mjs), so the commitment asks
// and the declarations function records the same three answers.
//
// Signing the semester commitment, a member says where they are this
// semester: active, on one-semester leave or on exchange (in the order the
// President put them). These are the
// three statuses People > Members already keeps for a current member
// (`members.membership_status`), so the answer is recorded on the
// commitment and set as the member's status, never over alumni or
// expelled. It is not part of the words signed (declaration-text.ts).
// =====================================================================

export const PRESENCE = ['active', 'one_semester_pause', 'on_exchange'] as const;
export type Presence = typeof PRESENCE[number];

/** As the commitment asks it. */
export const PRESENCE_LABEL: Record<Presence, string> = {
  active: 'Active',
  one_semester_pause: 'On one-semester leave',
  on_exchange: 'On exchange',
};

/** As the receipt says it, after "you confirm your commitment, ". */
export const PRESENCE_RECEIPT: Record<Presence, string> = {
  active: 'as an active member',
  one_semester_pause: 'while on one-semester leave',
  on_exchange: 'while on exchange',
};

export function isPresence(value: unknown): value is Presence {
  return typeof value === 'string' && (PRESENCE as readonly string[]).includes(value);
}

// =====================================================================
// THE APPLICATION FORM'S DRAFT, KEPT IN THE TAB (Step 131, decision D17).
// ---------------------------------------------------------------------
// A candidate filling in the application on a phone could lose everything
// they had typed when the page reloaded (a dropped connection, the phone
// putting the tab to sleep, an update of the website). What they type is
// now kept in this tab's session storage while they write, and put back
// if the page opens again in the same tab.
//
// Only the typed details and the choices are kept. Never the password or
// its confirmation, never the CV or the written answer (a file cannot be
// kept, and must not be), never the consent tick, which is given afresh.
// The draft is erased once the application is sent, and the browser
// erases session storage by itself when the tab is closed. Nothing leaves
// the browser, and nothing is written in another tab or on another
// device. The Cookie Policy (section 05) lists it as the application
// form draft.
//
// Every read and write is wrapped: in a private window, or with storage
// blocked, the form simply works as it did, without a draft.
// =====================================================================

/** The one session-storage key (scripts/step131.test.mjs). */
export const APPLY_DRAFT_KEY = 'mims-apply-draft:v1';

/** The fields kept: what the candidate types or chooses, nothing else. */
export const APPLY_DRAFT_FIELDS = [
  'first_name', 'surname', 'bocconi_id', 'email', 'phone', 'linkedin_url',
  'degree_course', 'academic_year', 'first_choice', 'second_choice', 'portfolio_fund',
] as const;

export type ApplyDraftField = typeof APPLY_DRAFT_FIELDS[number];
export type ApplyDraft = Partial<Record<ApplyDraftField, string>>;

/** A draft older than this is not put back (a tab left open for days). */
export const APPLY_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** No field of the form is longer than this; anything longer is not a draft. */
const MAX_LENGTH = 500;

function store(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** Only the known fields, as short strings; anything else is dropped. */
export function cleanApplyDraft(value: unknown): ApplyDraft {
  const out: ApplyDraft = {};
  if (!value || typeof value !== 'object') return out;
  const source = value as Record<string, unknown>;
  for (const k of APPLY_DRAFT_FIELDS) {
    const v = source[k];
    if (typeof v === 'string' && v.length > 0 && v.length <= MAX_LENGTH) out[k] = v;
  }
  return out;
}

/** Whether a draft holds anything worth keeping. */
export function hasApplyDraft(d: ApplyDraft): boolean {
  return APPLY_DRAFT_FIELDS.some((k) => (d[k] ?? '').trim().length > 0);
}

/** The draft kept in this tab, or null. */
export function readApplyDraft(now: number = Date.now()): ApplyDraft | null {
  const s = store();
  if (!s) return null;
  try {
    const raw = s.getItem(APPLY_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v?: number; at?: number; fields?: unknown };
    if (!parsed || parsed.v !== 1 || typeof parsed.at !== 'number' || now - parsed.at > APPLY_DRAFT_MAX_AGE_MS) {
      s.removeItem(APPLY_DRAFT_KEY);
      return null;
    }
    const fields = cleanApplyDraft(parsed.fields);
    return hasApplyDraft(fields) ? fields : null;
  } catch {
    return null;
  }
}

/** Keep the draft (only its known fields); an empty form keeps nothing. */
export function writeApplyDraft(fields: Record<string, unknown>, now: number = Date.now()): void {
  const s = store();
  if (!s) return;
  try {
    const clean = cleanApplyDraft(fields);
    if (!hasApplyDraft(clean)) { s.removeItem(APPLY_DRAFT_KEY); return; }
    s.setItem(APPLY_DRAFT_KEY, JSON.stringify({ v: 1, at: now, fields: clean }));
  } catch {
    /* storage full or blocked: the form works without a draft */
  }
}

/** Erase the draft: the application was sent, or the reader cleared the form. */
export function clearApplyDraft(): void {
  const s = store();
  if (!s) return;
  try { s.removeItem(APPLY_DRAFT_KEY); } catch { /* blocked */ }
}

// =====================================================================
// THE KIND OF AN AUTOMATIC EMAIL (Step 115), from its template's key.
// ---------------------------------------------------------------------
// People > Members lists the emails a member received; the list narrows
// to one kind. The kinds follow the template keys of
// supabase/functions/_shared/transactional-emails.ts and of the stored
// templates (auto_email_templates): event and company-visit emails,
// fee emails, the member's own record (commitment, declarations,
// membership, profile, internal forms) and recruiting.
// Step 124: the report emails (the thank-you to the uploader and the
// request to Media & Communication) are their own kind, Reports: they
// are about the Society's research, not the member's own record.
// =====================================================================

export type EmailKind = 'events' | 'fees' | 'membership' | 'recruiting' | 'reports' | 'other';

export const EMAIL_KINDS: { key: EmailKind; label: string }[] = [
  { key: 'events', label: 'Events' },
  { key: 'fees', label: 'Fees' },
  { key: 'membership', label: 'Membership' },
  { key: 'recruiting', label: 'Recruiting' },
  { key: 'reports', label: 'Reports' },
  { key: 'other', label: 'Other' },
];

/** The kind of an email, from its template's key. */
export function emailKind(template: string): EmailKind {
  const t = String(template || '').toLowerCase();
  if (/^(ws_)?event_|^company_visit_|^ws_association_on_display/.test(t)) return 'events';
  if (/^(ws_)?fee_/.test(t)) return 'fees';
  // Step 119: the report emails (the thank-you, the request to Media & Communication) are about the member's work in the Society.
  // Step 123b: so is the email that says a semester's story is open.
  if (/^ws_report_/.test(t)) return 'reports';
  // Step 128: the two-step code and the security summary are about the member's own account.
  if (/^(commitment_|declaration_|membership_|ws_membership_|ws_complete_profile|internal_form_|newsletter_|ws_semester_story|ws_security_)/.test(t)) return 'membership';
  if (/^(application_|acceptance_|call_|interview_|offer_|rejection_|candidate_|division_reassignment|staff_)/.test(t)) return 'recruiting';
  return 'other';
}

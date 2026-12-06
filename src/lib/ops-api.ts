// =====================================================================
// ops-api: Operations, membership fees, treasury, auto emails.
// =====================================================================

import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';
import { callFunction, invokeFunction } from '@/lib/errors';
import type { OrgDivision, AppRole } from '@/lib/roles';

export interface FeePeriod { id: string; semester_label: string; fee_amount: number; closed: boolean; closed_at: string | null; first_deadline: string | null; second_deadline: string | null; }
export interface FeeMember { id: string; first_name: string; surname: string; division: OrgDivision; role: AppRole; phone: string | null; email: string | null; }
export interface MembershipFeeRow {
  id: string; period_id: string; member_id: string; paid: boolean;
  /** Exempted by the President from this collection (Step 105): owes nothing and stays out of the semester's register. */
  exempt?: boolean; exempted_at?: string | null; exempt_note?: string | null;
}

export interface TreasuryEntry {
  id: string; amount: number; flow: 'in' | 'out'; description: string; source: string | null;
  execution_date: string; registration_date: string; academic_semester: string | null;
  is_auto: boolean; locked: boolean; created_at: string;
  /** Step 119: the receipt, a PDF in the private `treasury-receipts` bucket, when one is attached. */
  receipt_path?: string | null; receipt_name?: string | null; receipt_added_at?: string | null;
}
export interface TreasuryInput { amount: number; flow: 'in' | 'out'; description: string; source?: string | null; execution_date: string; }

export interface AutoTemplate { id: string; key: string; name: string; subject: string; body: string; description: string | null; file_url: string | null; connected: boolean; updated_at: string; trigger_description: string | null; recipient_description: string | null; schedule_description: string | null;
  /** Step 119: at once, or held for working hours. Missing on a template with no stored copy yet. */
  send_window?: 'immediate' | 'working_hours' | null; }

/** Step 119: when an automatic email goes out. */
export function setEmailSendWindow(session: Session | null, key: string, sendWindow: 'immediate' | 'working_hours') {
  return invoke('admin-auto-emails', session, { action: 'set-send-window', key, send_window: sendWindow });
}
/** Step 119: the two report emails, to the Society mailbox, at once. */
export function testReportEmails(session: Session | null) {
  return invoke('admin-auto-emails', session, { action: 'test-report-emails' });
}
export interface EmailLogRow {
  id: string;
  /** The template KEY, as the log stores it. */
  template_name: string;
  /** The name the Automatic Emails catalogue knows it by, when there is one. */
  template_label?: string | null;
  recipient_email: string;
  status: string;
  error_message?: string | null;
  created_at: string;
}

/** How the sent register is narrowed. Every field is optional. */
export interface EmailLogQuery {
  /** Matches the recipient's address or the template key. */
  search?: string;
  status?: string[];
  /** Template keys. */
  template?: string[];
  /** ISO instants; `to` should be the end of the chosen day. */
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

  // `any` deliberately, matching what `supabase.functions.invoke` used to
  // hand back: every caller in this module already narrows the shape it
  // expects. Only the ERROR path changed.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
async function invoke(fn: string, session: Session | null, body: Record<string, unknown>): Promise<any> {
  return invokeFunction(fn, { body: body, session });
}

// Fees
export async function getCurrentFees(session: Session | null): Promise<{
  period: FeePeriod | null; members: FeeMember[]; fees: MembershipFeeRow[];
  /**
   * Payments held for this collection by somebody no longer on the list:
   * a member who has since left, or been appointed advisor. The money was
   * received and Treasury will still record it, so the number is reported
   * rather than hidden, and it explains any gap between the ticks on
   * screen and the total the collection banks.
   */
  banked_off_register?: number;
  /** Whether the reader may exempt somebody: the President and the association's account (Step 105). */
  can_exempt?: boolean;
}> {
  return await invoke('admin-fees', session, { action: 'current' });
}
export interface FeePaymentDetails {
  payment_method: string; payment_account_holder: string; payment_iban: string;
  payment_reference: string; payment_notes?: string;
}
export function openFeePeriod(session: Session | null, semester_label: string, fee_amount: number, first_deadline: string, second_deadline: string | null, payment: FeePaymentDetails, notify: boolean) {
  return invoke('admin-fees', session, { action: 'open', semester_label, fee_amount, first_deadline, second_deadline, ...payment, notify });
}
export function setFeePaid(session: Session | null, period_id: string, member_id: string, paid: boolean) {
  return invoke('admin-fees', session, { action: 'set-paid', period_id, member_id, paid, confirm_receipt: paid });
}
/** The President only (Step 105): exempt somebody from the open collection, or lift it. */
export function setFeeExempt(session: Session | null, period_id: string, member_id: string, exempt: boolean, note?: string) {
  return invoke('admin-fees', session, { action: 'set-exempt', period_id, member_id, exempt, ...(note ? { note } : {}) });
}
export function closeFeePeriod(session: Session | null, period_id: string) {
  return invoke('admin-fees', session, { action: 'close', period_id });
}
export async function feeHistory(session: Session | null): Promise<FeePeriod[]> {
  return (await invoke('admin-fees', session, { action: 'history' })).periods;
}

/** Step 120: somebody who paid a closed collection without being on its register (an advisor). */
export interface OutsideRegisterPayer {
  period_id: string;
  semester_key: string;
  semester_label: string;
  first_name: string;
  surname: string;
  division: string | null;
  role: string | null;
  fee_paid: true;
}
/** Every payer of each closed collection who is not on its frozen register. */
export async function outsideRegisterPayers(session: Session | null): Promise<OutsideRegisterPayer[]> {
  const res = await invoke('admin-fees', session, { action: 'history' });
  return Array.isArray(res?.outside_register) ? res.outside_register : [];
}

// Treasury
export async function listTreasury(session: Session | null): Promise<TreasuryEntry[]> {
  return (await invoke('admin-treasury', session, { action: 'list' })).entries;
}
export function addTreasuryEntry(session: Session | null, entry: TreasuryInput): Promise<{ success: boolean; entry: TreasuryEntry }> {
  return invoke('admin-treasury', session, { action: 'add', entry });
}

// =====================================================================
// RECEIPTS (Step 119). A receipt is a PDF of at most 10 MB, kept in the
// private `treasury-receipts` bucket. It goes up through a one-time link
// (admin-treasury `receipt-upload-url`), and only then is it attached to
// its entry (`receipt-attach`), which checks that the file is a real PDF.
// It opens through a link that lasts five minutes (`receipt-url`).
// =====================================================================
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

/** Why a file cannot be a receipt, or null when it can. */
export function receiptProblem(file: File | null | undefined): string | null {
  if (!file) return 'Choose a PDF.';
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) return 'A receipt must be a PDF.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > RECEIPT_MAX_BYTES) return 'A receipt must be under 10 MB.';
  return null;
}

export async function attachTreasuryReceipt(session: Session | null, entryId: string, file: File): Promise<TreasuryEntry> {
  const problem = receiptProblem(file);
  if (problem) throw new Error(problem);
  const link = await invoke('admin-treasury', session, { action: 'receipt-upload-url', entry_id: entryId }) as { bucket: string; path: string; token: string };
  const { error } = await supabase.storage.from(link.bucket).uploadToSignedUrl(link.path, link.token, file, { contentType: 'application/pdf' });
  if (error) throw new Error('The receipt did not upload. Please try again.');
  const done = await invoke('admin-treasury', session, { action: 'receipt-attach', entry_id: entryId, path: link.path, name: file.name.slice(0, 200) }) as { entry: TreasuryEntry };
  return done.entry;
}

/** A link to read an entry's receipt, valid for five minutes. */
export async function treasuryReceiptUrl(session: Session | null, entryId: string): Promise<string> {
  const res = await invoke('admin-treasury', session, { action: 'receipt-url', entry_id: entryId }) as { url: string };
  return res.url;
}

// Auto emails
export async function getAutoEmails(
  session: Session | null,
  query: EmailLogQuery = {},
): Promise<{ templates: AutoTemplate[]; log: EmailLogRow[]; log_total?: number }> {
  return await invoke('admin-auto-emails', session, {
    action: 'list',
    log_search: query.search || undefined,
    log_status: query.status?.length ? query.status : undefined,
    log_template: query.template?.length ? query.template : undefined,
    log_from: query.from || undefined,
    log_to: query.to || undefined,
    log_limit: query.limit,
    log_offset: query.offset,
  });
}
/**
 * One automatic email a member received (Step 110), as the Sent Emails
 * register has it. Step 115: `to`, the address it went to (a member can be
 * written to at more than one: the register, their account, an event
 * registration).
 */
export interface MemberEmail { key: string; template: string; label: string; status: string; at: string; to?: string }
/**
 * The automatic emails each of these addresses has been sent since a day:
 * how many reached them (`received`), and every one with its outcome.
 * Keyed by the address in lower case.
 */
export async function memberEmails(session: Session | null, emails: string[], since: string): Promise<Record<string, { received: number; items: MemberEmail[] }>> {
  const res = await invoke('admin-auto-emails', session, { action: 'member-emails', emails, since });
  return (res?.emails ?? {}) as Record<string, { received: number; items: MemberEmail[] }>;
}
/**
 * Step 115: the same, asked by member and answered by the database in one
 * call (member_email_register), with every address each member is known
 * by and no row limit. Keyed by the member's id.
 */
export async function memberEmailRegister(session: Session | null, memberIds: string[], since: string): Promise<Record<string, { received: number; items: MemberEmail[] }>> {
  const res = await invoke('admin-auto-emails', session, { action: 'member-emails', member_ids: memberIds, since });
  return (res?.members ?? {}) as Record<string, { received: number; items: MemberEmail[] }>;
}
export function saveAutoTemplate(session: Session | null, template: Partial<AutoTemplate> & { id: string }) {
  return invoke('admin-auto-emails', session, { action: 'save-template', template });
}
export function createAutoTemplate(session: Session | null, template: { name: string; description?: string | null; file_url?: string | null }) {
  return invoke('admin-auto-emails', session, { action: 'create-template', template });
}
export async function uploadAutoEmailFile(session: Session | null, file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const { data, error } = await callFunction('admin-auto-emails', { body: fd, session: session });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.file_url as string;
}
export async function signAutoEmailFile(session: Session | null, file_url: string): Promise<string> {
  const data = await invoke('admin-auto-emails', session, { action: 'sign', file_url });
  return data.url as string;
}

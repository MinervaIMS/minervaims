// =====================================================================
// members-api — typed data access for the canonical roster (public.members).
// ---------------------------------------------------------------------
// The `members` / `role_permissions` tables and `user_roles.division` are
// added by the Phase 0/1 migrations and will appear in the generated
// Supabase types once they are regenerated in Lovable. Until then this is
// the single place that casts around the not-yet-regenerated types, so the
// rest of the app stays fully typed against MemberRow.
// =====================================================================

import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';
import { callFunction, invokeFunction } from '@/lib/errors';
import type { AppRole, OrgDivision } from '@/lib/roles';

export type MembershipStatus = 'active' | 'on_exchange' | 'one_semester_pause' | 'alumni' | 'expelled';

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  active: 'Active', on_exchange: 'On Exchange', one_semester_pause: '1-semester Pause',
  alumni: 'Alumni', expelled: 'Expelled',
};
export type AccountStatus = 'approved' | 'pending' | 'to_redeem';
export type FeeStatus = 'paid' | 'unpaid' | 'exempt';

export interface MemberRow {
  id: string;
  user_id: string | null;
  first_name: string;
  surname: string;
  email: string | null;
  phone: string | null;
  photo_url: string | null;
  linkedin_url: string | null;
  division: OrgDivision;
  /** Sub-unit within the division: a fund for Portfolio Management, a
   *  desk for Investment Research. See lib/division-teams. */
  team: string | null;
  role: AppRole;
  membership_status: MembershipStatus;
  account_status: AccountStatus;
  fee_status: FeeStatus;
  is_public: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface MemberInput {
  id?: string;
  first_name: string;
  surname: string;
  email?: string | null;
  phone?: string | null;
  photo_url?: string | null;
  linkedin_url?: string | null;
  division: OrgDivision;
  team?: string | null;
  role: AppRole;
  membership_status?: MembershipStatus;
  account_status?: AccountStatus;
  fee_status?: FeeStatus;
  is_public?: boolean;
}

// Contained cast: remove once the generated types include `members`.
const db = supabase as unknown as {
  from: (table: string) => {
    select: (cols?: string) => { order: (c: string, o?: { ascending?: boolean }) => Promise<{ data: MemberRow[] | null; error: { message: string } | null }> };
  };
};

/** A current member as the directory shows them to every member (Step 127). */
export interface DirectoryRow {
  id: string;
  first_name: string;
  surname: string;
  photo_url: string | null;
  division: OrgDivision;
  role: AppRole;
  phone: string | null;
  email: string | null;
  linkedin_url: string | null;
  /** The first semester the rosters show ("2024-fall"). */
  since: string | null;
}

/**
 * The member directory (Step 127): every current member, for every member,
 * with the fields public inside the Society only (`member_directory()`).
 */
export async function memberDirectory(): Promise<DirectoryRow[]> {
  const rpc = supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc('member_directory');
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as DirectoryRow[]) : [];
}

/** Read the full roster (RLS allows staff to see all rows). */
export async function listMembers(): Promise<MemberRow[]> {
  const { data, error } = await db.from('members').select('*').order('first_name', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

  // `any` deliberately, matching what `supabase.functions.invoke` used to
  // hand back: every caller in this module already narrows the shape it
  // expects. Only the ERROR path changed.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
async function invokeAdminMembers(session: Session | null, payload: Record<string, unknown>): Promise<any> {
  return invokeFunction('admin-members', { body: payload, session });
}

export function saveMember(session: Session | null, member: MemberInput) {
  return invokeAdminMembers(session, { action: member.id ? 'update' : 'create', member });
}

export function deleteMember(session: Session | null, id: string) {
  return invokeAdminMembers(session, { action: 'delete', member: { id } });
}

export interface MoveToAlumniInput {
  id: string;
  graduation_year: number;
  /** Optional only when keeping the person as an advisor. */
  company?: string | null;
  city?: string | null;
  job_area?: string | null;
  /**
   * Keep the person's record, with the alumni role (Step 128: the advisor
   * role is the alumni role). Listed in Settings > Users under Alumni,
   * never on the public website, counted as a member nowhere.
   */
  keep_role?: 'alumni';
}

/** Move a member to the alumni directory, retaining phone/email privately. */
export function moveMemberToAlumni(session: Session | null, input: MoveToAlumniInput) {
  return invokeAdminMembers(session, { action: 'move-to-alumni', ...input });
}

/** Staff photo upload for a managed member. Returns the public URL. */
export async function uploadMemberPhoto(session: Session | null, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const { data, error } = await callFunction('admin-members', { body: form, session: session });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.photo_url as string;
}

// ── Self-service (My Profile) ────────────────────────────────────────

export interface MyProfileResult {
  member: MemberRow | null;
  isCandidate?: boolean;
  isAdmin?: boolean;
  /** Outcome of the account-redeem attempt when no member could be linked. */
  redeemStatus?: 'no_match' | 'email_in_use' | 'email_unconfirmed' | string;
}

export async function getMyMember(session: Session | null): Promise<MyProfileResult> {
  const { data, error } = await callFunction('member-profile', { body: { action: 'get' }, session: session });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as MyProfileResult;
}

export async function updateMyProfile(
  session: Session | null,
  input: { phone: string; photo_url?: string | null; linkedin_url?: string | null },
): Promise<MemberRow> {
  const { data, error } = await callFunction('member-profile', { body: { action: 'update', ...input }, session: session });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.member as MemberRow;
}

export async function uploadMyPhoto(session: Session | null, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const { data, error } = await callFunction('member-profile', { body: form, session: session });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.photo_url as string;
}

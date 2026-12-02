// =====================================================================
// alumni-aod-api: the alumni directory (for alumni calls, which are
// events since Step 91) and the Association on Display slots.
// =====================================================================

import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';
import { invokeFunction } from '@/lib/errors';
import type { OrgDivision } from '@/lib/roles';
import { clock12 } from '@/lib/event-time';

/** A single alumnus from the directory, for the participant picker. */
export interface AlumniOption {
  id: string;
  name: string;
  surname: string;
  company: string | null;
  graduation_year: number | null;
}

/**
 * What the records know of some alumni, for an alumni call (Step 105):
 * the company and area on file, and the role and division they held at
 * Minerva (the highest office, else their last semester's role), from the
 * roster history. Answers the people who plan alumni calls only; empty for
 * anybody else, and before the Step 105 migration.
 */
export interface AlumniPrefill { alumni_id: string; company: string | null; job_area: string | null; role_label: string | null; division_key: string | null }
export async function alumniCallPrefill(ids: string[]): Promise<AlumniPrefill[]> {
  if (!ids.length) return [];
  try {
    const { data, error } = await (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> })
      .rpc('alumni_call_prefill', { p_alumni_ids: ids.slice(0, 10) });
    if (error || !Array.isArray(data)) return [];
    return data as AlumniPrefill[];
  } catch {
    return [];
  }
}

/**
 * Step 116: the LAST role each of these alumni held in the Society (their
 * most recent semester), for a testimonial's role label. Answers the same
 * people as alumniCallPrefill; empty for anybody else, and before the
 * Step 116 migration.
 */
export interface AlumniLastRole { alumni_id: string; role_label: string | null; semester_key: string | null }
export async function alumniLastRole(ids: string[]): Promise<AlumniLastRole[]> {
  if (!ids.length) return [];
  try {
    const { data, error } = await (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> })
      .rpc('alumni_last_role', { p_alumni_ids: ids.slice(0, 10) });
    if (error || !Array.isArray(data)) return [];
    return data as AlumniLastRole[];
  } catch {
    return [];
  }
}

/** "Former Head of Portfolio Management": a past role, as a testimonial names it. */
export function formerRoleLabel(role: string | null | undefined): string {
  const r = String(role ?? '').replace(/\s+/g, ' ').trim();
  if (!r) return '';
  return /^former\b/i.test(r) ? r : `Former ${r}`;
}

export async function listAlumniDirectory(): Promise<AlumniOption[]> {
  const { data, error } = await supabase.from('alumni')
    .select('id, name, surname, company, graduation_year')
    .order('surname', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as AlumniOption[];
}

export interface AodDay { id: string; event_date: string; registration_open: boolean; notes: string | null; }
export interface AodSignup { id: string; day_id: string; slot_time: string; user_id: string | null; member_name: string; division: OrgDivision | null; }
/** Who came on a day (Step 110): from the day's event attendance. `attendees` only for the roles that manage the days. */
export interface AodAttendance { registered: number; attended: number; taken: boolean; attendees?: { user_id: string | null; name: string }[] }

// =====================================================================
// THE SLOTS, AND THE DIFFERENCE BETWEEN WHAT IS STORED AND WHAT IS READ.
// ---------------------------------------------------------------------
// `AOD_SLOTS` holds the 24-hour keys "10:00" through "18:30", and they
// are NOT a display format: each one is written verbatim into
// `aod_signups.slot_time` and is how an existing registration is found
// again. They are therefore left exactly as they are, forever.
//
// What a person reads is a separate question, answered by the helpers
// below. Changing how the association writes the time of day must never
// mean rewriting rows, so the two are kept apart on purpose.
// =====================================================================

/** How long one slot lasts. The whole half hour that follows its start. */
export const AOD_SLOT_MINUTES = 30;

/** The stored keys. One per half hour from 10:00 to 18:30 inclusive. */
export const AOD_SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let h = 10; h < 19; h++) { out.push(`${String(h).padStart(2, '0')}:00`); out.push(`${String(h).padStart(2, '0')}:30`); }
  return out;
})();

/**
 * A stored "18:30" as the workspace writes the time of day: "6:30 pm".
 *
 * Written out here rather than left to `toLocaleTimeString`, which
 * follows the reader's own locale and would give an Italian browser
 * "18:30" and a British one "6:30 pm" for the same stand. A rota is read
 * side by side by people on different machines, so it reads the same on
 * all of them. The slots are on Rome's clock; the page names the zone once.
 */
export function formatSlotTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return clock12(h, m);
}

/** The stored key of the moment a slot ends: "18:30" gives "19:00". */
export function slotEndTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = h * 60 + m + AOD_SLOT_MINUTES;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** A whole slot, start to finish: "6:30 pm to 7:00 pm". */
export function formatSlotRange(hhmm: string): string {
  return `${formatSlotTime(hhmm)} to ${formatSlotTime(slotEndTime(hhmm))}`;
}

/** When the stand opens and closes, as one phrase: "10:00 am to 7:00 pm". */
export const AOD_DAY_HOURS = `${formatSlotTime(AOD_SLOTS[0])} to ${formatSlotTime(slotEndTime(AOD_SLOTS[AOD_SLOTS.length - 1]))}`;

  // `any` deliberately, matching what `supabase.functions.invoke` used to
  // hand back: every caller in this module already narrows the shape it
  // expects. Only the ERROR path changed.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
async function invoke(fn: string, session: Session | null, body: Record<string, unknown>): Promise<any> {
  return invokeFunction(fn, { body: body, session });
}


// Association on Display
export async function listAod(session: Session | null): Promise<{ days: AodDay[]; signups: AodSignup[]; isSenior: boolean; attendance: Record<string, AodAttendance> }> {
  const res = await invoke('admin-aod', session, { action: 'list' });
  // A function not yet redeployed answers without attendance: read as none taken.
  return { ...res, attendance: res?.attendance ?? {} };
}
export function createAodDay(session: Session | null, event_date: string, notes?: string) {
  return invoke('admin-aod', session, { action: 'create-day', event_date, notes });
}
export function deleteAodDay(session: Session | null, day_id: string) {
  return invoke('admin-aod', session, { action: 'delete-day', day_id });
}
export function setAodOpen(session: Session | null, day_id: string, open: boolean) {
  return invoke('admin-aod', session, { action: 'set-open', day_id, open });
}
export function aodSignup(session: Session | null, day_id: string, slot_time: string) {
  return invoke('admin-aod', session, { action: 'signup', day_id, slot_time });
}
export function aodRemoveSignup(session: Session | null, id: string) {
  return invoke('admin-aod', session, { action: 'remove-signup', id });
}

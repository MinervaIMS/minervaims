/* eslint-disable @typescript-eslint/no-explicit-any */
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { allows, allowsWithDefaults, rolesOf } from '../_shared/access.ts';
import { FEE_MEMBERSHIP_STATUSES, isFeeMemberStatus } from '../_shared/fee-membership.ts';
import { readJsonObject, textOf, optionalTextOf, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { feeSemesterFromLabel, registerSemesterFor } from '../_shared/fee-semester.ts';
import { readAll } from '../_shared/read-all.ts';

// =====================================================================
// admin-fees — per-semester membership fee collection (report 12.1).
// The Head of Operations and the Operations Analyst collect; the Vice
// President verifies. Closing a period locks it and writes a positive
// Treasury entry automatically.
// =====================================================================

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
// Membership Fees is closed to the two research Heads. Removing the
// subsection from their navigation is not enough on its own: the endpoint is
// the thing that actually holds the data, so the Head of Asset Management
// comes off this list as well. The Head of Division was never on it.
// Fees remain open to the Board and to Operations, who administer them.
// =====================================================================
// CONSULTING THE COLLECTION IS NOT RUNNING IT.
// ---------------------------------------------------------------------
// One list answered both, so the register was closed to everybody who
// could only look - including the ADVISOR, whom the matrix grants 'view'
// on everything and who appeared in no function's list anywhere. Opening
// Membership fees produced a page and a 403, which is an empty table.
//
// Reading now comes from the matrix. Opening a collection, marking a fee
// paid and closing a period keep the list below, unchanged.
// =====================================================================
const RESOURCE = 'ops-fee';
// The Operations Analyst runs the collection with the Head of Operations
// (Step 103): opening it, marking fees paid and closing it.
const MANAGE = ['admin', 'president', 'vice_president', 'head_of_operations', 'operations_analyst'];

// =====================================================================
// WHO IS OUTSIDE THE MEMBERSHIP FEE.
// ---------------------------------------------------------------------
// Mirrors src/lib/membership-fee.ts, which the workspace reads. An edge
// function cannot import from `src/`, so the list is repeated here; it is
// two values and it changes about never, and the alternative is a round
// trip on every fee operation to learn something this file already knows.
//
// An advisor is an alumnus appointed to advise the association, not a
// dues-paying member of it. The consequence is applied at all four
// moments a fee row or a register row could come into being:
//
//   · a collection OPENS   - no row is created for them;
//   · a collection is READ - any row that exists anyway is dropped, so
//                            the count on screen is the count of people
//                            actually in the list;
//   · a member LEAVES to become an advisor - their unpaid row is removed
//                            (in admin-members, on the same list);
//   · a collection CLOSES  - they enter no semester register.
//
// The roles that never pay. Candidates, pending accounts, the admin
// account and alumni are excluded separately: they are not members of the
// association this semester at all, which is a different reason.
// =====================================================================
const FEE_EXEMPT_ROLES = ['advisor', 'silent_advisor'];

// =====================================================================
// THE PRESIDENT'S EXEMPTION (Step 105).
// ---------------------------------------------------------------------
// One person, one open collection: they owe nothing, get no reminder (the
// database guard of migration 20261109090400 keeps them out of the
// reminder cycle) and, when the collection closes, are not written into
// that semester's register. Only the President and the association's
// account may exempt or lift an exemption, while the collection is open,
// and never on a fee already paid. It is not `members.fee_status =
// 'exempt'`, which keeps a non-paying member in the register.
// =====================================================================
const OWNER_EMAIL = 'as.minerva@unibocconi.it';
const canExemptFrom = (roles: string[], email: string | undefined | null) => email === OWNER_EMAIL || roles.includes('president');
/** Roles that are not part of this semester's paying membership. */
const NON_PAYING_ROLES = ['candidate', 'pending', 'admin', 'alumni', ...FEE_EXEMPT_ROLES];

function academicSemester(d: Date): string {
  const m = d.getMonth() + 1; const y = d.getFullYear();
  return m >= 9 || m === 1 ? `Sep-Jan ${m === 1 ? y - 1 : y}` : `Feb-Aug ${y}`;
}

Deno.serve(audited('admin-fees', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.split(' ')[1]);
    if (authError || !user) return json({ error: 'Invalid token' }, 401);
    const { data: roleRows } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
    const roles = rolesOf(roleRows);
    audit.actor(user, roles);
    // Step 124: today's list, unless the President changed this role's page (Role Permissions).
    const canManage = allowsWithDefaults(roles, user.email, ['ops-fee'], 'manage', MANAGE);
    const canRead = canManage || allows(roles, user.email, RESOURCE, 'view');
    if (!canRead) return json({ error: 'Access denied' }, 403);

    // Read as a JSON object, or refused as unreadable: see
    // _shared/request-body.ts for why a cast was not enough.
    const parsedBody = await readJsonObject(req);
    if (!parsedBody) return json({ error: UNREADABLE_BODY }, 400);
    const body = parsedBody as LooseBody;
    const action = typeof body.action === 'string' ? body.action : '';
    audit.request(action, body);

    // `current` and `history` are the two reads. Everything else moves money
    // or the record of it, and stays with the Board and Operations.
    if (action !== 'current' && action !== 'history' && !canManage) {
      return json({ error: 'Your role can read the fee register but not change it.' }, 403);
    }

    const activeMembers = async () =>
      (await supabase.from('members').select('id, first_name, surname, division, role, phone, email')
        .in('membership_status', FEE_MEMBERSHIP_STATUSES)
        .neq('email', 'as.minerva@unibocconi.it')
        .not('role', 'in', `(${NON_PAYING_ROLES.join(',')})`)).data || [];

    if (action === 'current') {
      const { data: period } = await supabase.from('fee_periods').select('*').eq('closed', false).order('created_at', { ascending: false }).limit(1).maybeSingle();
      const members = await activeMembers();
      let fees: any[] = [];
      let banked_off_register = 0;
      if (period) {
        const all = (await supabase.from('membership_fees').select('*').eq('period_id', period.id)).data || [];
        // THE LIST AND ITS COUNT MUST BE THE SAME PEOPLE. A member who was
        // in the collection and has since left - to alumni, or to an
        // advisor appointment - keeps their row, but is no longer in
        // `members`. Returning that row anyway made "12/40 paid" count a
        // thirteenth person the table did not show, and nothing on screen
        // explained the difference. Rows are now narrowed to the visible
        // list, and any payment left outside it is reported separately
        // rather than silently folded into the total or silently dropped:
        // the money was received and Treasury will still record it.
        const visible = new Set(members.map((m: any) => m.id));
        fees = all.filter((f: any) => visible.has(f.member_id));
        banked_off_register = all.filter((f: any) => f.paid && !visible.has(f.member_id)).length;
      }
      return json({ period, members, fees, banked_off_register, can_exempt: canExemptFrom(roles, user.email) });
    }

    if (action === 'history') {
      const { data } = await supabase.from('fee_periods').select('*').eq('closed', true).order('closed_at', { ascending: false });
      const periods = data || [];
      // STEP 120: EVERYONE WHO PAID A CLOSED COLLECTION. The register frozen
      // at closing holds the members only, so a payment made by somebody
      // outside it (an advisor, or a member appointed advisor after paying)
      // was in the collection's total but in no list. The President asked
      // that every payer be kept track of: they are returned here, beside
      // each register, and Membership Fees lists them with it, marked as
      // outside the register. The register itself, and the member counts
      // taken from it, are left as they are.
      const outside_register: Record<string, unknown>[] = [];
      if (periods.length) {
        const ids = periods.map((p: any) => p.id);
        const [{ data: paid }, { data: frozen }] = await Promise.all([
          supabase.from('membership_fees').select('period_id, member_id').in('period_id', ids).eq('paid', true),
          // Step 129: every semester's register, a thousand rows at a time.
          readAll((from, to) => supabase.from('semester_members').select('semester_key, member_id, fee_period_id').order('id').range(from, to)),
        ]);
        const missing = new Map<string, { period: any; semKey: string; semLabel: string; memberIds: string[] }>();
        for (const period of periods as any[]) {
          const when = period.closed_at && !Number.isNaN(Date.parse(period.closed_at)) ? new Date(period.closed_at) : new Date();
          const { key: semKey, label: semLabel } = registerSemesterFor(period.semester_label, when);
          const register = (frozen || []).filter((r: any) => r.fee_period_id === period.id || r.semester_key === semKey);
          // A collection whose register was never written stays as it was.
          if (!register.length) continue;
          const inRegister = new Set(register.map((r: any) => r.member_id));
          const memberIds = (paid || []).filter((f: any) => f.period_id === period.id && !inRegister.has(f.member_id)).map((f: any) => f.member_id);
          if (memberIds.length) missing.set(period.id, { period, semKey, semLabel, memberIds });
        }
        const allIds = [...new Set([...missing.values()].flatMap((m) => m.memberIds))];
        if (allIds.length) {
          const { data: people } = await supabase.from('members').select('id, first_name, surname, division, role').in('id', allIds);
          const byId = new Map((people || []).map((m: any) => [m.id, m]));
          for (const { period, semKey, semLabel, memberIds } of missing.values()) {
            for (const id of memberIds) {
              const m: any = byId.get(id);
              if (!m) continue;
              outside_register.push({
                period_id: period.id, semester_key: semKey, semester_label: semLabel,
                first_name: m.first_name, surname: m.surname, division: m.division, role: m.role, fee_paid: true,
              });
            }
          }
        }
      }
      return json({ periods, outside_register });
    }

    if (action === 'open') {
      const label = textOf(body, 'semester_label');
      if (!label) return json({ error: 'A semester label is required' }, 400);
      // Only a semester's own name (Step 108): "Fall 2026", "Spring 2027".
      if (!feeSemesterFromLabel(label)) {
        return json({ error: 'Choose the semester the collection is for, e.g. Fall 2026 or Spring 2027.' }, 400);
      }
      const amount = Number(body.fee_amount) || 10;
      if (amount < 10) return json({ error: 'The minimum fee is €10 per semester.' }, 400);
      const firstDeadline = optionalTextOf(body, 'first_deadline');
      const secondDeadline = optionalTextOf(body, 'second_deadline');
      if (!firstDeadline) return json({ error: 'A first deadline is required.' }, 400);
      if (secondDeadline && secondDeadline <= firstDeadline) {
        return json({ error: 'The second deadline must be after the first.' }, 400);
      }
      // A collection cannot open without the information members need in
      // order to pay: the opening email carries these details, so an
      // incomplete collection would send an email nobody can act on.
      // Plain text only, kept short: these words go to every member by email.
      const pay = (v: unknown, max = 140) => (typeof v === 'string'
        ? v.replace(/[<>\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
      const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      const paymentMethod = pay(body.payment_method);
      const accountHolder = pay(body.payment_account_holder);
      const iban = pay(body.payment_iban);
      const reference = pay(body.payment_reference);
      const notes = pay(body.payment_notes, 500);
      if (!paymentMethod || !accountHolder || !iban || !reference) {
        return json({ error: 'Payment details are required: method, account holder, IBAN and reference.' }, 400);
      }
      if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9 ]{10,34}$/i.test(iban)) {
        return json({ error: 'The IBAN does not look valid.' }, 400);
      }
      if (/https?:\/\/|www\./i.test(`${paymentMethod} ${accountHolder} ${reference} ${notes}`)) {
        return json({ error: 'Payment details cannot contain links.' }, 400);
      }
      const { data: period, error } = await supabase.from('fee_periods')
        .insert({ semester_label: label, fee_amount: amount, first_deadline: firstDeadline, second_deadline: secondDeadline, created_by: user.id,
          payment_method: paymentMethod, payment_account_holder: accountHolder, payment_iban: iban,
          payment_reference: reference, payment_notes: notes || null }).select().single();
      if (error) {
        if ((error as any).code === '23505') return json({ error: 'A period with this label already exists.' }, 409);
        throw error;
      }
      const members = await activeMembers();
      if (members.length) {
        await supabase.from('membership_fees').insert(members.map((m: any) => ({ period_id: period.id, member_id: m.id, paid: false })));
      }
      // Defensive, and idempotent: a fresh period cannot already hold an
      // exempt member's row, but re-running this against a period that
      // somehow does costs one statement and removes the possibility.
      const { data: exempt } = await supabase.from('members').select('id').in('role', FEE_EXEMPT_ROLES);
      const exemptIds = (exempt || []).map((m: any) => m.id);
      if (exemptIds.length) {
        await supabase.from('membership_fees').delete()
          .eq('period_id', period.id).eq('paid', false).in('member_id', exemptIds);
      }
      // The collection email goes out at the moment the collection opens,
      // only when the person opening it confirmed the send in the dialog.
      let notified = 0;
      if (body.notify === true) {
        const block = [esc(paymentMethod), `Account holder: ${esc(accountHolder)}`, `IBAN: ${esc(iban)}`, `Reference: ${esc(reference)}`]
          .concat(notes ? [esc(notes)] : []).join('<br />');
        const deadlineLabel = new Date(firstDeadline)
          .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        for (const m of members as any[]) {
          if (!m.email) continue;
          try {
            await supabase.rpc('enqueue_app_email', {
              p_key: 'ws_fee_collection', p_to: m.email,
              p_vars: {
                first_name: m.first_name, semester_label: label,
                fee_amount: `EUR ${amount.toFixed(2)}`, fee_deadline: deadlineLabel,
                payment_method: block,
                status_url: 'https://minervaims.org/workspace/dashboard',
              },
            });
            notified++;
          } catch (e) { console.error('fee collection email failed', e); }
        }
        await supabase.from('fee_periods').update({ opening_email_sent_at: new Date().toISOString() }).eq('id', period.id);
      }
      return json({ success: true, period, notified });
    }

    if (action === 'set-paid') {
      const { data: period } = await supabase.from('fee_periods').select('*').eq('id', body.period_id).maybeSingle();
      if (!period) return json({ error: 'Period not found' }, 404);
      if (period.closed) return json({ error: 'This collection is closed and can no longer be edited.' }, 403);
      if (typeof body.paid !== 'boolean' || !textOf(body, 'member_id') || !textOf(body, 'period_id')) return json({ error: 'A member, period and paid status are required.' }, 400);
      const paid = body.paid;
      if (paid && body.confirm_receipt !== true) return json({ error: 'Confirm recording payment and sending its receipt.' }, 400);
      const { data: member } = await supabase.from('members').select('role, email, membership_status').eq('id', body.member_id).maybeSingle();
      if (!member || !isFeeMemberStatus(member.membership_status) || NON_PAYING_ROLES.includes(member.role) || member.email === 'as.minerva@unibocconi.it') return json({ error: 'This person is outside the fee collection.' }, 400);
      if (paid) {
        const { data: row } = await supabase.from('membership_fees').select('exempt').eq('period_id', body.period_id).eq('member_id', body.member_id).maybeSingle();
        if (row?.exempt) return json({ error: 'The President exempted this person from this collection. Lift the exemption first to record a payment.' }, 409);
      }
      const { data: updatedRows, error } = await supabase.from('membership_fees')
        .update({ paid, amount: paid ? period.fee_amount : null, collected_by: paid ? user.id : null, collected_at: paid ? new Date().toISOString() : null })
        .eq('period_id', body.period_id).eq('member_id', body.member_id).select('id');
      if (error) throw error;
      if (!updatedRows?.length) return json({ error: 'This member has no fee record in this collection. Reload the register and try again.' }, 409);
      return json({ success: true });
    }

    if (action === 'set-exempt') {
      if (!canExemptFrom(roles, user.email)) return json({ error: 'Only the President can exempt somebody from the fee.' }, 403);
      const periodId = textOf(body, 'period_id');
      const memberId = textOf(body, 'member_id');
      if (!periodId || !memberId || typeof body.exempt !== 'boolean') return json({ error: 'A member, a collection and the exemption are required.' }, 400);
      const exempt = body.exempt;
      const note = (optionalTextOf(body, 'note') ?? '').trim().slice(0, 300) || null;
      const { data: period } = await supabase.from('fee_periods').select('id, semester_label, closed').eq('id', periodId).maybeSingle();
      if (!period) return json({ error: 'Period not found' }, 404);
      if (period.closed) return json({ error: 'This collection is closed and can no longer be edited.' }, 403);
      const { data: row } = await supabase.from('membership_fees').select('id, paid, exempt').eq('period_id', periodId).eq('member_id', memberId).maybeSingle();
      if (!row) return json({ error: 'This person is not in this collection.' }, 404);
      if (exempt && row.paid) return json({ error: 'This fee is already paid. Record it as not paid first if it should be exempted.' }, 409);
      const { data: member } = await supabase.from('members').select('first_name, surname').eq('id', memberId).maybeSingle();
      const { error } = await supabase.from('membership_fees')
        .update(exempt
          ? { exempt: true, exempted_by: user.id, exempted_at: new Date().toISOString(), exempt_note: note }
          : { exempt: false, exempted_by: null, exempted_at: null, exempt_note: null })
        .eq('id', row.id);
      if (error) throw error;
      audit.subject(member ? `${member.first_name} ${member.surname}`.trim() : memberId, memberId);
      audit.note({ collection: period.semester_label, exempt, ...(note ? { note } : {}) });
      return json({ success: true });
    }

    if (action === 'close') {
      const { data: period } = await supabase.from('fee_periods').select('*').eq('id', body.period_id).maybeSingle();
      if (!period) return json({ error: 'Period not found' }, 404);
      if (period.closed) return json({ error: 'Already closed.' }, 409);
      const { data: paidRows } = await supabase.from('membership_fees').select('amount').eq('period_id', period.id).eq('paid', true);
      const total = (paidRows || []).reduce((s: number, r: any) => s + Number(r.amount || period.fee_amount), 0);

      const now = new Date();
      const { data: entry, error: entryErr } = await supabase.from('treasury_entries').insert({
        amount: total, flow: 'in',
        description: `Membership fees — ${period.semester_label}`,
        source: 'membership_fees', execution_date: now.toISOString().slice(0, 10),
        academic_semester: academicSemester(now), is_auto: true, locked: true, created_by: user.id,
      }).select('id').single();
      if (entryErr) throw entryErr;

      const { error } = await supabase.from('fee_periods')
        .update({ closed: true, closed_at: now.toISOString(), treasury_entry_id: entry.id }).eq('id', period.id);
      if (error) throw error;

      // Semester member register: closing the collection is the moment the
      // member list becomes definitive, so snapshot who belongs to the
      // association this semester (fee payers + fee-exempt active members).
      // The semester is the one the collection is for (its label), not the
      // day it closes on (Step 108); an older label falls back to the day.
      try {
        const { key: semKey, label: semLabel } = registerSemesterFor(period.semester_label, now);
        const { data: fees } = await supabase.from('membership_fees').select('member_id, paid, exempt').eq('period_id', period.id);
        const paidIds = new Set((fees || []).filter((f: any) => f.paid).map((f: any) => f.member_id));
        // Exempted by the President from this collection (Step 105): not a
        // member of the association this semester, so not in the register.
        const exemptedIds = new Set((fees || []).filter((f: any) => f.exempt).map((f: any) => f.member_id));
        const { data: allMembers } = await supabase.from('members')
          .select('id, first_name, surname, email, division, role, fee_status, membership_status');
        // Advisors are appointed alumni, not dues-paying members: they never
        // enter the register, even in the case where a payment of theirs was
        // banked before the appointment. The register answers "who belonged
        // to the association this semester", and an advisor does not.
        const registerRows = (allMembers || []).filter((mm: any) =>
          !FEE_EXEMPT_ROLES.includes(mm.role) && !exemptedIds.has(mm.id) &&
          (paidIds.has(mm.id) || (isFeeMemberStatus(mm.membership_status) && mm.fee_status === 'exempt')));
        // Idempotent: re-closing/re-running replaces that semester's register.
        await supabase.from('semester_members').delete().eq('semester_key', semKey);
        if (registerRows.length > 0) {
          await supabase.from('semester_members').insert(registerRows.map((mm: any) => ({
            semester_key: semKey, semester_label: semLabel, member_id: mm.id,
            first_name: mm.first_name, surname: mm.surname, email: mm.email,
            division: mm.division, role: mm.role, fee_paid: paidIds.has(mm.id),
            fee_period_id: period.id,
          })));
        }
        const { count: alumniCount } = await supabase.from('alumni').select('id', { count: 'exact', head: true });
        await supabase.from('semester_snapshots').upsert({
          semester_key: semKey, semester_label: semLabel,
          members_count: registerRows.length, alumni_count: alumniCount ?? 0,
          fee_period_id: period.id,
        }, { onConflict: 'semester_key' });
      } catch (snapErr) {
        console.error('Semester snapshot failed (collection still closed):', snapErr);
      }

      // One entry, written by the audit wrapper: what was closed, and the total.
      audit.subject(period.semester_label, period.id);
      audit.note({ total });

      return json({ success: true, total });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-fees error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

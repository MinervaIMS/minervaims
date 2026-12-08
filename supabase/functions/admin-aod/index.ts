import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { allowsWithDefaults } from '../_shared/access.ts';
import { audited } from '../_shared/activity.ts';
import { readJsonObject, type LooseBody } from '../_shared/request-body.ts';

// =====================================================================
// admin-aod: Association on Display stand slots (report 9.6).
//   * A few senior users (full access / Head of Operations) create days
//     and open/close registration.
//   * Any habilitated user signs up / removes themselves, up to 24h
//     before the event day.
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

const SENIOR = ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations'];
const HOURS_24 = 24 * 60 * 60 * 1000;

Deno.serve(audited('admin-aod', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.split(' ')[1]);
    if (authError || !user) return json({ error: 'Invalid token' }, 401);

    const { data: roleRows } = await supabase.from('user_roles').select('role, division').eq('user_id', user.id);
    const roles = (roleRows || []) as { role: string; division: string | null }[];
    audit.actor(user, roles.map((r) => r.role));
    const isAdminEmail = user.email === 'as.minerva@unibocconi.it';
    // Step 124: today's list, unless the President changed this role's page (Role Permissions).
    const isSenior = isAdminEmail || allowsWithDefaults(roles.map((r) => r.role), null, ['events-on-display'], 'manage', SENIOR);
    const isStaff = isSenior || roles.some((r) => !['member', 'pending', 'candidate'].includes(r.role));
    if (!isStaff) return json({ error: 'Access denied' }, 403);

    // Unreadable still means "no fields", exactly as before; a body that is
    // JSON but not an object (`null`, a list) now means the same, instead
    // of throwing on the first property read. See _shared/request-body.ts.
    const body = ((await readJsonObject(req)) ?? {}) as LooseBody;
    const action = body.action as string;
    audit.request(action, body);

    if (action === 'list') {
      const { data: days } = await supabase.from('aod_days').select('*').order('event_date', { ascending: false });
      const { data: signups } = await supabase.from('aod_signups').select('*');
      // WHO CAME (Step 110). Each day is an event whose attendance is taken
      // in Events > Attendance; a past day is read by who attended, not by
      // how many slots were covered. Everybody reads the counts; the names
      // of those ticked present go to the roles that manage the days.
      const { data: evs } = await supabase.from('events').select('id, aod_day_id').not('aod_day_id', 'is', null);
      const dayOfEvent = new Map((evs || []).map((e: { id: string; aod_day_id: string }) => [e.id, e.aod_day_id]));
      const attendance: Record<string, { registered: number; attended: number; taken: boolean; attendees?: { user_id: string | null; name: string }[] }> = {};
      if (dayOfEvent.size) {
        const { data: regs } = await supabase.from('event_registrations')
          .select('event_id, user_id, name, attended').in('event_id', [...dayOfEvent.keys()]);
        for (const r of (regs || []) as { event_id: string; user_id: string | null; name: string | null; attended: boolean | null }[]) {
          const dayId = dayOfEvent.get(r.event_id);
          if (!dayId) continue;
          const a = attendance[dayId] ??= { registered: 0, attended: 0, taken: false, ...(isSenior ? { attendees: [] } : {}) };
          a.registered += 1;
          if (r.attended) {
            a.attended += 1;
            a.taken = true;
            a.attendees?.push({ user_id: r.user_id, name: r.name || 'Guest' });
          }
        }
      }
      return json({ days: days || [], signups: signups || [], isSenior, attendance });
    }

    // ── senior-only ──────────────────────────────────────────────────────
    if (['create-day', 'delete-day', 'set-open'].includes(action)) {
      if (!isSenior) return json({ error: 'Only senior roles can manage Association on Display days.' }, 403);
      if (action === 'create-day') {
        if (!body.event_date) return json({ error: 'A date is required' }, 400);
        const { data, error } = await supabase.from('aod_days')
          .insert({ event_date: body.event_date, registration_open: true, notes: body.notes || null, created_by: user.id }).select().single();
        if (error) throw error;
        return json({ success: true, day: data });
      }
      if (action === 'delete-day') {
        const { error } = await supabase.from('aod_days').delete().eq('id', body.day_id);
        if (error) throw error;
        return json({ success: true });
      }
      if (action === 'set-open') {
        const { error } = await supabase.from('aod_days').update({ registration_open: !!body.open }).eq('id', body.day_id);
        if (error) throw error;
        return json({ success: true });
      }
    }

    // ── signup / remove (24h rule) ───────────────────────────────────────
    if (action === 'signup' || action === 'remove-signup') {
      let dayId = body.day_id as string | undefined;
      if (action === 'remove-signup') {
        const { data: su } = await supabase.from('aod_signups').select('day_id, user_id').eq('id', body.id).maybeSingle();
        if (!su) return json({ error: 'Not found' }, 404);
        dayId = su.day_id;
        if (su.user_id !== user.id && !isSenior) return json({ error: 'You can only remove your own signup.' }, 403);
      }
      const { data: day } = await supabase.from('aod_days').select('*').eq('id', dayId).maybeSingle();
      if (!day) return json({ error: 'Day not found' }, 404);

      const eventStart = new Date(`${day.event_date}T00:00:00`).getTime();
      const within24h = Date.now() > eventStart - HOURS_24;

      if (action === 'signup') {
        if (!day.registration_open) return json({ error: 'Registration is closed for this day.' }, 403);
        // Senior roles can still register within 24h; everyone else cannot.
        if (within24h && !isSenior) return json({ error: 'Registration closes 24 hours before the event.' }, 403);
        const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
        const primary = roles.find((r) => r.division && r.division !== 'none' && r.division !== 'board');
        const { error } = await supabase.from('aod_signups').insert({
          day_id: dayId, slot_time: body.slot_time, user_id: user.id,
          member_name: profile?.full_name || user.email, division: primary?.division ?? null,
        });
        if (error) {
          if ((error as { code?: string }).code === '23505') return json({ error: 'You are already signed up for this slot.' }, 409);
          throw error;
        }
        return json({ success: true });
      }
      // remove-signup
      if (within24h && !isSenior) return json({ error: 'You can no longer change your signup (within 24 hours).' }, 403);
      const { error } = await supabase.from('aod_signups').delete().eq('id', body.id);
      if (error) throw error;
      return json({ success: true });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-aod error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

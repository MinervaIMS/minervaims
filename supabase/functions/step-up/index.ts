/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { readJsonObject, type LooseBody } from '../_shared/request-body.ts';
import { sessionOf, STEP_UP_CODE_MINUTES, STEP_UP_GRANT_MINUTES } from '../_shared/step-up.ts';

// =====================================================================
// step-up: the six-digit code that confirms a sensitive change (Step 128).
// ---------------------------------------------------------------------
// The President, the Vice President and the association account confirm
// a change of roles or Role Permissions, an invitation, the deletion of a
// user and the erasure of an application with a code sent to their own
// sign-in address; anyone else may turn the same confirmation on in My
// Profile. Once a code is confirmed, the approval lasts two hours on that
// sign-in (`step_up_grants`, read by public.step_up_ok).
//
// THE CODE: six digits, drawn by the platform's cryptographic generator,
// valid once and for ten minutes, kept only as a hash. Five wrong tries
// and that code is spent; at most five codes an hour. It is sent only to
// the account's own address, the association account's included, never
// to one typed here.
//
// Actions: status · send · verify · enable · disable
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** Tries per code, and codes per hour. */
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Two strings compared without stopping at the first difference. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Six digits, uniform: a draw above the largest multiple of a million is drawn again. */
function sixDigits(): string {
  const buf = new Uint32Array(1);
  const ceiling = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < ceiling) return String(buf[0] % 1_000_000).padStart(6, '0');
  }
}

/** The hash a code is kept as: bound to the account, peppered with a server secret. */
function codeHash(userId: string, code: string): Promise<string> {
  const pepper = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').slice(-32);
  return sha256Hex(`step-up|${userId}|${code}|${pepper}`);
}

/** An address shown as a hint, never in full: a***@example.org. */
function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '';
  return `${local.charAt(0)}***@${domain}`;
}

Deno.serve(audited('step-up', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.split(' ')[1]);
    if (authError || !user) return json({ error: 'Invalid token' }, 401);
    const { data: roleRows } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
    const roles = (roleRows || []).map((r: { role: string }) => r.role);
    audit.actor(user, roles);

    const body = ((await readJsonObject(req)) ?? {}) as LooseBody;
    const action = String(body.action || 'status');
    audit.request(action, {});
    audit.subject('their account');

    const session = sessionOf(req);
    const email = String(user.email || '').trim();

    // Is the confirmation asked of this account by its role, or did it turn it on?
    const { data: required, error: reqErr } = await supabase.rpc('step_up_required', { uid: user.id });
    if (reqErr) throw reqErr;
    const { data: optin } = await supabase.from('two_step_optins').select('user_id').eq('user_id', user.id).maybeSingle();
    const byRole = !!required && !optin;

    const approvedUntil = async (): Promise<string | null> => {
      const { data } = await supabase.from('step_up_grants').select('expires_at, session_id')
        .eq('user_id', user.id).gt('expires_at', new Date().toISOString())
        .order('expires_at', { ascending: false }).limit(10);
      const mine = (data || []).find((g: any) => !g.session_id || g.session_id === session);
      return mine ? String(mine.expires_at) : null;
    };

    /** Checks a code; on success spends it. Returns an error message or null. */
    const checkCode = async (raw: unknown): Promise<string | null> => {
      const code = String(raw ?? '').replace(/\s+/g, '');
      if (!/^\d{6}$/.test(code)) return 'Enter the six digits of the code.';
      const { data: row } = await supabase.from('step_up_codes')
        .select('id, code_hash, attempts, expires_at, used_at')
        .eq('user_id', user.id).is('used_at', null)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!row || new Date(row.expires_at).getTime() <= Date.now()) return 'This code has expired. Ask for a new one.';
      if ((row.attempts ?? 0) >= MAX_ATTEMPTS) return 'Too many wrong tries. Ask for a new code.';
      const ok = sameText(await codeHash(user.id, code), String(row.code_hash));
      if (!ok) {
        await supabase.from('step_up_codes').update({ attempts: (row.attempts ?? 0) + 1 }).eq('id', row.id);
        const left = MAX_ATTEMPTS - (row.attempts ?? 0) - 1;
        return left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.';
      }
      await supabase.from('step_up_codes').update({ used_at: new Date().toISOString() }).eq('id', row.id);
      return null;
    };

    const grant = async (): Promise<string> => {
      const until = new Date(Date.now() + STEP_UP_GRANT_MINUTES * 60_000).toISOString();
      const { error } = await supabase.from('step_up_grants').insert({ user_id: user.id, session_id: session, expires_at: until });
      if (error) throw error;
      return until;
    };

    // ── status ─────────────────────────────────────────────────────────
    if (action === 'status') {
      audit.skip();
      return json({
        required: !!required,
        by_role: byRole,
        opted_in: !!optin,
        approved_until: await approvedUntil(),
        sent_to: maskEmail(email),
      });
    }

    // ── send ───────────────────────────────────────────────────────────
    if (action === 'send') {
      if (!email) return json({ error: 'This account has no address to send a code to.' }, 400);
      const hourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
      const { count } = await supabase.from('step_up_codes').select('id', { count: 'exact', head: true })
        .eq('user_id', user.id).gt('created_at', hourAgo);
      if ((count ?? 0) >= MAX_CODES_PER_HOUR) {
        return json({ error: 'Five codes have been sent in the last hour. Please wait a little and try again.' }, 429);
      }
      const code = sixDigits();
      const expires = new Date(Date.now() + STEP_UP_CODE_MINUTES * 60_000).toISOString();
      // Any earlier code stops working: only the newest is checked.
      await supabase.from('step_up_codes').update({ used_at: new Date().toISOString() })
        .eq('user_id', user.id).is('used_at', null);
      const { error: insErr } = await supabase.from('step_up_codes')
        .insert({ user_id: user.id, code_hash: await codeHash(user.id, code), expires_at: expires });
      if (insErr) throw insErr;
      const { error: mailErr } = await supabase.rpc('enqueue_app_email', {
        p_key: 'ws_security_code', p_to: email, p_vars: { code },
      });
      if (mailErr) throw mailErr;
      return json({ sent: true, sent_to: maskEmail(email), expires_at: expires });
    }

    // ── verify ─────────────────────────────────────────────────────────
    if (action === 'verify') {
      const problem = await checkCode(body.code);
      if (problem) {
        audit.note({ outcome: 'refused' });
        return json({ error: problem, code: 'step_up_wrong' }, 400);
      }
      const until = await grant();
      return json({ approved: true, approved_until: until });
    }

    // ── enable / disable ───────────────────────────────────────────────
    // Turning the confirmation on or off asks for a code too, so a session
    // left open cannot switch it off; an account that needs it for its
    // role cannot switch it off at all.
    if (action === 'enable' || action === 'disable') {
      if (action === 'disable' && byRole) {
        return json({ error: 'Your role always confirms sensitive changes with a code.' }, 400);
      }
      const problem = await checkCode(body.code);
      if (problem) {
        audit.note({ outcome: 'refused' });
        return json({ error: problem, code: 'step_up_wrong' }, 400);
      }
      if (action === 'enable') {
        const { error } = await supabase.from('two_step_optins')
          .upsert({ user_id: user.id, enabled_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('two_step_optins').delete().eq('user_id', user.id);
        if (error) throw error;
      }
      const until = await grant();
      return json({ ok: true, opted_in: action === 'enable', approved_until: until });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (error) {
    console.error('step-up:', error);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}));

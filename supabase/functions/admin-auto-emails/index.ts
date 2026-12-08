/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { allows, allowsWithDefaults, rolesOf } from '../_shared/access.ts';
import { LEGACY_KEYS_TO_DISCONNECT, TRANSACTIONAL_TEMPLATES } from '../_shared/transactional-emails.ts';
import { SEND_WINDOW_LABELS, type SendWindow } from '../_shared/email-send-window.ts';
import { normalizeEmailLinks } from '../_shared/email-links.ts';
import { withResponsiveShell } from '../_shared/email-responsive.ts';
import { readFileField } from '../_shared/form-file.ts';
import { readJsonObject, type LooseBody } from '../_shared/request-body.ts';

// =====================================================================
// admin-auto-emails: automatic-email templates + the register of emails
// the system has sent (read from email_send_log). (report 12.6)
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
// =====================================================================
// READ AND WRITE ARE ASKED SEPARATELY, FROM THE ACCESS MATRIX.
// ---------------------------------------------------------------------
// One list used to answer both, and it was narrower than the matrix the
// navigation uses. The visible result was a subsection that opened and
// then stayed empty, which is the fault this step exists to remove. The
// widest case was the ADVISOR, granted `'*': 'view'` and present in no
// function's list anywhere, so every read-only page an advisor is
// appointed to consult refused them.
//
// `allows` answers from `_shared/access.ts`, which mirrors
// `src/lib/access/matrix.ts` exactly. The writing list is unchanged.
// =====================================================================
const RESOURCE = 'ops-auto-emails';
const MANAGE = ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations'];
const LEGACY_KEYS = new Set(LEGACY_KEYS_TO_DISCONNECT);

// Allowlist of upload types (see admin-resources): reject HTML/SVG/scripts.
const ALLOWED_MIME = new Set([
  'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv', 'application/zip',
  'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
const BLOCKED_EXT = /\.(html?|xhtml|svg|js|mjs|php|sh|exe|bat|htm)$/i;
function fileTypeAllowed(file: File): boolean {
  if (BLOCKED_EXT.test(file.name)) return false;
  return ALLOWED_MIME.has((file.type || '').toLowerCase());
}
function objectPath(fileUrlOrPath: string): string {
  const marker = '/workspace-resources/';
  const i = fileUrlOrPath.indexOf(marker);
  return i >= 0 ? fileUrlOrPath.slice(i + marker.length) : fileUrlOrPath;
}

Deno.serve(audited('admin-auto-emails', async (req, audit) => {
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
    const canManage = allowsWithDefaults(roles, user.email, ['ops-auto-emails'], 'manage', MANAGE);
    const canRead = canManage || allows(roles, user.email, RESOURCE, 'view');
    if (!canRead) return json({ error: 'Access denied' }, 403);

    // File upload (multipart) for the email layout: reuses the public bucket.
    // An upload is an edit, so it needs 'manage' and not merely 'view'.
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      if (!canManage) return json({ error: 'Your role can read the automatic emails but not change them.' }, 403);
      const form = await req.formData();
      // `readFileField` instead of a cast: a field that is not actually a file
      // now reads as no file at all, which is the refusal below rather than a
      // crash further down. See _shared/form-file.ts. A real upload is
      // unaffected.
      const file = readFileField(form, 'file');
      if (!file) return json({ error: 'No file provided' }, 400);
      if (file.size > 25 * 1024 * 1024) return json({ error: 'File must be under 25 MB.' }, 400);
      if (!fileTypeAllowed(file)) return json({ error: 'This file type is not allowed. Upload a document, spreadsheet, presentation, PDF, image, CSV or zip.' }, 400);
      if (!fileTypeAllowed(file)) return json({ error: 'This file type is not allowed. Upload a document, spreadsheet, presentation, PDF, image, CSV or zip.' }, 400);
      const safe = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const path = `auto-emails/${Date.now()}-${safe}`;
      const { data: up, error: upErr } = await supabase.storage.from('workspace-resources')
        .upload(path, await file.arrayBuffer(), { contentType: file.type || 'application/octet-stream', upsert: false });
      if (upErr) return json({ error: 'Upload failed' }, 500);
      return json({ success: true, file_url: up.path });
    }

    // Unreadable still means "no fields", exactly as before; a body that is
    // JSON but not an object (`null`, a list) now means the same, instead
    // of throwing on the first property read. See _shared/request-body.ts.
    const body = ((await readJsonObject(req)) ?? {}) as LooseBody;
    const action = body.action as string;
    audit.request(action, body);

    // Reading is not editing. `sign` is a read: it turns a stored path
    // into a link the reader can open, and reading the attached layout is
    // part of reading the template it belongs to.
    // Reading the register, a member's emails included, is for every reader (Step 110).
    if (action !== 'list' && action !== 'sign' && action !== 'member-emails' && !canManage) {
      return json({ error: 'Your role can read the automatic emails but not change them.' }, 403);
    }

    if (action === 'sync-fee-emails' || action === 'test-fee-email') {
      const feeKeys = ['ws_fee_payment_received', 'ws_membership_reminder'];
      const templates = TRANSACTIONAL_TEMPLATES.filter((t) => feeKeys.includes(t.key));
      if (action === 'sync-fee-emails') {
        for (const t of templates) {
          const { error } = await supabase.from('auto_email_templates').upsert({
            key: t.key, name: t.name, subject: t.subject,
            body: withResponsiveShell(normalizeEmailLinks(t.body)), connected: true, optout_topic: null,
          }, { onConflict: 'key' });
          if (error) throw error;
        }
        return json({ success: true, synchronized: feeKeys });
      }
      if (!feeKeys.includes(body.key)) return json({ error: 'Invalid fee template.' }, 400);
      const { error } = await supabase.rpc('enqueue_app_email', {
        p_key: body.key, p_to: 'as.minerva@unibocconi.it',
        p_vars: { first_name: 'Test recipient', semester_label: 'TEST COLLECTION', fee_amount: 'EUR 10.00',
          fee_deadline: '17 Nov 2026', payment_method: 'TEST ONLY: no payment is requested.' },
      });
      if (error) throw error;
      return json({ success: true });
    }

    if (action === 'sign') {
      const p = objectPath(String(body.file_url || ''));
      if (!p) return json({ error: 'No file' }, 400);
      // Only the attachments of the automatic emails open here.
      if (!/^auto-emails\/[A-Za-z0-9._-]+$/.test(p)) return json({ error: 'You cannot open this file.' }, 403);
      const { data, error } = await supabase.storage.from('workspace-resources').createSignedUrl(p, 60 * 60);
      if (error || !data) return json({ error: 'Could not open the file.' }, 500);
      return json({ url: data.signedUrl });
    }

    if (action === 'list') {
      const { data: templates } = await supabase.from('auto_email_templates').select('*').order('name');
      const rowsByKey = new Map((templates || []).map((template: any) => [template.key, template]));
      const codeTemplates = TRANSACTIONAL_TEMPLATES.map((template) => {
        const row = rowsByKey.get(template.key) as any | undefined;
        rowsByKey.delete(template.key);
        return {
          ...(row || {}),
          id: row?.id || `code-${template.key}`,
          key: template.key,
          name: template.name,
          // The subject as written, with its variables ("Answers received:
          // {{form_title}}"): normalising it here, with no data, emptied every
          // variable, so the stored copy lost them and every email of that
          // kind had the same subject (Step 96). The source is already in
          // the normalised form, ending in " | Minerva IMS".
          subject: template.subject,
          body: withResponsiveShell(normalizeEmailLinks(template.body)),
          description: row?.description ?? null,
          file_url: row?.file_url ?? null,
          connected: row?.connected ?? !LEGACY_KEYS.has(template.key),
          updated_at: row?.updated_at ?? new Date(0).toISOString(),
          trigger_description: row?.trigger_description ?? null,
          recipient_description: row?.recipient_description ?? null,
          schedule_description: row?.schedule_description ?? null,
        };
      });
      // Keep the database rows in sync with the code templates: the send path
      // (enqueue_app_email) reads subject/body from this table, so any drift
      // means candidates receive an older layout than the one previewed here.
      try {
        const stored = new Map((templates || []).map((t: any) => [t.key, t]));
        for (const t of codeTemplates) {
          const row = stored.get(t.key) as any | undefined;
          // A template that exists in code but has no row yet cannot be sent:
          // the send path reads subject and body from this table. Create it,
          // rather than leaving a template that previews but never posts.
          if (!row) {
            await supabase.from('auto_email_templates').insert({
              key: t.key, name: t.name, subject: t.subject, body: t.body,
              description: (t as any).description ?? null, connected: true,
            });
            continue;
          }
          if (row.subject === t.subject && row.body === t.body) continue;
          await supabase.from('auto_email_templates')
            .update({ name: t.name, subject: t.subject, body: t.body })
            .eq('key', t.key);
        }
      } catch (e) { console.error('template sync failed', e); }


      const mergedTemplates = [...codeTemplates, ...rowsByKey.values()].sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));

      // =====================================================================
      // THE REGISTER IS SEARCHED WHERE IT LIVES.
      // ---------------------------------------------------------------------
      // It used to hand back the newest two hundred rows and nothing else, so
      // the only question it could answer was "what went out recently". The
      // question people actually bring to it is about one person or one kind
      // of email - "did the invitation reach her", "how many welcome emails
      // bounced this week" - and two hundred rows is both far too many to
      // read and far too few to contain the answer.
      //
      // Filtering in the browser would have had the same ceiling: whatever
      // was not in those two hundred rows could not be found however the
      // page was searched. So the search, the filters and the paging are all
      // applied HERE, against the whole register, and the page asks for one
      // page at a time.
      //
      // The old shape is kept exactly: `log` is still an array of the same
      // rows in the same order, so nothing that reads it needs to change.
      // =====================================================================
      const limit = Math.min(Math.max(Number(body.log_limit) || 25, 1), 200);
      const offset = Math.max(Number(body.log_offset) || 0, 0);
      const statuses: string[] = Array.isArray(body.log_status) ? body.log_status.filter((x: unknown) => typeof x === 'string') : [];
      const templateKeys: string[] = Array.isArray(body.log_template) ? body.log_template.filter((x: unknown) => typeof x === 'string') : [];
      // PostgREST's `or` takes a comma-separated expression list, so a term
      // carrying a comma, a bracket or a quote would be read as syntax
      // rather than as text. Those characters are simply dropped: nobody
      // searches an email register for a bracket, and a term that alters the
      // query is not a search term.
      const search = String(body.log_search || '').replace(/[,()"\\*]/g, '').trim().slice(0, 120);

      const label = new Map<string, string>(mergedTemplates.map((t: any) => [t.key, t.name]));
      let log: any[] = [];
      let logTotal = 0;
      try {
        let q = supabase.from('email_send_log')
          .select('id, template_name, recipient_email, status, error_message, created_at', { count: 'exact' });
        if (statuses.length) q = q.in('status', statuses);
        if (templateKeys.length) q = q.in('template_name', templateKeys);
        if (body.log_from) q = q.gte('created_at', String(body.log_from));
        if (body.log_to) q = q.lte('created_at', String(body.log_to));
        if (search) q = q.or(`recipient_email.ilike.%${search}%,template_name.ilike.%${search}%`);
        const { data, count } = await q
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);
        log = (data || []).map((r: any) => ({ ...r, template_label: label.get(r.template_name) || null }));
        logTotal = count ?? log.length;
      } catch (e) { console.error('reading the email register failed', e); }
      return json({ templates: mergedTemplates, log, log_total: logTotal });
    }

    // =====================================================================
    // THE AUTOMATIC EMAILS EACH MEMBER HAS RECEIVED (Step 110; Step 115).
    // ---------------------------------------------------------------------
    // People > Members shows, beside Events, how many automatic emails a
    // member has received this semester, and which. Read here, by the roles
    // that read the Sent Emails register, from the day asked for. A message
    // is one entry however many rows its sending wrote (queued, then sent
    // or failed): it counts as received once one of them says sent.
    //
    // Step 115: asked by member (`member_ids`), the database answers in one
    // call, member_email_register(), with every address the member is known
    // by (the register, the account, event registrations, the fee
    // registers...), compared in lower case, and with no row limit. The
    // lookup by address of Step 110 (`emails`) read at most 1,000 rows per
    // 150 addresses, oldest first, so the newest emails (fees, the latest
    // events) went missing; it is kept, unchanged, for a page loaded before
    // this version.
    // =====================================================================
    if (action === 'member-emails') {
      const since = typeof body.since === 'string' && !Number.isNaN(Date.parse(body.since)) ? body.since : null;
      const { data: stored } = await supabase.from('auto_email_templates').select('key, name');
      const label = new Map<string, string>([
        ...TRANSACTIONAL_TEMPLATES.map((t) => [t.key, t.name] as [string, string]),
        ...((stored || []) as { key: string; name: string }[]).map((t) => [t.key, t.name] as [string, string]),
      ]);
      type Msg = { key: string; template: string; label: string; status: string; at: string; to?: string };
      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const memberIds: string[] = Array.isArray(body.member_ids)
        ? [...new Set((body.member_ids as unknown[]).filter((v): v is string => typeof v === 'string' && UUID.test(v)))].slice(0, 3000)
        : [];
      if (Array.isArray(body.member_ids)) {
        if (!since || !memberIds.length) return json({ members: {} });
        const { data, error } = await supabase.rpc('member_email_register', { p_member_ids: memberIds, p_since: since });
        if (error) throw error;
        const out: Record<string, { received: number; items: Msg[] }> = {};
        for (const [id, v] of Object.entries((data || {}) as Record<string, { received?: number; items?: Omit<Msg, 'label'>[] }>)) {
          const items = (v.items || []).map((m) => ({ ...m, label: label.get(m.template) || m.template }));
          out[id] = { received: Number(v.received) || 0, items };
        }
        return json({ members: out });
      }
      const wanted: string[] = Array.isArray(body.emails)
        ? [...new Set((body.emails as unknown[]).filter((e): e is string => typeof e === 'string')
          .map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@') && e.length <= 254))].slice(0, 3000)
        : [];
      if (!since || !wanted.length) return json({ emails: {} });
      const RANK: Record<string, number> = { sent: 5, bounced: 4, complained: 4, failed: 3, dlq: 3, suppressed: 2, rate_limited: 1, pending: 0 };
      const byEmail = new Map<string, Map<string, Msg>>();
      for (let i = 0; i < wanted.length; i += 150) {
        const chunk = wanted.slice(i, i + 150);
        const { data: rows, error } = await supabase.from('email_send_log')
          .select('id, message_id, template_name, recipient_email, status, created_at')
          .in('recipient_email', chunk).gte('created_at', since)
          .order('created_at', { ascending: true }).limit(10000);
        if (error) throw error;
        for (const r of (rows || []) as { id: string; message_id: string | null; template_name: string; recipient_email: string; status: string; created_at: string }[]) {
          const email = String(r.recipient_email || '').toLowerCase();
          const messages = byEmail.get(email) ?? new Map<string, Msg>();
          byEmail.set(email, messages);
          const key = r.message_id || r.id;
          const prev = messages.get(key);
          if (!prev || (RANK[r.status] ?? 0) >= (RANK[prev.status] ?? 0)) {
            messages.set(key, { key, template: r.template_name, label: label.get(r.template_name) || r.template_name, status: r.status, at: prev?.at ?? r.created_at });
          }
        }
      }
      const out: Record<string, { received: number; items: Msg[] }> = {};
      for (const [email, messages] of byEmail) {
        const items = [...messages.values()].sort((a, b) => b.at.localeCompare(a.at));
        out[email] = { received: items.filter((m) => m.status === 'sent').length, items };
      }
      return json({ emails: out });
    }

    // WHEN AN EMAIL GOES OUT (Step 119): at once, or in working hours
    // (_shared/email-send-window.ts). Changed per email, by the roles that
    // manage the automatic emails.
    if (action === 'set-send-window') {
      const key = String(body.key ?? '');
      const win = String(body.send_window ?? '');
      if (!/^[a-z0-9_]{2,80}$/.test(key) || !['immediate', 'working_hours'].includes(win)) return json({ error: 'Unknown email or window.' }, 400);
      const { data: row, error } = await supabase.from('auto_email_templates')
        .update({ send_window: win, updated_by: user.id }).eq('key', key).select('name').maybeSingle();
      if (error) throw error;
      if (!row) return json({ error: 'This email has no stored copy yet. Reload the page.' }, 404);
      audit.subject(row.name, null);
      audit.note({ send_window: SEND_WINDOW_LABELS[win as SendWindow] });
      return json({ success: true });
    }

    // A TEST OF THE TWO REPORT EMAILS (Step 119), to the Society's mailbox
    // and at once, whatever the hour (enqueue_app_email_now).
    if (action === 'test-report-emails') {
      const sample = {
        first_name: 'Test recipient', report_title: 'TEST: Sample Equity Research Report',
        report_url: 'https://minervaims.org/archive', division_name: 'Equity Research', cover_by: 'TEST ONLY',
      };
      for (const key of ['ws_report_media_coverage', 'ws_report_upload_thanks']) {
        const { error } = await supabase.rpc('enqueue_app_email_now', { p_key: key, p_to: 'as.minerva@unibocconi.it', p_vars: sample });
        if (error) throw error;
      }
      audit.subject('the report emails', null);
      return json({ success: true });
    }

    if (action === 'save-template') {
      const t = body.template || {};
      if (!t.id) return json({ error: 'Missing template id' }, 400);
      const patch: Record<string, unknown> = { subject: t.subject ?? '', body: t.body ?? '', description: t.description ?? null, updated_by: user.id };
      if ('file_url' in t) patch.file_url = t.file_url ?? null;
      if ('name' in t && t.name) patch.name = t.name;
      const { error } = await supabase.from('auto_email_templates').update(patch).eq('id', t.id);
      if (error) throw error;
      return json({ success: true });
    }

    // Add a new custom template. It starts as "not connected" (red) until it
    // is wired into an automated flow.
    if (action === 'create-template') {
      const t = body.template || {};
      const name = (t.name as string || '').trim();
      if (!name) return json({ error: 'A title is required' }, 400);
      const key = `custom_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}_${Math.random().toString(36).slice(2, 6)}`;
      const { data, error } = await supabase.from('auto_email_templates').insert({
        key, name, description: t.description ?? null, file_url: t.file_url ?? null,
        subject: t.subject ?? '', body: t.body ?? '', connected: false, updated_by: user.id,
      }).select().single();
      if (error) throw error;
      return json({ success: true, template: data });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-auto-emails error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

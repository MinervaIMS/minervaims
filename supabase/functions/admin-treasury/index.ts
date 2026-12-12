/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { allows, allowsWithDefaults, rolesOf } from '../_shared/access.ts';
import { readJsonObject, type LooseBody } from '../_shared/request-body.ts';
import { readAll } from '../_shared/read-all.ts';

// =====================================================================
// admin-treasury: append-only cash-flow register (report 12.2).
// No deletes or edits: mistakes are corrected with a new entry.
//
// RECEIPTS (Step 119). An entry can carry its receipt, a PDF of at most
// 10 MB kept in the private `treasury-receipts` bucket:
//   receipt-upload-url  a one-time link to put the PDF in the bucket
//                       (prepares an upload; the attach records it)
//   receipt-attach      the file, checked to be a real PDF, becomes the
//                       entry's receipt (a receipt attached by mistake is
//                       replaced the same way; the earlier file is kept)
//   receipt-url         a link to read it, valid for five minutes
// Attaching is for the roles that record entries; reading is for every
// role that reads the register. The amounts never change.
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
// WHO MAY READ, AND WHO MAY WRITE, ARE TWO DIFFERENT QUESTIONS.
// ---------------------------------------------------------------------
// One list used to answer both, and `list` was gated on it. The Head of
// Division is not on that list, so every attempt to READ the register
// came back 403; the workspace caught the error, showed a toast and left
// the table empty. The page loaded, the figures did not - which is
// exactly the fault reported: an empty Treasury for a role that is
// supposed to see it.
//
// The client matrix has always said what the answer should be:
// `ops-treasury` is 'view' for the two research Heads and 'manage' for
// the Board and Operations. These two lists now say the same thing, so
// the interface and the server cannot disagree.
//
// READ is deliberately wider than MANAGE: consulting the association's
// cash position is part of leading a research area. Recording a movement
// is not - that belongs to the Board and to Operations, and the register
// is append-only for them too.
//
// READ now comes from the matrix rather than from a list written here,
// because the list was still short by one: the ADVISOR is granted 'view'
// on everything and appeared in no array anywhere, so the register opened
// empty for the one role appointed to look at it and change nothing.
// MANAGE stays a list, because it is narrower than the matrix on purpose
// and says so - see `treasury_readonly` in SPECIAL_RULES.
// =====================================================================
const RESOURCE = 'ops-treasury';
const RECEIPTS = 'treasury-receipts';
const RECEIPT_MAX = 10 * 1024 * 1024;
const RECEIPT_PATH = /^receipts\/[0-9a-f-]{36}\.pdf$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A file name kept to plain characters, for the register and the download. */
const plainFileName = (v: unknown) => String(v ?? '').replace(/[^\p{L}\p{N} ._()-]+/gu, '').trim().slice(0, 200) || 'receipt.pdf';
const MANAGE = ['admin', 'president', 'vice_president', 'head_of_operations'];

const EntrySchema = z.object({
  amount: z.number().positive('Amount must be greater than zero'),
  flow: z.enum(['in', 'out']),
  description: z.string().min(1).max(500),
  source: z.string().max(300).nullable().optional(),
  execution_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

function academicSemester(d: Date): string {
  const m = d.getMonth() + 1; const y = d.getFullYear();
  return m >= 9 || m === 1 ? `Sep-Jan ${m === 1 ? y - 1 : y}` : `Feb-Aug ${y}`;
}

Deno.serve(audited('admin-treasury', async (req, audit) => {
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
    const isOwner = user.email === 'as.minerva@unibocconi.it';
    const canRead = allows(roles, user.email, RESOURCE, 'view');
    // Step 124: today's list, unless the President changed this role's page (Role Permissions).
    const canManage = isOwner || allowsWithDefaults(roles, null, ['ops-treasury'], 'manage', MANAGE);
    // Treasury holds financial data: it is never open to any signed-in user.
    // Reading requires a role on READ; recording requires one on MANAGE.
    if (!canRead) return json({ error: 'Access denied' }, 403);

    // Unreadable still means "no fields", exactly as before; a body that is
    // JSON but not an object (`null`, a list) now means the same, instead
    // of throwing on the first property read. See _shared/request-body.ts.
    const body = ((await readJsonObject(req)) ?? {}) as LooseBody;
    const action = body.action as string;
    audit.request(action, body);

    if (action === 'list') {
      // Step 129: the whole register, a thousand entries at a time.
      const { data, error } = await readAll((from, to) => supabase.from('treasury_entries').select('*').order('execution_date', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to));
      if (error) throw error;
      return json({ entries: data || [] });
    }

    if (action === 'add') {
      // Reading the register is not permission to add to it.
      if (!canManage) return json({ error: 'Recording an entry is reserved for the Board and Operations.' }, 403);
      const parsed = EntrySchema.safeParse(body.entry);
      if (!parsed.success) return json({ error: 'Validation failed', details: parsed.error.format() }, 400);
      const e = parsed.data;
      const signed = e.flow === 'out' ? -Math.abs(e.amount) : Math.abs(e.amount);
      const { data, error } = await supabase.from('treasury_entries').insert({
        amount: signed, flow: e.flow, description: e.description, source: (e.source ?? '').trim() || 'manual',
        execution_date: e.execution_date, academic_semester: academicSemester(new Date(e.execution_date)),
        is_auto: false, locked: false, created_by: user.id,
      }).select().single();
      if (error) throw error;
      return json({ success: true, entry: data });
    }

    if (action === 'receipt-upload-url') {
      if (!canManage) return json({ error: 'Attaching a receipt is reserved for the Board and Operations.' }, 403);
      const path = `receipts/${crypto.randomUUID()}.pdf`;
      const { data, error } = await supabase.storage.from(RECEIPTS).createSignedUploadUrl(path);
      if (error || !data) throw error ?? new Error('No upload link');
      return json({ bucket: RECEIPTS, path, token: data.token });
    }

    if (action === 'receipt-attach') {
      if (!canManage) return json({ error: 'Attaching a receipt is reserved for the Board and Operations.' }, 403);
      const id = String(body.entry_id ?? '');
      const path = String(body.path ?? '');
      if (!UUID.test(id) || !RECEIPT_PATH.test(path)) return json({ error: 'Unknown entry or file.' }, 400);
      const { data: entry, error: readErr } = await supabase.from('treasury_entries')
        .select('id, description, receipt_path').eq('id', id).maybeSingle();
      if (readErr) throw readErr;
      if (!entry) return json({ error: 'This entry no longer exists. Reload the page.' }, 404);
      // The file itself decides: present, small enough, and a real PDF
      // (every PDF starts with "%PDF-"), whatever the browser called it.
      const { data: blob, error: dlErr } = await supabase.storage.from(RECEIPTS).download(path);
      if (dlErr || !blob) return json({ error: 'The receipt did not upload. Please try again.' }, 400);
      const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
      const isPdf = String.fromCharCode(...head) === '%PDF-';
      if (!isPdf || blob.size > RECEIPT_MAX || blob.size === 0) {
        await supabase.storage.from(RECEIPTS).remove([path]);
        return json({ error: blob.size > RECEIPT_MAX ? 'A receipt must be under 10 MB.' : 'A receipt must be a PDF.' }, 400);
      }
      const name = plainFileName(body.name);
      const { data: updated, error: upErr } = await supabase.from('treasury_entries').update({
        receipt_path: path, receipt_name: name, receipt_added_at: new Date().toISOString(), receipt_added_by: user.id,
      }).eq('id', id).select().single();
      if (upErr) throw upErr;
      audit.subject(entry.description, id);
      audit.note({ receipt: name, replaced: !!entry.receipt_path });
      return json({ success: true, entry: updated });
    }

    if (action === 'receipt-url') {
      const id = String(body.entry_id ?? '');
      if (!UUID.test(id)) return json({ error: 'Unknown entry.' }, 400);
      const { data: entry, error } = await supabase.from('treasury_entries')
        .select('receipt_path, receipt_name').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!entry?.receipt_path) return json({ error: 'This entry has no receipt.' }, 404);
      const { data: signed, error: signErr } = await supabase.storage.from(RECEIPTS).createSignedUrl(entry.receipt_path, 5 * 60);
      if (signErr || !signed) throw signErr ?? new Error('No link');
      return json({ url: signed.signedUrl });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-treasury error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

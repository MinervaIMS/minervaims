/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { allows, rolesOf } from '../_shared/access.ts';
import { readJsonObject, type LooseBody } from '../_shared/request-body.ts';

// =====================================================================
// admin-partnerships: Website > Partnerships (Step 105; Step 114).
// ---------------------------------------------------------------------
// The partners shown on /partnerships, of two kinds (Step 114): partner
// companies, whose services support the members (with, if they give one,
// a discount code that only members read, in My Profile > Membership),
// and student associations the Society collaborates with, each with the
// joint reports and events produced together. The Board adds each partner
// (kind, name, what the agreement covers, link, logo), orders them, hides
// or publishes them, and removes them.
//
//   list              everything, drafts included, with each company's
//                     code and each association's reports and events,
//                     and the published reports and website events to
//                     choose from (anybody who can open the subsection;
//                     visitors read public_partnerships(), members
//                     member_benefits())
//   save              create or change one partner; a field not sent is
//                     left as it is (the kind, the code, the links)
//   reorder           the order within the page
//   delete            remove one partner, with its code and its links
//   logo-upload-url   a one-time link to put a logo in partner-logos
//
// Reading and writing are answered by the access matrix, resource
// 'website-partnerships' (src/lib/access/matrix.ts, mirrored in
// _shared/access.ts). Every change is recorded by `audited`.
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

const RESOURCE = 'website-partnerships';
const BUCKET = 'partner-logos';
const LOGO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

const httpUrl = z.string().trim().max(500).regex(/^https?:\/\/[^\s]+$/i, 'A link must start with http:// or https://');
const PartnerSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'A name is required').max(160),
  summary: z.string().trim().max(600).nullable().optional(),
  url: httpUrl.nullable().optional().or(z.literal('').transform(() => null)),
  logo_url: httpUrl.nullable().optional().or(z.literal('').transform(() => null)),
  published: z.boolean().optional(),
  // Step 114. Each is left as it is when it is not sent.
  category: z.enum(['company', 'association']).optional(),
  benefit: z.object({
    code: z.string().trim().max(80, 'A code is at most 80 characters').nullable().optional(),
    details: z.string().trim().max(400, 'The instructions are at most 400 characters').nullable().optional(),
  }).nullable().optional(),
  links: z.object({
    reports: z.array(z.string().uuid()).max(40).default([]),
    events: z.array(z.string().uuid()).max(40).default([]),
  }).optional(),
});

/** What can be linked to an association: published reports, and the events the website shows. */
async function linkable(supabase: any) {
  const [reports, events] = await Promise.all([
    supabase.from('archive_files').select('id, title, date')
      .eq('status', 'published').is('deleted_at', null).not('slug', 'is', null)
      .order('date', { ascending: false }).limit(400),
    supabase.from('events').select('id, title, date')
      .eq('show_on_website', true).neq('event_type', 'alumni_call').eq('date_tbc', false)
      .order('date', { ascending: false }).limit(400),
  ]);
  if (reports.error) throw reports.error;
  if (events.error) throw events.error;
  return { reports: reports.data || [], events: events.data || [] };
}

Deno.serve(audited('admin-partnerships', async (req, audit) => {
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
    const canManage = allows(roles, user.email, RESOURCE, 'manage');
    const canRead = canManage || allows(roles, user.email, RESOURCE, 'view');
    if (!canRead) return json({ error: 'Access denied' }, 403);

    const body = ((await readJsonObject(req)) ?? {}) as LooseBody;
    const action = typeof body.action === 'string' ? body.action : '';
    audit.request(action, body);

    if (action !== 'list' && !canManage) {
      return json({ error: 'Your role can read the partnerships but not change them.' }, 403);
    }

    if (action === 'list') {
      const { data, error } = await supabase.from('partnerships').select('*')
        .order('display_order', { ascending: true }).order('name', { ascending: true });
      if (error) throw error;
      const [{ data: benefits, error: bErr }, { data: links, error: lErr }, choices] = await Promise.all([
        supabase.from('partnership_benefits').select('partner_id, code, details'),
        supabase.from('partnership_links').select('partner_id, kind, target_id, position').order('position', { ascending: true }),
        linkable(supabase),
      ]);
      if (bErr) throw bErr;
      if (lErr) throw lErr;
      const rows = (data || []).map((p: any) => {
        const b = (benefits || []).find((x: any) => x.partner_id === p.id);
        const mine = (links || []).filter((l: any) => l.partner_id === p.id);
        return {
          ...p,
          category: p.category ?? 'company',
          benefit: b ? { code: b.code, details: b.details } : null,
          links: {
            reports: mine.filter((l: any) => l.kind === 'report').map((l: any) => l.target_id),
            events: mine.filter((l: any) => l.kind === 'event').map((l: any) => l.target_id),
          },
        };
      });
      return json({ partnerships: rows, choices });
    }

    if (action === 'save') {
      const parsed = PartnerSchema.safeParse(body.partner);
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        return json({ error: first?.message || 'Check the fields and try again.' }, 400);
      }
      const p = parsed.data;
      const payload: Record<string, unknown> = {
        name: p.name, summary: p.summary || null,
        url: p.url || null, logo_url: p.logo_url || null, published: p.published ?? true,
      };
      if (p.category) payload.category = p.category;

      // The joint reports and events must be ones the website shows.
      if (p.links) {
        const choices = await linkable(supabase);
        const reportIds = new Set(choices.reports.map((r: any) => r.id));
        const eventIds = new Set(choices.events.map((e: any) => e.id));
        if (p.links.reports.some((id) => !reportIds.has(id))) return json({ error: 'A joint report must be a published report of the archive.' }, 400);
        if (p.links.events.some((id) => !eventIds.has(id))) return json({ error: 'A joint event must be one the website shows.' }, 400);
      }

      let id = p.id ?? null;
      if (id) {
        const { data, error } = await supabase.from('partnerships').update(payload).eq('id', id).select('id').maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: 'This partner no longer exists.' }, 404);
      } else {
        const { data: last } = await supabase.from('partnerships').select('display_order')
          .order('display_order', { ascending: false }).limit(1).maybeSingle();
        const { data, error } = await supabase.from('partnerships')
          .insert({ category: 'company', ...payload, display_order: (last?.display_order ?? 0) + 1, created_by: user.id }).select('id').single();
        if (error) throw error;
        id = data.id as string;
      }

      // The members' code: kept, replaced, or cleared when both fields are empty.
      if (p.benefit !== undefined) {
        const code = p.benefit?.code?.trim() || null;
        const details = p.benefit?.details?.trim() || null;
        if (!code && !details) {
          const { error } = await supabase.from('partnership_benefits').delete().eq('partner_id', id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('partnership_benefits')
            .upsert({ partner_id: id, code, details, updated_by: user.id, updated_at: new Date().toISOString() }, { onConflict: 'partner_id' });
          if (error) throw error;
        }
      }

      // The joint reports and events, in the order chosen.
      if (p.links) {
        const { error: delErr } = await supabase.from('partnership_links').delete().eq('partner_id', id);
        if (delErr) throw delErr;
        const rows = [
          ...[...new Set(p.links.reports)].map((target_id, i) => ({ partner_id: id, kind: 'report', target_id, position: i })),
          ...[...new Set(p.links.events)].map((target_id, i) => ({ partner_id: id, kind: 'event', target_id, position: i })),
        ];
        if (rows.length) {
          const { error } = await supabase.from('partnership_links').insert(rows);
          if (error) throw error;
        }
      }

      audit.subject(p.name, id);
      return json({ success: true, id });
    }

    if (action === 'reorder') {
      const ids = Array.isArray(body.ids) ? (body.ids as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
      for (let i = 0; i < ids.length; i++) {
        const { error } = await supabase.from('partnerships').update({ display_order: i + 1 }).eq('id', ids[i]);
        if (error) throw error;
      }
      return json({ success: true });
    }

    if (action === 'delete') {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!id) return json({ error: 'Which partner?' }, 400);
      const { data: row } = await supabase.from('partnerships').select('id, name').eq('id', id).maybeSingle();
      if (!row) return json({ success: true });
      const { error } = await supabase.from('partnerships').delete().eq('id', id);
      if (error) throw error;
      audit.subject(row.name, row.id);
      return json({ success: true });
    }

    if (action === 'logo-upload-url') {
      const type = typeof body.content_type === 'string' ? body.content_type : '';
      const ext = LOGO_TYPES[type];
      if (!ext) return json({ error: 'A logo must be a PNG, JPEG, WebP or SVG image.' }, 400);
      const path = `${crypto.randomUUID()}.${ext}`;
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error || !data) throw error ?? new Error('No upload link');
      const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      return json({ bucket: BUCKET, path, token: data.token, public_url: publicUrl });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-partnerships error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

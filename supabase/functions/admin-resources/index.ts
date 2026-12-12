import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { readFileField } from '../_shared/form-file.ts';
import { readJsonObject, type LooseBody } from '../_shared/request-body.ts';
import { allows } from '../_shared/access.ts';
import { actorName } from '../_shared/display-name.ts';

// =====================================================================
// admin-resources — reusable file / link / note store (workspace_resources).
// Powers Reports → Templates & Code Repos now, and is reused by SMM and
// External Relations. Each item carries a category and a division.
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SourceSchema = z.object({
  kind: z.enum(['text', 'link', 'file', 'phone', 'email']),
  value: z.string().min(1).max(10000),
  label: z.string().max(300).nullable().optional(),
  // The file's size in bytes, recorded by the library at upload so it can
  // say "2.4 MB" beside the name. Optional: older files have none.
  size: z.number().int().nonnegative().max(1024 * 1024 * 1024).nullable().optional(),
});

const ResourceSchema = z.object({
  id: z.string().uuid().optional(),
  category: z.string().min(1).max(60),
  division: z.enum(['equity', 'investment', 'macro', 'portfolio', 'quant', 'media', 'operations', 'board', 'none']),
  title: z.string().min(1).max(200).trim(),
  description: z.string().max(2000).nullable().optional(),
  // The ceiling is the sum of the per-kind caps below, so a legitimate item
  // that fills every kind is never rejected by the array length before the
  // per-kind rule has had a chance to speak.
  sources: z.array(SourceSchema).min(1).max(24),
  is_favourite: z.boolean().optional(),
});

const MAX_FAVOURITES = 5;

// THE SAME TABLE THE CLIENT HOLDS in src/lib/resources-api.ts. Files rose
// from 5 to 8; telephone numbers and email addresses are capped at 3, which
// is what a contact realistically needs and low enough that the list stays
// readable inside a card.
const KIND_LIMITS: Record<string, number> = {
  text: 5, link: 5, file: 8, phone: 3, email: 3,
};

// Derive the legacy single columns (kept for backward compatibility) and a
// representative `type` from the multi-source array.
function deriveLegacy(sources: { kind: string; value: string }[]) {
  const first = (k: string) => sources.find((s) => s.kind === k)?.value ?? null;
  const body = first('text');
  const link_url = first('link');
  const file_url = first('file');
  // The legacy `type` column predates phone and email and its consumers only
  // understand the original vocabulary, so anything outside it is recorded as
  // 'other' rather than writing a value the client cannot type.
  const single = sources[0]?.kind ?? 'text';
  const type = (sources.length > 1 && new Set(sources.map((s) => s.kind)).size > 1)
    || !['text', 'link', 'file'].includes(single)
    ? 'other'
    : single;
  return { body, link_url, file_url, type };
}

// Roles that can manage resources across all divisions/categories.
const MANAGE_ALL = ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_media', 'head_of_operations'];
// Senior analysts manage their division's templates in the matrix and were
// missing here, so every save of theirs was refused as out of scope.
const SCOPED = ['head_of_division', 'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'media_analyst', 'operations_analyst'];

// =====================================================================
// WHICH LIBRARY IS WHICH SUBSECTION.
// ---------------------------------------------------------------------
// Every write used to be allowed to any staff member for a "General"
// item, whatever the library: the check was the division, never the
// subsection. The workspace hid the buttons from roles that only read a
// library, but the function itself did not ask. Writes now ask the access
// matrix for the subsection the library belongs to, exactly as the
// navigation does, so a role that reads Instagram cannot write to it by
// calling the function directly. Nobody who can manage a library in the
// workspace loses anything.
// =====================================================================
const CATEGORY_RESOURCE: Record<string, string> = {
  reports_templates: 'reports-templates',
  smm_instagram: 'smm-ig',
  smm_linkedin: 'smm-li',
  smm_graphics: 'smm-graphics',
  smm_other: 'smm-other',
  external_relations: 'ops-external',
  operations_statuto: 'ops-docs',
};

const DIV_LABELS: Record<string, string> = {
  equity: 'Equity Research', investment: 'Investment Research', macro: 'Macro Research',
  portfolio: 'Portfolio Management', quant: 'Quantitative Research', media: 'Media & Communication', operations: 'Operations',
};
const ROLE_BASE: Record<string, string> = {
  president: 'President', vice_president: 'Vice President', head_of_asset_management: 'Head of Asset Management',
  head_of_media: 'Head of Media & Communication', head_of_operations: 'Head of Operations',
  portfolio_manager: 'Portfolio Manager', team_leader: 'Team Leader / Senior Analyst', analyst: 'Analyst',
  media_analyst: 'Media & Communication Analyst', operations_analyst: 'Operations Analyst', advisor: 'Advisor',
  member: 'Member', admin: 'Admin',
};
const ROLE_RANK: Record<string, number> = {
  president: 1, vice_president: 2, admin: 2, head_of_asset_management: 3, head_of_division: 4,
  head_of_media: 5, head_of_operations: 6, portfolio_manager: 7, team_leader: 8, analyst: 9,
  media_analyst: 10, operations_analyst: 10, advisor: 11, member: 95,
};
function roleLabel(role: string, division: string | null): string {
  const div = division && division !== 'none' && division !== 'board' ? division : null;
  if (role === 'head_of_division' && div && DIV_LABELS[div]) return `Head of ${DIV_LABELS[div]}`;
  if ((role === 'analyst' || role === 'team_leader' || role === 'portfolio_manager') && div && DIV_LABELS[div]) {
    const suffix = role === 'analyst' ? 'Analyst' : role === 'team_leader' ? 'Team Leader' : 'Portfolio Manager';
    return `${DIV_LABELS[div]} ${suffix}`;
  }
  return ROLE_BASE[role] || role;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

// Allowlist of upload types. HTML/SVG/scripts are rejected because they would
// execute in the browser if the object URL were ever opened.
const ALLOWED_MIME = new Set([
  'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv', 'application/zip',
  'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  // Short clips for the social libraries (reels, stories). Still within the
  // 25 MB ceiling, and never executed by a browser.
  'video/mp4', 'video/quicktime', 'video/webm',
]);
const BLOCKED_EXT = /\.(html?|xhtml|svg|js|mjs|php|sh|exe|bat|htm)$/i;
function fileTypeAllowed(file: File): boolean {
  if (BLOCKED_EXT.test(file.name)) return false;
  // Empty type is allowed only for clearly-safe extensions handled above.
  return ALLOWED_MIME.has((file.type || '').toLowerCase());
}

// The bucket is private: extract the object path from either a stored path or
// a legacy public URL, so it can be turned into a short-lived signed URL.
function objectPath(fileUrlOrPath: string): string {
  const marker = '/workspace-resources/';
  const i = fileUrlOrPath.indexOf(marker);
  return i >= 0 ? fileUrlOrPath.slice(i + marker.length) : fileUrlOrPath;
}

Deno.serve(audited('admin-resources', async (req, audit) => {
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
    const canAll = isAdminEmail || roles.some((r) => MANAGE_ALL.includes(r.role));
    const scopedDivisions = roles.filter((r) => SCOPED.includes(r.role))
      .map((r) => r.division || (r.role === 'portfolio_manager' ? 'portfolio' : r.role === 'media_analyst' ? 'media' : r.role === 'operations_analyst' ? 'operations' : null))
      .filter((d): d is string => !!d && d !== 'none' && d !== 'board');
    const isStaff = canAll || scopedDivisions.length > 0 || roles.some((r) => !['member', 'pending', 'candidate'].includes(r.role));
    if (!isStaff) return json({ error: 'Access denied' }, 403);

    const roleNames = roles.map((r) => r.role);
    /** May this person write to the library `category` belongs to? */
    const managesCategory = (category: string | null | undefined): boolean => {
      const resource = category ? CATEGORY_RESOURCE[category] : undefined;
      // A category no subsection owns is left to the division rule it
      // always had, so nothing that exists today stops working.
      if (!resource) return true;
      return allows(roleNames, user.email, resource, 'manage');
    };

    // Step 128: the register's name first (_shared/display-name.ts).
    const authorName = await actorName(supabase, user);
    // The uploader's role at the time of upload, shown next to their name.
    const primary = [...roles].sort((a, b) => (ROLE_RANK[a.role] ?? 99) - (ROLE_RANK[b.role] ?? 99))[0];
    const authorRole = primary ? roleLabel(primary.role, primary.division) : null;

    // Photo/file upload (multipart) to the public workspace-resources bucket.
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      // `readFileField` instead of a cast: a field that is not actually a file
      // now reads as no file at all, which is the refusal below rather than a
      // crash further down. See _shared/form-file.ts. A real upload is
      // unaffected.
      const file = readFileField(form, 'file');
      if (!file) return json({ error: 'No file provided' }, 400);
      // Only somebody who can add to at least one library may store a file.
      if (!Object.values(CATEGORY_RESOURCE).some((res) => allows(roleNames, user.email, res, 'manage'))) {
        return json({ error: 'You cannot add files to this library.' }, 403);
      }
      if (file.size > 25 * 1024 * 1024) return json({ error: 'File must be under 25 MB.' }, 400);
      if (!fileTypeAllowed(file)) return json({ error: 'This file type is not allowed. Upload a document, spreadsheet, presentation, PDF, image, CSV or zip.' }, 400);
      const safe = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const path = `${Date.now()}-${safe}`;
      const { data: up, error: upErr } = await supabase.storage.from('workspace-resources')
        .upload(path, await file.arrayBuffer(), { contentType: file.type || 'application/octet-stream', upsert: false });
      if (upErr) return json({ error: 'Upload failed' }, 500);
      // Store the object path (the bucket is private; files are opened via a
      // signed URL from the 'sign' action).
      return json({ success: true, file_url: up.path });
    }

    // Unreadable still means "no fields", exactly as before; a body that is
    // JSON but not an object (`null`, a list) now means the same, instead
    // of throwing on the first property read. See _shared/request-body.ts.
    const body = ((await readJsonObject(req)) ?? {}) as LooseBody;
    const action = body.action as string;
    audit.request(action, body);

    // Return a short-lived signed URL for a stored file (private bucket).
    if (action === 'sign') {
      const p = objectPath(String(body.file_url || ''));
      if (!p) return json({ error: 'No file' }, 400);
      // Step 106: a file of External Relations or Statute & Documents opens
      // only for the roles the matrix lets open that library. The database
      // answers (public.ws_resource_file_open), from the same lists the read
      // policies use; every other file opens as before. If the question
      // cannot be asked (the migration is not in yet), nothing changes.
      const { data: open, error: openErr } = await supabase.rpc('ws_resource_file_open', { uid: user.id, p_path: p });
      if (!openErr && open === false) return json({ error: 'You cannot open this file.' }, 403);
      const { data, error } = await supabase.storage.from('workspace-resources').createSignedUrl(p, 60);
      if (error || !data) return json({ error: 'Could not open the file.' }, 500);
      return json({ url: data.signedUrl });
    }

    const inScope = (division: string) => canAll || division === 'none' || scopedDivisions.includes(division);

    if (action === 'delete') {
      const id = body.id as string;
      const { data: existing } = await supabase.from('workspace_resources').select('division, category').eq('id', id).maybeSingle();
      if (!existing) return json({ error: 'Not found' }, 404);
      if (!inScope(existing.division)) return json({ error: 'Out of scope' }, 403);
      if (existing && !managesCategory(existing.category)) return json({ error: 'You can only read this library.' }, 403);
      const { error } = await supabase.from('workspace_resources').delete().eq('id', id);
      if (error) throw error;
      return json({ success: true });
    }

    // Toggle a favourite (star). At most five favourites per category.
    if (action === 'favourite') {
      const id = body.id as string;
      const want = !!body.is_favourite;
      const { data: existing } = await supabase.from('workspace_resources').select('division, category').eq('id', id).maybeSingle();
      if (!existing) return json({ error: 'Not found' }, 404);
      if (!inScope(existing.division)) return json({ error: 'Out of scope' }, 403);
      if (!managesCategory(existing.category)) return json({ error: 'You can only read this library.' }, 403);
      if (want) {
        const { count } = await supabase.from('workspace_resources')
          .select('id', { count: 'exact', head: true })
          .eq('category', existing.category).eq('is_favourite', true).neq('id', id);
        if ((count ?? 0) >= MAX_FAVOURITES) return json({ error: `You can pin at most ${MAX_FAVOURITES} favourites in this section.` }, 409);
      }
      const { error } = await supabase.from('workspace_resources').update({ is_favourite: want }).eq('id', id);
      if (error) throw error;
      return json({ success: true });
    }

    const parsed = ResourceSchema.safeParse(body.resource);
    if (!parsed.success) return json({ error: 'Validation failed', details: parsed.error.format() }, 400);
    const r = parsed.data;
    if (!inScope(r.division)) return json({ error: 'You can only manage resources in your division' }, 403);
    if (!managesCategory(r.category)) return json({ error: 'You can only read this library.' }, 403);
    if (r.id) {
      // An edit may not move an item out of a library its author cannot write to.
      const { data: before } = await supabase.from('workspace_resources').select('category, division').eq('id', r.id).maybeSingle();
      if (!before) return json({ error: 'Not found' }, 404);
      if (!managesCategory(before.category) || !inScope(before.division)) return json({ error: 'You can only read this library.' }, 403);
    }

    // Enforce the per-kind caps and the minimum-one-source rule server-side.
    const counts: Record<string, number> = {};
    for (const s of r.sources) counts[s.kind] = (counts[s.kind] ?? 0) + 1;
    if (r.sources.length < 1) return json({ error: 'Add at least one text, link, file, telephone number or email address.' }, 400);
    for (const [kind, limit] of Object.entries(KIND_LIMITS)) {
      if ((counts[kind] ?? 0) > limit) {
        const noun = kind === 'phone' ? 'telephone numbers'
          : kind === 'email' ? 'email addresses' : `${kind}s`;
        return json({ error: `At most ${limit} ${noun} per item.` }, 400);
      }
    }
    // The description is optional. It was required, which made adding ten
    // pictures ten descriptions; the library now leads with the title, the
    // type and the preview, and a note is added where it helps.

    // Enforce the five-favourite cap when creating/updating a starred item.
    if (r.is_favourite) {
      const { count } = await supabase.from('workspace_resources')
        .select('id', { count: 'exact', head: true })
        .eq('category', r.category).eq('is_favourite', true).neq('id', r.id ?? '00000000-0000-0000-0000-000000000000');
      if ((count ?? 0) >= MAX_FAVOURITES) return json({ error: `You can pin at most ${MAX_FAVOURITES} favourites in this section.` }, 409);
    }

    const legacy = deriveLegacy(r.sources);
    const payload = {
      category: r.category, division: r.division, type: legacy.type, title: r.title,
      description: r.description && r.description.trim() ? r.description.trim() : null,
      sources: r.sources,
      file_url: legacy.file_url, link_url: legacy.link_url, body: legacy.body,
      is_favourite: r.is_favourite ?? false,
    };

    if (action === 'create') {
      const { data, error } = await supabase.from('workspace_resources')
        .insert({ ...payload, author_id: user.id, author_name: authorName, author_role: authorRole }).select().single();
      if (error) throw error;
      return json({ success: true, resource: data });
    }
    if (action === 'update') {
      if (!r.id) return json({ error: 'Missing id' }, 400);
      const { data, error } = await supabase.from('workspace_resources').update(payload).eq('id', r.id).select().single();
      if (error) throw error;
      return json({ success: true, resource: data });
    }
    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-resources error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { allowsWithDefaults } from '../_shared/access.ts';
import { audited } from '../_shared/activity.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { readFileField } from '../_shared/form-file.ts';
import { readJsonObject, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { stepUpNeeded, stepUpResponse } from '../_shared/step-up.ts';
import { roleLabel, securityNotice } from '../_shared/security-notice.ts';
import { actorName } from '../_shared/display-name.ts';

// Raster images only — SVG is XML and can carry executable script content.
const ALLOWED_IMAGE_TYPES = ['image/png','image/jpeg','image/jpg','image/gif','image/webp'];

// =====================================================================
// admin-members — CRUD for the canonical roster (public.members).
// Writes go ONLY to public.members; the members -> team_members
// projection trigger keeps the public website in sync automatically.
// Follows the same auth / validation / rate-limit pattern as admin-team.
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DIVISIONS = ['equity', 'investment', 'macro', 'portfolio', 'quant', 'media', 'operations', 'board', 'none'] as const;

// Roles that can be assigned through this endpoint. admin / candidate /
// pending are deliberately excluded (managed elsewhere).
const ASSIGNABLE_ROLES = [
  'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
  'team_leader', 'senior_analyst', 'portfolio_manager', 'analyst', 'head_of_media',
  'media_analyst', 'operations_analyst', 'head_of_operations', 'alumni', 'member',
] as const;
// Step 128: the advisor role is merged into the alumni role; a row with
// the alumni role always carries the status Alumni.

// ── Role ⇄ division pairing rules (mirror of src/lib/roles.ts) ─────────
// Board and advisor roles carry NO division; department roles are pinned;
// core-division roles must name one of the five research divisions.
const CORE_DIVISIONS = ['equity', 'investment', 'macro', 'portfolio', 'quant'];
// Roles outside the membership fee. Kept in step with
// src/lib/membership-fee.ts and with admin-fees.
const FEE_EXEMPT_ROLES = ['advisor', 'silent_advisor'];
const FIXED_DIVISION: Record<string, string> = {
  portfolio_manager: 'portfolio', head_of_media: 'media', media_analyst: 'media', head_of_operations: 'operations', operations_analyst: 'operations',
};
function divisionOptionsFor(role: string): string[] {
  if (FIXED_DIVISION[role]) return [FIXED_DIVISION[role]];
  if (role === 'team_leader') return CORE_DIVISIONS.filter((d) => d !== 'portfolio');
  if (role === 'head_of_division' || role === 'senior_analyst' || role === 'analyst') return [...CORE_DIVISIONS];
  return []; // president, vice_president, head_of_asset_management, advisor, alumni, member
}
/** Returns the division to store for (role, requested), or an error string. */
// The sub-units each division may have. Kept in step with
// src/lib/division-teams.ts and with the members_team_check constraint.
const DIVISION_TEAMS: Record<string, string[]> = {
  portfolio: ['long-short', 'multi-asset', 'dps', 'pir'],
  investment: ['equities', 'fixed-income', 'fx-commodities'],
};

/**
 * A team is only meaningful inside the division that has it.
 *
 * Silently dropping a team that does not belong to the division is right
 * rather than strict: a member moved from Investment Research to Macro
 * keeps neither their old desk nor an error message they cannot act on.
 */
function resolveTeam(division: string, requested: string | null | undefined): string | null {
  if (!requested) return null;
  return (DIVISION_TEAMS[division] ?? []).includes(requested) ? requested : null;
}

function resolveRoleDivision(role: string, requested: string | null | undefined): { division: string; error?: string } {
  const options = divisionOptionsFor(role);
  if (options.length === 0) return { division: 'none' };
  if (options.length === 1) return { division: options[0] };
  if (!requested || !options.includes(requested)) {
    return { division: 'none', error: `The role "${role}" requires one of these divisions: ${options.join(', ')}.` };
  }
  return { division: requested };
}

const MemberSchema = z.object({
  id: z.string().uuid().optional(),
  first_name: z.string().min(1, 'First name is required').max(100).trim(),
  surname: z.string().min(1, 'Surname is required').max(100).trim(),
  email: z.string().email('Invalid email').max(255).nullable().optional().or(z.literal('')),
  phone: z.string().max(40).nullable().optional().or(z.literal('')),
  photo_url: z.string().max(500).nullable().optional()
    .refine((v) => !v || v.startsWith('http://') || v.startsWith('https://'), 'Photo URL must be a valid URL'),
  linkedin_url: z.string().max(500).nullable().optional()
    .refine((v) => !v || v.startsWith('http://') || v.startsWith('https://'), 'LinkedIn URL must be a valid URL'),
  division: z.enum(DIVISIONS),
  // The sub-unit within the division: a fund for Portfolio Management, a
  // desk for Investment Research. Validated against the division below,
  // and again by a CHECK constraint on the table, because this value
  // reaches the public website through the projection trigger.
  team: z.string().max(40).nullable().optional(),
  role: z.enum(ASSIGNABLE_ROLES),
  membership_status: z.enum(['active', 'on_exchange', 'one_semester_pause', 'alumni', 'expelled']).optional(),
  account_status: z.enum(['approved', 'pending', 'to_redeem']).optional(),
  fee_status: z.enum(['paid', 'unpaid', 'exempt']).optional(),
  is_public: z.boolean().optional(),
});

const DeleteSchema = z.object({ id: z.string().uuid('Valid member ID is required') });
const MoveToAlumniSchema = z.object({
  id: z.string().uuid('Valid member ID is required'),
  graduation_year: z.number().int().min(1990).max(2100),
  // OPTIONAL FOR EVERYBODY, NOT ONLY FOR ADVISORS. A member leaves at a
  // fixed moment, the end of their term, and very often has not started
  // anywhere yet or has not said where. See the handler below.
  company: z.string().max(200).trim().nullable().optional(),
  city: z.string().max(120).nullable().optional(),
  job_area: z.string().max(200).nullable().optional(),
  /**
   * Keep the person's member row, as an alumnus (Step 128: the advisor
   * role is the alumni role; 'advisor' is still read from an older page).
   * Without it the row is removed and the account keeps the alumni role.
   */
  keep_role: z.enum(['advisor', 'alumni']).optional(),
});
const ActionSchema = z.enum(['create', 'update', 'delete', 'move-to-alumni', 'upload-photo']);

// ── Role seniority ranking (mirror of src/lib/roles.ts) ────────────────
// The hierarchy is the backbone of every authorisation decision here:
// a caller may only manage people who rank strictly BELOW them, and may
// only assign roles that rank strictly below their own. Nobody can touch
// their own roster record through this endpoint (member-profile is the
// only self-service surface, and it edits phone/photo alone).
const ROLE_RANK: Record<string, number> = {
  admin: 0, president: 1, vice_president: 2, head_of_asset_management: 3,
  head_of_division: 4, head_of_equity: 4, head_of_investment: 4, head_of_macro: 4,
  head_of_portfolio: 4, head_of_quant: 4, head_of_media: 5, head_of_operations: 6,
  portfolio_manager: 7, team_leader: 8, senior_analyst: 9, analyst: 10,
  media_analyst: 11, operations_analyst: 11, advisor: 12, silent_advisor: 12,
  alumni: 90, member: 95, candidate: 98, pending: 99,
};
const rankOf = (role: string | null | undefined): number => ROLE_RANK[role ?? ''] ?? 99;

const ADMIN_EMAIL = 'as.minerva@unibocconi.it';

const rateLimits = new Map<string, { count: number; resetTime: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const limit = rateLimits.get(ip);
  if (!limit || now > limit.resetTime) {
    rateLimits.set(ip, { count: 1, resetTime: now + 60000 });
    return true;
  }
  if (limit.count >= 30) return false;
  limit.count++;
  return true;
}



function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(audited('admin-members', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const clientIp = req.headers.get('x-forwarded-for') || 'unknown';
    if (!checkRateLimit(clientIp)) return json({ error: 'Rate limit exceeded' }, 429);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const token = authHeader.split(' ')[1];

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return json({ error: 'Invalid token' }, 401);

    // ── Authorisation ─────────────────────────────────────────────────
    // ONLY the roles the access matrix grants 'manage' on People > Members
    // may write here: the association account (admin), the President, the
    // Vice President and the Head of Operations (who maintains the register
    // per statute). Everyone else is read-only, exactly as the matrix and
    // the Settings > Role Permissions table state.
    const MANAGER_ROLES = ['admin', 'president', 'vice_president', 'head_of_operations'];
    const isAdminEmail = user.email === ADMIN_EMAIL;

    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role, division')
      .eq('user_id', user.id);

    const roleNames: string[] = (userRoles || []).map((r: any) => r.role);
    audit.actor(user, roleNames);
    // Step 124: today's list, unless the President changed this role's page (Role Permissions).
    const isManager = isAdminEmail || allowsWithDefaults(roleNames, null, ['people-members'], 'manage', MANAGER_ROLES);
    if (!isManager) {
      return json({ error: 'Access denied - insufficient permissions for member management' }, 403);
    }

    // The caller's seniority: the STRONGEST of their roles decides what they
    // may do (admin email counts as rank 0, above everyone).
    const callerRank = isAdminEmail ? 0 : Math.min(...roleNames.map(rankOf), 99);
    const primaryRole = roleNames[0] || 'member';

    // ROLE AUTHORITY: only the association account (admin) and the President
    // may assign, change or remove anyone's role, anywhere in the workspace.
    // Other managers (Vice President, Head of Operations) may maintain the
    // register's data (contacts, membership, visibility) but never roles.
    const isRoleAuthority = isAdminEmail || roleNames.includes('admin') || roleNames.includes('president');
    const ROLE_AUTHORITY_ERROR = 'Only the President and the association account can assign or change roles.';

    // Hierarchy guards, applied to every mutating action:
    //  - never your own record (no self promotion, demotion or deletion);
    //  - never a peer's or a senior's record;
    //  - never assign a role at or above your own rank;
    //  - never the association account's record.
    const guardTarget = (target: { user_id?: string | null; email?: string | null; role?: string | null } | null | undefined): string | null => {
      if (!target) return null;
      if (target.email && target.email === ADMIN_EMAIL) {
        return 'The association account cannot be managed from here.';
      }
      if ((target.user_id && target.user_id === user.id) || (target.email && target.email === user.email)) {
        return 'You cannot change your own record: roles are assigned by a more senior role. Use My Profile for your phone number and photo.';
      }
      if (target.role != null && rankOf(target.role) <= callerRank) {
        return 'You can only manage members whose role ranks below your own.';
      }
      return null;
    };
    const guardAssignedRole = (role: string | null | undefined): string | null => {
      if (role == null) return null;
      if (role === 'admin') return 'The admin role belongs to the association account only and cannot be granted.';
      if (rankOf(role) <= callerRank) {
        return 'You can only assign roles that rank below your own.';
      }
      return null;
    };

    // ── Photo upload (multipart) — reuses the existing team-photos bucket ──
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      audit.request('upload-photo', {});
      audit.subject('Member photo', null);
      const formData = await req.formData();
      // `readFileField` instead of a cast: a field that is not actually a file
      // now reads as no file at all, which is the refusal below rather than a
      // crash further down. See _shared/form-file.ts. A real upload is
      // unaffected.
      const file = readFileField(formData, 'file');
      if (!file) return json({ error: 'No file provided' }, 400);
      if (!ALLOWED_IMAGE_TYPES.includes((file.type || '').toLowerCase())) return json({ error: 'Only PNG, JPEG, GIF or WEBP images are allowed.' }, 400);
      if (file.size > 5 * 1024 * 1024) return json({ error: 'Image size must be less than 5MB' }, 400);

      const fileExt = file.name.split('.').pop() || 'jpg';
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
      const arrayBuffer = await file.arrayBuffer();
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('team-photos')
        .upload(fileName, arrayBuffer, { contentType: file.type, cacheControl: '3600', upsert: false });
      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        return json({ error: 'Failed to upload photo to storage' }, 500);
      }
      const { data: urlData } = supabase.storage.from('team-photos').getPublicUrl(uploadData.path);
      return json({ success: true, photo_url: urlData.publicUrl, path: uploadData.path });
    }

    // A body that is not a JSON object is refused as such (400), rather
    // than failing on the first property read from it and reaching the
    // catch-all as a 500. See _shared/request-body.ts.
    const parsedBody = await readJsonObject(req);
    if (!parsedBody) return json({ error: UNREADABLE_BODY }, 400);
    const body = parsedBody as LooseBody;
    const actionResult = ActionSchema.safeParse(body.action);
    if (!actionResult.success) return json({ error: 'Invalid action' }, 400);
    const action = actionResult.data;
    audit.request(action, body);

    // Step 128: a change of role asks for the six-digit code (two-step
    // confirmation, _shared/step-up.ts), and is told in the next security
    // summary. Asked only of the roles that may make the change.
    const needCode = async (): Promise<boolean> => isRoleAuthority && await stepUpNeeded(supabase, user.id, req);
    const notice = async (text: string) => securityNotice(supabase, 'role',
      { id: user.id, name: await actorName(supabase, user) }, `People, Members: ${text}`);
    const roleText = (role: string | null | undefined, division?: string | null) =>
      `${roleLabel(role)}${division && division !== 'none' && division !== 'board' ? ` (${division})` : ''}`;

    if (action === 'delete') {
      // Removing someone from the register removes their role: President/admin only.
      if (!isRoleAuthority) return json({ error: ROLE_AUTHORITY_ERROR }, 403);
      const parsed = DeleteSchema.safeParse(body.member);
      if (!parsed.success) return json({ error: 'Validation failed', details: parsed.error.format() }, 400);

      const { data: existing } = await supabase
        .from('members').select('first_name, surname, division, role, user_id, email').eq('id', parsed.data.id).single();
      const guardError = guardTarget(existing);
      if (guardError) return json({ error: guardError }, 403);
      if (await needCode()) return stepUpResponse(corsHeaders);

      const { error } = await supabase.from('members').delete().eq('id', parsed.data.id);
      if (error) throw error;
      audit.subject(existing ? `${existing.first_name} ${existing.surname}` : null, parsed.data.id);
      if (existing) await notice(`${existing.first_name} ${existing.surname} removed from the register (was ${roleText(existing.role, existing.division)})`);
      return json({ success: true });
    }

    // ── Move a member into the alumni directory ─────────────────────────
    // The public alumni row carries no contact data; phone/email are kept in
    // the staff-only alumni_contacts table. The person can optionally stay in
    // the workspace as an advisor (public) or silent advisor instead of being
    // removed: every advisor is, by definition, a registered alumnus.
    if (action === 'move-to-alumni') {
      // Moving to alumni (optionally appointing advisor) changes the person's
      // role: President/admin only.
      if (!isRoleAuthority) return json({ error: ROLE_AUTHORITY_ERROR }, 403);
      const parsed = MoveToAlumniSchema.safeParse(body);
      if (!parsed.success) return json({ error: 'Validation failed', details: parsed.error.format() }, 400);
      const keepRole = parsed.data.keep_role ?? null;
      const company = parsed.data.company?.trim() || null;
      // ═══════════════════════════════════════════════════════════════
      // NO COMPANY IS REQUIRED HERE, FOR ANYBODY.
      // ---------------------------------------------------------------
      // This used to refuse the move unless a current company was given,
      // except when appointing an advisor. That got the dependency
      // backwards. A member leaves at a fixed moment, the end of their
      // term, and very often has not started anywhere yet or has not
      // told anybody where. Requiring it meant the person recording the
      // departure either guessed, typed a placeholder that then lived in
      // the directory as though it were true, or postponed the move and
      // left a former member sitting in the active roster.
      //
      // What actually identifies an alumnus is the surname and the
      // graduation year, and both are known on the day. The company, the
      // city and the job area are added later, from the Alumni page,
      // when there is something true to write. `alumni.company` is
      // nullable in the schema and every reader already handles a blank.
      //
      // The dialog was changed to say so ("Current company (optional)",
      // "Leave empty if not known yet") and this check was not, so the
      // form invited an empty field and the server then refused it.
      // ═══════════════════════════════════════════════════════════════
      const { data: member } = await supabase.from('members')
        .select('user_id, first_name, surname, division, role, phone, email, linkedin_url').eq('id', parsed.data.id).single();
      if (!member) return json({ error: 'Member not found' }, 404);
      const guardError = guardTarget(member);
      if (guardError) return json({ error: guardError }, 403);
      if (await needCode()) return stepUpResponse(corsHeaders);

      const { data: alum, error: alumErr } = await supabase.from('alumni').insert({
        name: member.first_name, surname: member.surname,
        graduation_year: parsed.data.graduation_year, company,
        city: parsed.data.city || null, job_area: parsed.data.job_area || null,
        linkedin_url: member.linkedin_url || null,
      }).select('id').single();
      if (alumErr) throw alumErr;

      // Retain the contact details privately.
      if (member.phone || member.email) {
        await supabase.from('alumni_contacts').insert({ alumni_id: alum.id, phone: member.phone || null, email: member.email || null });
      }

      if (keepRole) {
        // The advisor starts hidden from the public website; the visibility
        // switch on their profile can show them later. Workspace access
        // follows automatically (sync_member_access trigger).
        //
        // `fee_status: 'exempt'` is part of the appointment, not decoration:
        // an advisor is outside the membership fee, and leaving the record
        // saying 'unpaid' describes them as a member in arrears.
        // Step 128: kept as an alumnus, never an active member.
        const { error } = await supabase.from('members')
          .update({ role: 'alumni', membership_status: 'alumni', division: 'none', is_public: false })
          .eq('id', parsed.data.id);
        if (error) throw error;

        // THE FEE ROW THEY NO LONGER OWE. Somebody appointed advisor part
        // way through a semester was given a row when that collection
        // opened, and nothing took it away: they stayed in the count of
        // people expected to pay while disappearing from the list of
        // people shown, which is how a collection ends up with a total
        // nobody can reconcile. Only UNPAID rows in OPEN collections go.
        // A payment already made is money in the association's account and
        // is never deleted here; Treasury still receives it when the
        // collection closes.
        try {
          const { data: openPeriods } = await supabase.from('fee_periods').select('id').eq('closed', false);
          const periodIds = (openPeriods || []).map((p: { id: string }) => p.id);
          if (periodIds.length) {
            await supabase.from('membership_fees').delete()
              .in('period_id', periodIds).eq('member_id', parsed.data.id).eq('paid', false);
          }
        } catch (feeErr) {
          // The appointment itself has already succeeded and must not be
          // reported as a failure because of this tidy-up.
          console.error('Could not clear the advisor\'s open fee rows:', feeErr);
        }
      } else {
        // Deleting the roster row leaves the linked account with the minimal
        // 'alumni' access (sync_member_access trigger).
        const { error } = await supabase.from('members').delete().eq('id', parsed.data.id);
        if (error) throw error;
      }

      audit.subject(`${member.first_name} ${member.surname}`, parsed.data.id);
      audit.note({ kept_as: keepRole ? 'alumni' : 'removed_from_roster', company: company ?? undefined });
      await notice(`${member.first_name} ${member.surname}, ${roleText(member.role, member.division)} to Alumni`);
      return json({ success: true, alumni_id: alum.id });
    }

    const parsed = MemberSchema.safeParse(body.member);
    if (!parsed.success) return json({ error: 'Validation failed', details: parsed.error.format() }, 400);
    const m = parsed.data;

    // Enforce the role ⇄ division pairing (the same rules as Settings → Users):
    // board and advisor roles carry no division, department roles are pinned,
    // core-division roles must name a research division.
    const resolved = resolveRoleDivision(m.role, m.division);
    if (resolved.error) return json({ error: resolved.error }, 400);
    const division = resolved.division;

    // The assigned role must rank strictly below the caller's own role.
    const assignError = guardAssignedRole(m.role);
    if (assignError) return json({ error: assignError }, 403);

    const isExpelled = m.membership_status === 'expelled';
    const payload = {
      first_name: m.first_name,
      surname: m.surname,
      email: m.email || null,
      phone: m.phone || null,
      photo_url: m.photo_url || null,
      linkedin_url: m.linkedin_url || null,
      division,
      team: resolveTeam(division, m.team),
      role: m.role,
      // Step 128: a row with the alumni role is never an active member.
      membership_status: m.role === 'alumni' ? 'alumni' : (m.membership_status || 'active'),
      account_status: m.account_status || 'to_redeem',
      // An advisor is outside the membership fee, so their fee status is a
      // property of the role rather than something a form can get wrong.
      // "Add advisor" used to save them as 'unpaid', which reads as a
      // member who owes money.
      fee_status: FEE_EXEMPT_ROLES.includes(m.role) ? 'exempt' : (m.fee_status || 'unpaid'),
      is_public: isExpelled || m.role === 'alumni' ? false : (m.is_public ?? true),
      // Expulsion: schedule permanent deletion one month out.
      deletion_scheduled_at: isExpelled ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : null,
    };

    if (action === 'create') {
      // Creating a register entry grants its role: President/admin only.
      if (!isRoleAuthority) return json({ error: ROLE_AUTHORITY_ERROR }, 403);
      // A manager cannot create a roster record carrying their own email or
      // the association's (that would be an indirect self/role grant).
      if (payload.email && (payload.email === user.email || payload.email === ADMIN_EMAIL)) {
        return json({ error: 'You cannot create a roster record with this email address.' }, 403);
      }
      // A new entry starts unpaid (or exempt by role); payments are recorded
      // only from Membership Fees.
      payload.fee_status = FEE_EXEMPT_ROLES.includes(m.role) ? 'exempt' : 'unpaid';
      if (await needCode()) return stepUpResponse(corsHeaders);
      const { data, error } = await supabase.from('members').insert(payload).select().single();
      if (error) throw error;
      audit.subject(`${m.first_name} ${m.surname}`, data.id);
      audit.note({ division, role: m.role });
      await notice(`${m.first_name} ${m.surname} added as ${roleText(m.role, division)}`);
      return json({ success: true, member: data });
    }

    if (action === 'update') {
      if (!m.id) return json({ error: 'Member ID is required for update' }, 400);

      // The CURRENT row decides whether the caller may touch it at all:
      // never their own record, never a peer or senior, never the
      // association account.
      const { data: existing } = await supabase
        .from('members').select('division, role, user_id, email, membership_status').eq('id', m.id).single();
      if (!existing) return json({ error: 'Member not found' }, 404);
      const guardError = guardTarget(existing);
      if (guardError) return json({ error: guardError }, 403);

      // Changing the ROLE (or its division) is reserved for President/admin;
      // other managers may only maintain the person's data.
      const roleChanged = existing.role !== m.role || (existing.division ?? 'none') !== division;
      if (roleChanged && !isRoleAuthority) {
        return json({ error: ROLE_AUTHORITY_ERROR }, 403);
      }
      // Changing the membership status (expulsion included) is reserved for
      // President/admin as well.
      const statusChanged = (existing.membership_status ?? 'active') !== payload.membership_status;
      if (statusChanged && !isRoleAuthority) {
        return json({ error: ROLE_AUTHORITY_ERROR }, 403);
      }
      if ((roleChanged || statusChanged) && await needCode()) return stepUpResponse(corsHeaders);

      const { data, error } = await supabase.from('members').update(payload).eq('id', m.id).select().single();
      if (error) throw error;
      // Workspace access follows the roster automatically: the
      // sync_member_access database trigger mirrors the role and division
      // onto user_roles for linked accounts, and expulsion removes access
      // immediately (the account itself is deleted after one month by the
      // cleanup_expelled_members() cron).
      audit.subject(`${m.first_name} ${m.surname}`, data.id);
      audit.note({ division, role: m.role });
      if (isExpelled) audit.verb('status_change');
      if (roleChanged) {
        await notice(`${m.first_name} ${m.surname}, ${roleText(existing.role, existing.division)} to ${roleText(m.role, division)}`);
      } else if (statusChanged && (isExpelled || payload.membership_status === 'alumni')) {
        await notice(`${m.first_name} ${m.surname}, status ${existing.membership_status ?? 'active'} to ${payload.membership_status}`);
      }
      return json({ success: true, member: data });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-members error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));

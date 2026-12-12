import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { allows } from '../_shared/access.ts';
import { readJsonObject, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { stepUpNeeded, stepUpResponse } from '../_shared/step-up.ts';
import { roleLabel, securityNotice } from '../_shared/security-notice.ts';
import { actorName } from '../_shared/display-name.ts';
import { readAll } from '../_shared/read-all.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(audited('admin-users', async (req, audit) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    // Create admin client for user deletion
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Get the JWT from the Authorization header to verify the user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.log('No authorization header provided');
      return new Response(
        JSON.stringify({ error: 'No authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify the user making the request
    const token = authHeader.replace('Bearer ', '');
    const { data: { user: requestingUser }, error: userError } = await supabaseAdmin.auth.getUser(token);

    if (userError || !requestingUser) {
      console.log('Invalid token or user not found:', userError);
      return new Response(
        JSON.stringify({ error: 'Invalid authorization token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // =================================================================
    // WHO MAY READ THE LIST, AND WHO MAY CHANGE IT.
    // -----------------------------------------------------------------
    // The page used to build its own list straight from `profiles` and
    // `user_roles`. Both are behind row-level security whose SELECT
    // policy is `is_admin()`, which means the two roles `admin` and
    // `president` and nobody else. The matrix grants the VICE PRESIDENT
    // 'view' on Settings > Users, so a Vice President saw the subsection
    // in the navigation, opened it, and RLS returned zero rows - with no
    // error, because a policy does not refuse a query, it simply filters
    // it to nothing. An empty table that looks like a working table.
    //
    // The list is therefore built HERE instead, where the service role
    // can read both tables and this function can apply the matrix's
    // answer rather than the policy's. Nothing is widened at the
    // database level: `profiles` stays closed to everybody it was closed
    // to, and the only way to the list is this check.
    //
    // Writing is untouched and stays where it was: only `admin` and
    // `president` may set a role or delete a user, which is narrower
    // than the matrix on purpose.
    // =================================================================
    const isAdminEmail = requestingUser.email === 'as.minerva@unibocconi.it';

    const { data: roleRows } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', requestingUser.id);

    const callerRoles = (roleRows || []).map((r: { role: string }) => r.role);
    audit.actor(requestingUser, callerRoles);
    const isAdmin = isAdminEmail || callerRoles.some((r) => r === 'admin' || r === 'president');
    const canReadUsers = isAdmin || allows(callerRoles, requestingUser.email, 'settings-users', 'view');

    // A body that is not a JSON object is refused as such (400), rather
    // than failing on the first property read from it and reaching the
    // catch-all as a 500. See _shared/request-body.ts.
    const parsedBody = await readJsonObject(req);
    if (!parsedBody) return new Response(JSON.stringify({ error: UNREADABLE_BODY }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const body = parsedBody as LooseBody;
    const { action, userId } = body;
    audit.request(action, body);
    console.log('Action:', action, 'User ID:', userId);

    if (action === 'list') {
      if (!canReadUsers) {
        console.log('User may not read the register:', requestingUser.id);
        return new Response(
          JSON.stringify({ error: 'Your role does not include Settings > Users.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const [{ data: profiles, error: pErr }, { data: allRoles, error: rErr }, { data: apps }, { data: memberRows }] = await Promise.all([
        // Step 129: every account, a thousand at a time (read-all.ts): one
        // recruiting round alone opens hundreds of accounts.
        readAll((from, to) => supabaseAdmin.from('profiles').select('id, email, full_name, created_at').order('created_at', { ascending: false }).order('id').range(from, to)),
        readAll((from, to) => supabaseAdmin.from('user_roles').select('id, user_id, role, division').order('id').range(from, to)),
        readAll((from, to) => supabaseAdmin.from('applications').select('user_id').order('id').range(from, to)),
        // Step 127: each account's member record, for the photo, the phone
        // and the membership status beside it (the readers of this page
        // are the Board, who read the whole record in People > Members).
        readAll((from, to) => supabaseAdmin.from('members').select('id, user_id, email, photo_url, phone, membership_status, linkedin_url').order('id').range(from, to)),
      ]);
      if (pErr) throw pErr;
      if (rErr) throw rErr;
      return new Response(
        JSON.stringify({
          profiles: profiles || [],
          roles: allRoles || [],
          applicantIds: (apps || []).map((a: { user_id: string }) => a.user_id),
          members: memberRows || [],
          canManage: isAdmin,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!isAdmin) {
      console.log('User is not admin:', requestingUser.id);
      return new Response(
        JSON.stringify({ error: 'Unauthorized: Admin access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Step 128: a change of role and a deletion ask for the six-digit code
    // sent by email, once every two hours on the same sign-in
    // (_shared/step-up.ts).
    if (['set-role', 'delete', 'delete-pending'].includes(String(action))
      && await stepUpNeeded(supabaseAdmin, requestingUser.id, req)) {
      return stepUpResponse(corsHeaders);
    }

    // Legacy division-baked head roles map to (head_of_division, division).
    const LEGACY_HEADS: Record<string, string> = {
      head_of_equity: 'equity', head_of_investment: 'investment', head_of_macro: 'macro',
      head_of_portfolio: 'portfolio', head_of_quant: 'quant',
    };
    // ONE identity system: assigning a role here writes the person's MEMBER
    // PROFILE (the single source of truth); workspace access mirrors it via a
    // database trigger. 'admin' is reserved for the association account;
    // 'alumni' is reached only through the leave flow.
    //
    // ADVISOR IS ASSIGNABLE HERE. It used to be refused, on the grounds that
    // every advisor is a registered alumnus and the registration happens in
    // People > Members. That reasoning describes the association's practice
    // correctly, but nothing in the data depends on it: there is no foreign
    // key, no join and no query anywhere that requires an advisor to have an
    // alumni row. So the refusal did not protect an invariant, it simply
    // meant the role could not be granted from the page whose whole purpose
    // is granting roles - and, worse, that an existing advisor opened here
    // could only be moved OFF the role, never back onto it.
    //
    // People > Members remains the fuller route, because it registers the
    // person in the alumni directory in the same step. This page grants the
    // role, and says so.
    // Step 128: the advisor role is merged into the alumni role (the
    // President's decision). Alumni is granted here in its place: the
    // member row, where there is one, becomes an alumnus's (role and
    // status Alumni) and stays out of People > Members, the fees and every
    // member count; an account with no member row gets the role alone.
    const ASSIGNABLE_ROLES = [
      'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
      'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media',
      'media_analyst', 'operations_analyst', 'head_of_operations', 'alumni', 'member',
      ...Object.keys(LEGACY_HEADS),
    ];
    // Roles outside the membership fee. Kept in step with
    // src/lib/membership-fee.ts, admin-fees and admin-members.
    const FEE_EXEMPT_ROLES = ['advisor', 'silent_advisor'];
    const DIVISION_ROLES = ['head_of_division', 'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst'];
    const PUBLIC_ROLES = new Set([
      'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
      'team_leader', 'senior_analyst', 'portfolio_manager', 'analyst', 'head_of_media',
      'media_analyst', 'operations_analyst', 'head_of_operations',
    ]);

    if (action === 'set-role') {
      const { role: rawRole, division: rawDivision } = body as { role?: string; division?: string | null };
      if (!userId || !rawRole) {
        return new Response(JSON.stringify({ error: 'User ID and role are required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // Nobody changes their OWN role, the President included: a role is
      // always assigned by someone else, so it can never be self-granted.
      if (userId === requestingUser.id) {
        return new Response(JSON.stringify({ error: 'You cannot change your own role. Another President or the association account must do it.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (rawRole === 'admin') {
        return new Response(JSON.stringify({ error: 'The admin role belongs to the association account only and cannot be granted.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (!ASSIGNABLE_ROLES.includes(rawRole)) {
        return new Response(JSON.stringify({ error: `Invalid role: ${rawRole}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // The association account keeps its account-level admin role; its role
      // is never edited from here.
      {
        const { data: targetProfile } = await supabaseAdmin.from('profiles').select('email').eq('id', userId).maybeSingle();
        if (targetProfile?.email === 'as.minerva@unibocconi.it') {
          return new Response(JSON.stringify({ error: 'The association account cannot be assigned a roster role.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
      }
      // Normalise legacy heads to (head_of_division, division).
      let role = rawRole;
      let division = rawDivision || null;
      if (LEGACY_HEADS[rawRole]) { role = 'head_of_division'; division = division || LEGACY_HEADS[rawRole]; }
      // Role ⇄ division pairing rules (mirror of src/lib/roles.ts): board and
      // advisor roles carry no division, department roles are pinned, and
      // core-division roles must name one of the five research divisions.
      const CORE = ['equity', 'investment', 'macro', 'portfolio', 'quant'];
      const FIXED: Record<string, string> = {
        portfolio_manager: 'portfolio', head_of_media: 'media', media_analyst: 'media', head_of_operations: 'operations', operations_analyst: 'operations',
      };
      let div: string | null = null;
      if (FIXED[role]) {
        div = FIXED[role];
      } else if (DIVISION_ROLES.includes(role)) {
        const options = role === 'team_leader' ? CORE.filter((d) => d !== 'portfolio') : CORE;
        if (role === 'team_leader' && division === 'portfolio') {
          return new Response(JSON.stringify({ error: "Portfolio Management's team leader is the Portfolio Manager role: pick that instead." }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        if (!division || !options.includes(division)) {
          return new Response(JSON.stringify({ error: `The role "${role}" requires one of these divisions: ${options.join(', ')}.` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        div = division;
      }

      // Guard: never allow the LAST President/Admin to be demoted away.
      const { data: leaders } = await supabaseAdmin
        .from('user_roles').select('user_id, role').in('role', ['admin', 'president']);
      const leaderIds = new Set((leaders || []).map((r: { user_id: string }) => r.user_id));
      const targetIsLeader = leaderIds.has(userId);
      const demotingLeader = targetIsLeader && role !== 'admin' && role !== 'president';
      if (demotingLeader && leaderIds.size <= 1) {
        return new Response(JSON.stringify({ error: 'Cannot remove the last President/Admin. Assign another one first.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Write THE record: the member profile. Workspace access (user_roles)
      // is mirrored from it by the sync_member_access database trigger, so
      // this one write updates People > Members, this page and the person's
      // permissions in a single, drift-proof step.
      //
      // Finding THE record, in order:
      //   1. the roster row already linked to this account (user_id);
      //   2. otherwise, the roster row carrying this account's email but
      //      not yet linked: it gets LINKED here (this is the same person;
      //      creating a new row instead is exactly what used to fork
      //      People > Members and Settings > Users into two records);
      //   3. only if neither exists, a new roster row is created.
      // The database additionally enforces one row per account and one row
      // per email with unique indexes, so a duplicate can never be written.
      const { data: targetProfile } = await supabaseAdmin
        .from('profiles').select('full_name, email').eq('id', userId).maybeSingle();

      let memberRow: { id: string; role: string | null; fee_status: string | null } | null = null;
      {
        const { data } = await supabaseAdmin
          .from('members').select('id, role, fee_status').eq('user_id', userId).maybeSingle();
        memberRow = data ?? null;
      }
      if (!memberRow && targetProfile?.email) {
        const { data } = await supabaseAdmin
          .from('members').select('id, role, fee_status')
          .is('user_id', null)
          .ilike('email', targetProfile.email)
          .limit(1).maybeSingle();
        memberRow = data ?? null;
      }

      // =================================================================
      // CROSSING THE MEMBERSHIP-FEE BOUNDARY, in either direction.
      // -----------------------------------------------------------------
      // This page and People > Members write the SAME record, so they must
      // reach the same conclusions about it. People > Members already
      // handles the fee consequences of an advisor appointment; without the
      // matching handling here, granting advisor from this page would leave
      // the person marked 'unpaid' - the description of a member in arrears
      // on somebody who owes nothing - and leave the fee row they were given
      // when the collection opened.
      //
      // Only the CROSSING changes anything. A member whose fee the board
      // waived keeps that waiver through an ordinary role change, because
      // the exemption is theirs rather than their role's; it is reset only
      // when they leave an exempt role, at which point they are back in the
      // paying membership.
      // =================================================================
      const wasExempt = FEE_EXEMPT_ROLES.includes(memberRow?.role ?? '');
      const isExempt = FEE_EXEMPT_ROLES.includes(role);
      const feeStatusChange: Record<string, string> = isExempt && !wasExempt
        ? { fee_status: 'exempt' }
        : (!isExempt && wasExempt ? { fee_status: 'unpaid' } : {});

      // =================================================================
      // AND THE PUBLIC WEBSITE, which is the same crossing seen from the
      // other side, and where leaving it out lost people.
      // -----------------------------------------------------------------
      // Appointing an advisor sets `is_public` to false, because an advisor
      // starts hidden until somebody decides to show them. Nothing set it
      // back. So president -> advisor -> president left `is_public` false,
      // the projection trigger requires it to publish anybody, and the
      // person simply disappeared from the public Members page while the
      // workspace showed them correctly as President. The role was right
      // everywhere; the visibility switch had been turned off by a step
      // nobody could see and turned on again by nothing.
      //
      // Restoring it is a CROSSING, not a blanket rule. Leaving an advisory
      // role for a role the website lists restores the default for that
      // role, because the `false` was written by the appointment rather
      // than chosen by anybody. Every other role change leaves the switch
      // exactly where it is, so a member deliberately hidden in
      // People > Members stays hidden.
      // =================================================================
      const publicChange: Record<string, boolean> = isExempt && !wasExempt
        ? { is_public: false }
        : (!isExempt && wasExempt ? { is_public: PUBLIC_ROLES.has(role) } : {});

      // The role before the change, for the security summary.
      const { data: beforeRows } = await supabaseAdmin.from('user_roles').select('role').eq('user_id', userId);
      const before = ((beforeRows || []) as { role: string }[]).map((r) => r.role).filter((r) => r !== 'member');

      let writeError = null;
      if (role === 'alumni') {
        // Step 128: an alumnus is never an active member. The member row
        // keeps the person (Settings > Users lists them under Alumni) with
        // the status Alumni; an account without one gets the role alone.
        if (memberRow) {
          ({ error: writeError } = await supabaseAdmin.from('members')
            .update({ role: 'alumni', division: 'none', user_id: userId, membership_status: 'alumni', is_public: false })
            .eq('id', memberRow.id));
          if (!writeError) {
            try {
              const { data: openPeriods } = await supabaseAdmin.from('fee_periods').select('id').eq('closed', false);
              const periodIds = (openPeriods || []).map((p: { id: string }) => p.id);
              if (periodIds.length) {
                await supabaseAdmin.from('membership_fees').delete()
                  .in('period_id', periodIds).eq('member_id', memberRow.id).eq('paid', false);
              }
            } catch (feeErr) {
              console.error('Could not clear the alumnus\'s open fee rows:', feeErr);
            }
          }
        } else {
          ({ error: writeError } = await supabaseAdmin.from('user_roles').delete()
            .eq('user_id', userId).neq('role', 'candidate'));
          if (!writeError) {
            ({ error: writeError } = await supabaseAdmin.from('user_roles')
              .upsert({ user_id: userId, role: 'alumni', division: null, assigned_by: requestingUser.id },
                { onConflict: 'user_id,role' }));
          }
        }
      } else if (memberRow) {
        ({ error: writeError } = await supabaseAdmin.from('members')
          .update({
            role, division: div ?? 'none', user_id: userId,
            ...feeStatusChange,
            ...publicChange,
          })
          .eq('id', memberRow.id));
      } else {
        // First assignment to an account that has no member profile yet:
        // create it from the account's own data.
        const fullName = (targetProfile?.full_name || '').trim();
        const parts = fullName.split(/\s+/).filter(Boolean);
        const firstName = parts[0] || (targetProfile?.email?.split('@')[0] ?? 'Member');
        const surname = parts.slice(1).join(' ');
        ({ error: writeError } = await supabaseAdmin.from('members').insert({
          user_id: userId, first_name: firstName, surname,
          email: targetProfile?.email ?? null,
          role, division: div ?? 'none',
          account_status: 'approved', membership_status: 'active',
          fee_status: isExempt ? 'exempt' : 'unpaid', is_public: PUBLIC_ROLES.has(role),
        }));
      }
      if (writeError) {
        console.error('Error setting role:', writeError);
        return new Response(JSON.stringify({ error: 'Failed to update the role. Please try again.' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // The fee row they no longer owe, on the same terms as People >
      // Members: only UNPAID rows, only in OPEN collections. A payment
      // already banked is money the association received and is never
      // deleted here; Treasury still records it when the collection closes.
      if (isExempt && !wasExempt && memberRow) {
        try {
          const { data: openPeriods } = await supabaseAdmin.from('fee_periods').select('id').eq('closed', false);
          const periodIds = (openPeriods || []).map((p: { id: string }) => p.id);
          if (periodIds.length) {
            await supabaseAdmin.from('membership_fees').delete()
              .in('period_id', periodIds).eq('member_id', memberRow.id).eq('paid', false);
          }
        } catch (feeErr) {
          // The role change has already succeeded and must not be reported
          // as a failure because of this tidy-up.
          console.error('Could not clear the advisor\'s open fee rows:', feeErr);
        }
      }

      // One entry, written by the audit wrapper: whose role, and to what.
      let targetName = 'A user account';
      try {
        const { data: target } = await supabaseAdmin.from('profiles').select('full_name').eq('id', userId).maybeSingle();
        targetName = target?.full_name || targetName;
        audit.subject(target?.full_name || 'User account', userId);
      } catch { audit.subject('User account', userId); }
      audit.note({ role, division: div });

      // Step 128: told in the next security summary (one email an hour
      // after the first change not yet reported).
      if (!(before.length === 1 && before[0] === role)) {
        await securityNotice(supabaseAdmin, 'role',
          { id: requestingUser.id, name: await actorName(supabaseAdmin, requestingUser) },
          `Settings, Users: ${targetName}, ${before.length ? before.map(roleLabel).join(', ') : 'no role'} to ${roleLabel(role)}${div ? ` (${div})` : ''}`);
      }

      return new Response(JSON.stringify({ success: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // =================================================================
    // DELETE EVERY PENDING APPROVAL AT ONCE (Step 110).
    // -----------------------------------------------------------------
    // Settings > Users lists the accounts still waiting for a role, and
    // each could only be removed one at a time. The page now sends the
    // accounts it shows, and every one is checked again HERE before it
    // goes: still without a workspace role (every role row it has is
    // `member` or `pending`, or it has none), not an applicant (they are
    // Recruiting's), not the association account, not the caller. Any
    // that fails a check is kept and named in the answer. Each account is
    // removed exactly as the single Delete removes one: the register row
    // keeps the person and loses only the account link.
    // =================================================================
    if (action === 'delete-pending') {
      const ids = Array.isArray(body.userIds)
        ? [...new Set((body.userIds as unknown[]).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)))]
        : [];
      if (!ids.length || ids.length > 500) {
        return new Response(JSON.stringify({ error: 'Choose between 1 and 500 pending accounts.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const [{ data: rolesOf, error: rolesErr }, { data: appsOf, error: appsErr }, { data: profilesOf, error: profErr }] = await Promise.all([
        supabaseAdmin.from('user_roles').select('user_id, role').in('user_id', ids),
        supabaseAdmin.from('applications').select('user_id').in('user_id', ids),
        supabaseAdmin.from('profiles').select('id, email, full_name').in('id', ids),
      ]);
      if (rolesErr || appsErr || profErr) throw rolesErr ?? appsErr ?? profErr;
      const applicants = new Set((appsOf || []).map((a: { user_id: string }) => a.user_id));
      const realRole = new Set((rolesOf || [])
        .filter((r: { role: string }) => !['member', 'pending'].includes(r.role))
        .map((r: { user_id: string }) => r.user_id));
      const profileOf = new Map((profilesOf || []).map((p: { id: string; email: string; full_name: string | null }) => [p.id, p]));
      const deleted: { id: string; name: string }[] = [];
      const kept: { id: string; name: string; reason: string }[] = [];
      for (const id of ids) {
        const p = profileOf.get(id);
        const name = p?.full_name || p?.email || 'Account';
        if (!p) { kept.push({ id, name, reason: 'no longer exists' }); continue; }
        if (id === requestingUser.id) { kept.push({ id, name, reason: 'your own account' }); continue; }
        if ((p.email || '').toLowerCase() === 'as.minerva@unibocconi.it') { kept.push({ id, name, reason: 'the association account' }); continue; }
        if (realRole.has(id)) { kept.push({ id, name, reason: 'has a workspace role now' }); continue; }
        if (applicants.has(id)) { kept.push({ id, name, reason: 'an applicant, in Recruiting' }); continue; }
        // As the single Delete below: the register keeps the person.
        await supabaseAdmin.from('members').update({ user_id: null }).eq('user_id', id);
        const { error: rErr } = await supabaseAdmin.from('user_roles').delete().eq('user_id', id);
        if (rErr) console.error('Error deleting user roles:', rErr);
        const { error: pErr } = await supabaseAdmin.from('profiles').delete().eq('id', id);
        if (pErr) console.error('Error deleting profile:', pErr);
        const { error: dErr } = await supabaseAdmin.auth.admin.deleteUser(id);
        if (dErr) { console.error('Error deleting user:', dErr); kept.push({ id, name, reason: 'could not be deleted' }); continue; }
        deleted.push({ id, name });
      }
      // One entry in the activity log for the whole batch, naming them.
      audit.subject(`${deleted.length} pending ${deleted.length === 1 ? 'account' : 'accounts'}`, null);
      audit.note({ deleted: deleted.map((d) => d.name), kept: kept.map((k) => `${k.name} (${k.reason})`) });
      return new Response(JSON.stringify({ success: true, deleted: deleted.length, kept }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'delete') {
      if (!userId) {
        return new Response(
          JSON.stringify({ error: 'User ID is required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Self-deletion is not allowed from the administration surface.
      if (userId === requestingUser.id) {
        return new Response(
          JSON.stringify({ error: 'You cannot delete your own account from here.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Get user info to check if it's the admin email
      const { data: userData, error: fetchError } = await supabaseAdmin.auth.admin.getUserById(userId);
      
      if (fetchError) {
        console.error('Error fetching user:', fetchError);
        return new Response(
          JSON.stringify({ error: 'Failed to fetch user' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (userData.user?.email === 'as.minerva@unibocconi.it') {
        return new Response(
          JSON.stringify({ error: 'Cannot delete admin account' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // The person stays on the register: only the account link is removed
      // from their roster row (they can redeem a new account later).
      await supabaseAdmin.from('members').update({ user_id: null }).eq('user_id', userId);

      // Delete user roles first (due to foreign key)
      const { error: roleDeleteError } = await supabaseAdmin
        .from('user_roles')
        .delete()
        .eq('user_id', userId);

      if (roleDeleteError) {
        console.error('Error deleting user roles:', roleDeleteError);
      }

      // Delete profile
      const { error: profileDeleteError } = await supabaseAdmin
        .from('profiles')
        .delete()
        .eq('id', userId);

      if (profileDeleteError) {
        console.error('Error deleting profile:', profileDeleteError);
      }

      // Delete the auth user
      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);

      if (deleteError) {
        console.error('Error deleting user:', deleteError);
        return new Response(
          JSON.stringify({ error: 'Failed to delete user' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log('User deleted successfully:', userId);
      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Invalid action' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in admin-users function:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
}));

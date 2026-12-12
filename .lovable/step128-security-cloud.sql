-- lovable-cron-fallback-reviewed: Exact supplied five-minute time-based digest delivery; no delayed-workflow provider is enabled. 288 daily checks and Cloud cost trade-off disclosed.
-- =====================================================================
-- STEP 128: THE SECURITY REVIEW'S FIXES, AND ONE ALUMNI ROLE.
-- ---------------------------------------------------------------------
-- What this migration does, each part marked below:
--
--   1. Helpers: who is on the live register, who is an alumnus and
--      nothing more, who manages the Report Archive.
--   2. One alumni role (the President's decision): every advisor becomes
--      an alumnus; an alumnus is never an active member. Every row
--      changed is copied into data_backup first.
--   3. The database's access lists follow the new matrix: the alumni
--      pages, invitations by the President, the association account and
--      Operations, the libraries gated by their own pages.
--   4. Policies: unpublished reports, internal events, the alumni calls,
--      direct writes to roles, reports and profile names.
--   5. The Activity Log: what a page writes is kept apart from what the
--      database and the functions record, and no account pushes another
--      account's entries out.
--   6. An applicant reads their own application through my_application(),
--      never an internal status, a call outcome or a reviewer's id.
--   7. Security notices: role and Role Permissions changes, summarised in
--      one email an hour after the first.
--   8. Two-step confirmation: a six-digit code by email before a sensitive
--      change, valid for two hours on the same sign-in.
--   9. Public counts, storage and smaller fixes.
--  10. The two emails, as transactional-emails.ts renders them, and the
--      summary's schedule.
--
-- Safe to run twice: every function is replaced, every policy dropped
-- before it is made again, every table and column made only if missing,
-- every row copied into data_backup once before it changes, and the data
-- changes find nothing left to change the second time.
-- =====================================================================

-- ── 1. Helpers ────────────────────────────────────────────────────────

-- On the live register: a member row linked to this account, active, on
-- exchange or on a one-semester pause, with a member's role. Since Step
-- 128 the one answer to "is this a member?" for events, forms and codes.
CREATE OR REPLACE FUNCTION public.is_register_member(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND EXISTS (
    SELECT 1 FROM public.members m
     WHERE m.user_id = uid
       AND coalesce(m.membership_status, 'active') IN ('active', 'on_exchange', 'one_semester_pause')
       AND m.role::text NOT IN ('alumni', 'advisor', 'silent_advisor', 'candidate', 'pending', 'admin'));
$$;

-- An alumnus and nothing more: the alumni role (a former advisor
-- included), no role beyond member, applicant or alumnus, and never the
-- association account.
CREATE OR REPLACE FUNCTION public.is_alumni_only(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL)
     AND EXISTS (SELECT 1 FROM public.user_roles ur
                  WHERE ur.user_id = uid AND ur.role::text IN ('alumni', 'advisor', 'silent_advisor'))
     AND NOT EXISTS (SELECT 1 FROM public.user_roles ur
                      WHERE ur.user_id = uid
                        AND ur.role::text NOT IN ('alumni', 'advisor', 'silent_advisor', 'member', 'pending', 'candidate'))
     AND lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) <> 'as.minerva@unibocconi.it';
$$;

-- Drafts, blocked uploads and the recycle bin: the roles that manage the
-- Report Archive (Full on Report Archive or Upload Report, Role
-- Permissions included), the President and the association account.
CREATE OR REPLACE FUNCTION public.reads_unpublished_reports(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = uid
         AND (ur.role::text IN ('admin', 'president')
              OR public.ws_role_level(ur.role::text, 'reports-archive') = 'manage'
              OR public.ws_role_level(ur.role::text, 'reports-upload') = 'manage')));
$$;

-- The internal events (a meeting, a members-only registration): the
-- Society's roles and the members on the register. Asks about the caller
-- alone, so a visitor may run it (the website_events view does).
CREATE OR REPLACE FUNCTION public.reads_internal_events()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
     AND (public.is_staff(auth.uid()) OR public.is_register_member(auth.uid()));
$$;

-- Text written into an email's HTML, escaped.
CREATE OR REPLACE FUNCTION public.security_html(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT replace(replace(replace(replace(replace(coalesce(p, ''),
    '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;');
$$;

-- What an applicant is told of their own status: an internal decision
-- reads as the stage they were already at (candidateStatus in
-- applications-api.ts), and a selection reads as the stage before it
-- until the offer is sent. 'call_review' is the phone call stage after
-- the call, with no booking to show.
CREATE OR REPLACE FUNCTION public.applicant_visible_status(p_status text, p_offer_sent_at timestamptz, p_call_invited_at timestamptz)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_status = 'on_hold_pre_interview' THEN 'under_review'
    WHEN p_status IN ('on_hold_post_interview', 'plausible_offer', 'to_be_rejected')
      THEN CASE WHEN p_call_invited_at IS NOT NULL THEN 'call_review' ELSE 'interview_completed' END
    WHEN p_status = 'call_on_hold' THEN 'call_review'
    WHEN p_status = 'accepted' AND p_offer_sent_at IS NULL
      THEN CASE WHEN p_call_invited_at IS NOT NULL THEN 'call_review' ELSE 'interview_completed' END
    ELSE p_status END;
$$;

REVOKE ALL ON FUNCTION public.is_register_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_alumni_only(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reads_unpublished_reports(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_register_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_alumni_only(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reads_unpublished_reports(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.security_html(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.applicant_visible_status(text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_html(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.applicant_visible_status(text, timestamptz, timestamptz) TO service_role;

-- ── 2. One alumni role ────────────────────────────────────────────────
-- The President's decision: the advisor role is merged into the alumni
-- role. An advisor becomes an alumnus (role Alumni, status Alumni); an
-- alumnus whose member row still read active (Step 128 review, S-03)
-- becomes Alumni too. The rows and the accounts stay: they are listed in
-- Settings > Users under Alumni, never in People > Members, and they
-- count as members nowhere. Every row is copied first.

-- The access a role carries: an advisor's is an alumnus's from now on.
CREATE OR REPLACE FUNCTION public.roster_access_pair(p_role app_role, p_division org_division, OUT o_role app_role, OUT o_division org_division)
RETURNS record
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  o_role := p_role;
  o_division := p_division;
  -- Legacy division-baked head roles normalise to (head_of_division, division).
  IF o_role IN ('head_of_equity','head_of_investment','head_of_macro','head_of_portfolio','head_of_quant') THEN
    o_division := replace(o_role::text, 'head_of_', '')::public.org_division;
    o_role := 'head_of_division';
  END IF;
  -- Step 128: the advisor role (and the silent advisor before it) is the
  -- alumni role.
  IF o_role IN ('advisor', 'silent_advisor') THEN o_role := 'alumni'; END IF;
  -- Department roles are pinned to their department.
  IF o_role = 'portfolio_manager'                THEN o_division := 'portfolio';  END IF;
  IF o_role IN ('head_of_media','media_analyst') THEN o_division := 'media';      END IF;
  IF o_role IN ('head_of_operations','operations_analyst') THEN o_division := 'operations'; END IF;
  -- Board and alumni roles carry no division (the board is not a division).
  IF o_role IN ('president','vice_president','head_of_asset_management','alumni','member') THEN
    o_division := NULL;
  END IF;
  IF o_division IN ('board','none') THEN o_division := NULL; END IF;
END;
$$;

-- The fee status at the crossing (Step 104's trigger, one case added). A
-- former advisor keeps the 'exempt' the appointment gave (restored below);
-- if an alumnus ever returns to the paying membership, an 'exempt' left
-- from the appointment becomes 'unpaid', as it did when the role read
-- advisor. A waiver given to a member for another reason is untouched.
CREATE OR REPLACE FUNCTION public.members_fee_status_follows_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.fee_exempt_role(NEW.role::text) THEN
    NEW.fee_status := 'exempt';
  ELSIF TG_OP = 'UPDATE'
    AND (public.fee_exempt_role(OLD.role::text)
         OR (OLD.role::text = 'alumni'
             AND NEW.role::text NOT IN ('alumni', 'admin', 'candidate', 'pending')))
    AND NEW.fee_status IS NOT DISTINCT FROM 'exempt' THEN
    NEW.fee_status := 'unpaid';
  END IF;
  RETURN NEW;
END;
$$;

-- 2a. Member rows: copies first, once.
INSERT INTO public.data_backup (source, row_id, reason, row_data)
SELECT 'members', m.id::text, 'step128: one alumni role', to_jsonb(m)
  FROM public.members m
 WHERE (m.role::text IN ('advisor', 'silent_advisor')
        OR (m.role::text = 'alumni' AND m.membership_status IN ('active', 'on_exchange', 'one_semester_pause')))
   AND NOT EXISTS (SELECT 1 FROM public.data_backup b
                    WHERE b.source = 'members' AND b.row_id = m.id::text AND b.reason = 'step128: one alumni role');

UPDATE public.members
   SET role = 'alumni', membership_status = 'alumni'
 WHERE role::text IN ('advisor', 'silent_advisor');

UPDATE public.members
   SET membership_status = 'alumni'
 WHERE role::text = 'alumni'
   AND membership_status IN ('active', 'on_exchange', 'one_semester_pause');

-- The fee status a former advisor had: the trigger that follows the role
-- would read the end of the exemption as a fee owed.
UPDATE public.members m
   SET fee_status = b.row_data ->> 'fee_status'
  FROM public.data_backup b
 WHERE b.source = 'members' AND b.reason = 'step128: one alumni role' AND b.row_id = m.id::text
   AND m.role::text = 'alumni' AND m.fee_status = 'unpaid'
   AND b.row_data ->> 'fee_status' = 'exempt';

-- 2b. Accounts with the old role and no member row: copies first, once.
INSERT INTO public.data_backup (source, row_id, reason, row_data)
SELECT 'user_roles', ur.id::text, 'step128: one alumni role', to_jsonb(ur)
  FROM public.user_roles ur
 WHERE ur.role::text IN ('advisor', 'silent_advisor')
   AND NOT EXISTS (SELECT 1 FROM public.data_backup b
                    WHERE b.source = 'user_roles' AND b.row_id = ur.id::text AND b.reason = 'step128: one alumni role');

-- An account that would hold the alumni role twice keeps one row.
DELETE FROM public.user_roles ur
 WHERE ur.role::text IN ('advisor', 'silent_advisor')
   AND EXISTS (SELECT 1 FROM public.user_roles x
                WHERE x.user_id = ur.user_id AND x.id <> ur.id
                  AND (x.role::text = 'alumni'
                       OR (x.role::text IN ('advisor', 'silent_advisor') AND x.id::text < ur.id::text)));

UPDATE public.user_roles
   SET role = 'alumni', division = NULL
 WHERE role::text IN ('advisor', 'silent_advisor');

-- 2c. Role Permissions: the advisor's defaults go, the alumni's are the
-- President's list. Changes saved earlier for advisors or alumni are
-- copied and cleared once, so the alumni role starts from that list.
INSERT INTO public.data_backup (source, row_id, reason, row_data)
SELECT 'role_access_defaults', d.role || '|' || d.resource, 'step128: one alumni role', to_jsonb(d)
  FROM public.role_access_defaults d
 WHERE d.role IN ('advisor', 'silent_advisor')
   AND NOT EXISTS (SELECT 1 FROM public.data_backup b
                    WHERE b.source = 'role_access_defaults' AND b.row_id = d.role || '|' || d.resource
                      AND b.reason = 'step128: one alumni role');
DELETE FROM public.role_access_defaults WHERE role IN ('advisor', 'silent_advisor');

INSERT INTO public.role_access_defaults (role, resource, level) VALUES
  ('alumni', 'calendar', 'view'),
  ('alumni', 'career-brainteasers', 'view'),
  ('alumni', 'career-cl', 'view'),
  ('alumni', 'career-cv', 'view'),
  ('alumni', 'career-gmat', 'view'),
  ('alumni', 'career-gpa', 'view'),
  ('alumni', 'career-ib', 'view'),
  ('alumni', 'career-linkedin', 'view'),
  ('alumni', 'career-smart', 'view'),
  ('alumni', 'events-archive', 'view'),
  ('alumni', 'events-mine', 'view'),
  ('alumni', 'people-alumni', 'view'),
  ('alumni', 'people-members', 'view'),
  ('alumni', 'people-network', 'view'),
  ('alumni', 'people-rosters', 'view'),
  ('alumni', 'reports-archive', 'view'),
  ('alumni', 'reports-funds', 'view'),
  ('alumni', 'reports-templates', 'view')
ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.data_backup
                  WHERE source = 'step128' AND row_id = 'alumni-changes-reset') THEN
    INSERT INTO public.data_backup (source, row_id, reason, row_data)
    SELECT 'role_access_changes', c.role || '|' || c.resource, 'step128: one alumni role', to_jsonb(c)
      FROM public.role_access_changes c
     WHERE c.role IN ('advisor', 'silent_advisor', 'alumni');
    DELETE FROM public.role_access_changes WHERE role IN ('advisor', 'silent_advisor', 'alumni');
    INSERT INTO public.data_backup (source, row_id, reason, row_data)
    VALUES ('step128', 'alumni-changes-reset', 'step128: the alumni role''s saved changes were cleared once', '{}'::jsonb);
  END IF;
END $$;

-- The old role reads as the alumni role everywhere a level is looked up.
CREATE OR REPLACE FUNCTION public.ws_canonical_role(p_role text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_role IN ('head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant') THEN 'head_of_division'
    WHEN p_role IN ('advisor', 'silent_advisor') THEN 'alumni'
    ELSE p_role END;
$$;

CREATE OR REPLACE FUNCTION public.ws_role_aliases(p_role text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_role
    WHEN 'head_of_division' THEN ARRAY['head_of_division', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant']
    WHEN 'alumni' THEN ARRAY['alumni', 'advisor', 'silent_advisor']
    ELSE ARRAY[p_role] END;
$$;

-- ── 3. The database's access lists follow the new matrix ──────────────
-- The roles each page opens to, read from src/lib/access/matrix.ts (the
-- advisor rows equal to the alumni's, scripts/data-access.test.mjs).
-- Since Step 128 also the libraries' pages and the Report Archive, which
-- the policies below read.
CREATE OR REPLACE FUNCTION public.ws_view_roles_default(p_resource text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_resource
    WHEN 'ops-treasury' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_division']
    WHEN 'ops-fee' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations', 'operations_analyst']
    WHEN 'smm-ads' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations', 'head_of_media', 'media_analyst', 'operations_analyst']
    WHEN 'people-invites' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations', 'operations_analyst']
    WHEN 'settings-activity' THEN ARRAY['admin', 'president', 'vice_president']
    WHEN 'ops-auto-emails' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations']
    WHEN 'smm-editorial' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations', 'head_of_media', 'media_analyst', 'operations_analyst']
    WHEN 'events-on-display' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'media_analyst', 'senior_analyst', 'operations_analyst']
    WHEN 'applications-screening' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader']
    WHEN 'applications-interview-calendar' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader']
    WHEN 'settings-roles' THEN ARRAY['admin', 'president', 'vice_president']
    WHEN 'people-alumni' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'media_analyst', 'advisor', 'silent_advisor', 'alumni', 'senior_analyst', 'operations_analyst']
    WHEN 'ops-external' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'head_of_division']
    WHEN 'ops-docs' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'head_of_division']
    WHEN 'reports-archive' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'advisor', 'silent_advisor', 'alumni', 'senior_analyst']
    WHEN 'reports-templates' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'advisor', 'silent_advisor', 'alumni', 'senior_analyst']
    WHEN 'smm-ig' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_media', 'media_analyst', 'operations_analyst']
    WHEN 'smm-li' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_media', 'media_analyst', 'operations_analyst']
    WHEN 'smm-graphics' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_media', 'media_analyst', 'operations_analyst']
    WHEN 'smm-other' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_media', 'media_analyst', 'operations_analyst']
    ELSE ARRAY[]::text[] END;
$$;

-- The calendar places and the alumni-call planning: never the alumni.
CREATE OR REPLACE FUNCTION public.sees_event_places(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = uid
         AND CASE WHEN public.ws_role_changed(ur.role::text, ARRAY['events-create', 'events-attendance'])
                  THEN greatest(public.ws_level_rank(public.ws_role_level(ur.role::text, 'events-create')),
                                public.ws_level_rank(public.ws_role_level(ur.role::text, 'events-attendance'))) >= 1
                  ELSE ur.role::text IN (
                    'admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
                    'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant',
                    'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst') END
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.plans_alumni_calls(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = uid
         AND CASE WHEN public.ws_role_changed(ur.role::text, ARRAY['events-create', 'events-alumni-calls'])
                  THEN public.ws_level_rank(public.ws_role_level(ur.role::text, 'events-create')) >= 1
                    OR public.ws_level_rank(public.ws_role_level(ur.role::text, 'events-alumni-calls')) >= 3
                  ELSE ur.role::text IN (
                    'admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
                    'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant',
                    'head_of_operations') END
    )
  );
$$;

-- People: an alumnus reads every past roster (the Privacy Policy, section
-- 8, since Step 128), never a code and never the expulsion mark.
CREATE OR REPLACE FUNCTION public.roster_access(p_uid uuid)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH r AS (
    SELECT role::text AS role, division::text AS division FROM public.user_roles
     WHERE user_id = p_uid AND NOT public.ws_role_hidden(role::text, 'people-rosters')
  ),
  edits AS (
    SELECT role FROM r
     WHERE NOT public.ws_role_changed(role, ARRAY['people-rosters'])
        OR public.ws_level_rank(public.ws_role_level(role, 'people-rosters')) >= 3
  ),
  f AS (
    SELECT p_uid IS NOT NULL AND public.is_full_access(p_uid)
             AND EXISTS (SELECT 1 FROM r WHERE role IN ('admin', 'president', 'vice_president', 'head_of_asset_management')) AS is_full,
           p_uid IS NOT NULL AND public.is_full_access(p_uid)
             AND EXISTS (SELECT 1 FROM edits WHERE role IN ('admin', 'president', 'vice_president', 'head_of_asset_management')) AS full_edit
  )
  SELECT jsonb_build_object(
    'scope', CASE
      WHEN p_uid IS NULL THEN 'none'
      WHEN (SELECT is_full FROM f) THEN 'all'
      WHEN EXISTS (SELECT 1 FROM r WHERE role IN ('vice_president', 'head_of_asset_management', 'head_of_division',
             'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant',
             'head_of_media', 'head_of_operations', 'operations_analyst', 'alumni', 'advisor', 'silent_advisor')) THEN 'all'
      WHEN EXISTS (SELECT 1 FROM r WHERE role IN ('portfolio_manager', 'team_leader', 'senior_analyst', 'analyst',
             'media_analyst') AND division IS NOT NULL) THEN 'division'
      ELSE 'none' END,
    'divisions', coalesce((SELECT jsonb_agg(DISTINCT division) FROM r
                             WHERE role IN ('portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'media_analyst')
                               AND division IS NOT NULL), '[]'::jsonb),
    'can_edit', coalesce((SELECT full_edit FROM f), false) OR EXISTS (SELECT 1 FROM edits WHERE role = 'vice_president'),
    'show_codes', coalesce((SELECT is_full FROM f), false)
                  OR EXISTS (SELECT 1 FROM r WHERE role IN ('vice_president', 'head_of_operations')),
    'reader_alumni', p_uid IS NOT NULL AND public.is_alumni_only(p_uid)
  )
$$;

CREATE OR REPLACE FUNCTION public.time_machine_for(p_uid uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE a jsonb := public.roster_access(p_uid); v_scope text := a ->> 'scope'; v_all boolean := (a ->> 'scope') = 'all';
  v_divs text[] := ARRAY(SELECT jsonb_array_elements_text(a -> 'divisions')); v_codes boolean := (a ->> 'show_codes')::boolean;
  v_now text := public.current_semester_key(); v_out jsonb;
  -- Step 128: an alumnus reading the rosters never sees the expulsion mark.
  v_alumni boolean := coalesce((a ->> 'reader_alumni')::boolean, false);
BEGIN
  IF v_scope = 'none' THEN RAISE EXCEPTION 'You cannot open the Time Machine.' USING ERRCODE = '42501'; END IF;
  WITH reg AS MATERIALIZED (SELECT * FROM public.register_people()),
  li AS MATERIALIZED (
    SELECT DISTINCT ON (x.person_id) x.person_id, x.url FROM (
      SELECT pr.person_id, btrim(m.linkedin_url) AS url, 0 AS pref, m.updated_at AS at
      FROM public.person_records pr JOIN public.members m ON m.id = pr.record_id WHERE pr.record_type = 'member'
      UNION ALL
      SELECT pr.person_id, btrim(t.linkedin_url), 1, NULL::timestamptz
      FROM public.person_records pr JOIN public.team_members t ON t.member_id = pr.record_id WHERE pr.record_type = 'member'
      UNION ALL
      SELECT pr.person_id, btrim(al.linkedin_url), 2, NULL::timestamptz
      FROM public.person_records pr JOIN public.alumni al ON al.id = pr.record_id WHERE pr.record_type = 'alumni'
    ) x WHERE x.url ~* '^https://([a-z0-9-]+\.)*linkedin\.com/[^[:space:]]*$'
    ORDER BY x.person_id, x.pref, x.at DESC NULLS LAST, x.url
  ), sem AS (
    SELECT e.semester_key, count(DISTINCT e.person_id) AS people,
      jsonb_agg(jsonb_build_object('entry_id', e.id, 'person_id', CASE WHEN v_all THEN e.person_id END,
        'code', CASE WHEN v_codes THEN p.code END, 'first_name', p.first_name, 'surname', p.surname, 'role', e.role_label,
        'division', e.division_key, 'team', e.team, 'office_rank', public.roster_office_rank(e.role_label), 'source', e.source,
        'in_register', EXISTS (SELECT 1 FROM reg WHERE reg.semester_key = e.semester_key AND reg.person_id = e.person_id),
        'linkedin_url', li.url, 'expelled', CASE WHEN v_alumni THEN NULL ELSE p.expelled_semester END)
        ORDER BY public.roster_office_rank(e.role_label) NULLS LAST, e.division_key, e.role_label, p.surname, p.first_name) AS list
    FROM public.roster_entries e JOIN public.people p ON p.id = e.person_id LEFT JOIN li ON li.person_id = e.person_id
    WHERE public.semester_ordinal(e.semester_key) < public.semester_ordinal(v_now)
      AND (v_all OR public.roster_division_visible(e.division_key, v_divs)) GROUP BY e.semester_key
  ) SELECT coalesce(jsonb_agg(jsonb_build_object('key', s.semester_key, 'label', public.semester_label(s.semester_key), 'count', s.people,
    'register', CASE WHEN v_all AND ss.semester_key IS NOT NULL THEN jsonb_build_object('count', ss.members_count, 'frozen_at', ss.created_at) END,
    'rows', s.list) ORDER BY public.semester_ordinal(s.semester_key) DESC), '[]'::jsonb)
  INTO v_out FROM sem s LEFT JOIN public.semester_snapshots ss ON ss.semester_key = s.semester_key;
  RETURN jsonb_build_object('scope', v_scope, 'divisions', a -> 'divisions', 'can_edit', (a ->> 'can_edit')::boolean, 'show_codes', v_codes,
    'current', v_now, 'current_label', public.semester_label(v_now), 'semesters', v_out);
END;
$$;

CREATE OR REPLACE FUNCTION public.people_overview_for(p_uid uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a jsonb := public.roster_access(p_uid);
  v_now text := public.current_semester_key();
  v_out jsonb;
  -- Step 128: never the expulsion mark to an alumnus.
  v_alumni boolean := coalesce((a ->> 'reader_alumni')::boolean, false);
BEGIN
  IF a ->> 'scope' <> 'all' THEN RETURN jsonb_build_object('visible', false); END IF;
  WITH auth AS MATERIALIZED (
    SELECT x.person_id, count(DISTINCT x.report_id) AS n, min(f.date) AS first_date
    FROM public.report_authorships() x
    LEFT JOIN public.archive_files f ON f.id = x.report_id
    GROUP BY x.person_id
  ), hist AS (
    SELECT e.person_id,
           (array_agg(e.semester_key ORDER BY public.semester_ordinal(e.semester_key)))[1] AS first_key,
           count(DISTINCT e.semester_key) AS n
    FROM public.roster_entries e
    WHERE public.semester_ordinal(e.semester_key) < public.semester_ordinal(v_now)
    GROUP BY e.person_id
  ), live AS (
    SELECT DISTINCT l.person_id FROM public.roster_live() l WHERE l.person_id IS NOT NULL
  ), per AS (
    SELECT pr.record_type, pr.record_id, jsonb_build_object(
             'person_id', pr.person_id,
             -- The first semester the records show: on a roster, in the
             -- live register, or as the author of a published report.
             'since', (SELECT k FROM (VALUES
                         (h.first_key),
                         (CASE WHEN lv.person_id IS NOT NULL THEN v_now END),
                         (CASE WHEN au.first_date IS NOT NULL THEN public.semester_key(au.first_date) END)) s(k)
                        WHERE k IS NOT NULL ORDER BY public.semester_ordinal(k) LIMIT 1),
             'semesters', coalesce(h.n, 0) + CASE WHEN lv.person_id IS NOT NULL THEN 1 ELSE 0 END,
             'reports', coalesce(au.n, 0),
             'expelled', CASE WHEN v_alumni THEN NULL ELSE pe.expelled_semester END) AS o
    FROM public.person_records pr
    JOIN public.people pe ON pe.id = pr.person_id
    LEFT JOIN hist h ON h.person_id = pr.person_id
    LEFT JOIN live lv ON lv.person_id = pr.person_id
    LEFT JOIN auth au ON au.person_id = pr.person_id
  )
  SELECT jsonb_build_object('visible', true, 'current', v_now,
    'members', coalesce((SELECT jsonb_object_agg(record_id, o) FROM per WHERE record_type = 'member'), '{}'::jsonb),
    'alumni', coalesce((SELECT jsonb_object_agg(record_id, o) FROM per WHERE record_type = 'alumni'), '{}'::jsonb))
  INTO v_out;
  RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION public.person_record_for(p_uid uuid, p_kind text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE a jsonb := public.roster_access(p_uid); v_now text := public.current_semester_key(); v_person uuid; p record;
  v_career jsonb; v_reports jsonb; v_member jsonb; v_alumni jsonb;
  -- Step 128: an alumnus reads the path, never the expulsion mark or a
  -- member's status (the Privacy Policy, section 8).
  v_reader_alumni boolean := coalesce((a ->> 'reader_alumni')::boolean, false);
BEGIN
  IF a ->> 'scope' <> 'all' THEN RAISE EXCEPTION 'You cannot open a person''s record.' USING ERRCODE = '42501'; END IF;
  IF p_kind = 'person' THEN v_person := p_id;
  ELSIF p_kind IN ('member', 'alumni') THEN SELECT person_id INTO v_person FROM public.person_records WHERE record_type = p_kind AND record_id = p_id;
  ELSE RAISE EXCEPTION 'Unknown kind of record.' USING ERRCODE = '22023'; END IF;
  SELECT * INTO p FROM public.people WHERE id = v_person;
  IF NOT FOUND THEN RAISE EXCEPTION 'This person has no record yet.' USING ERRCODE = '22023'; END IF;
  SELECT coalesce(jsonb_agg(c.x ORDER BY c.ord, c.rank NULLS LAST, c.x ->> 'role'), '[]'::jsonb) INTO v_career FROM (
    SELECT jsonb_build_object('semester', e.semester_key, 'label', public.semester_label(e.semester_key), 'role', e.role_label,
      'division', e.division_key, 'team', e.team, 'source', e.source, 'live', false) AS x,
      public.semester_ordinal(e.semester_key) AS ord, public.roster_office_rank(e.role_label) AS rank
    FROM public.roster_entries e WHERE e.person_id = v_person AND public.semester_ordinal(e.semester_key) < public.semester_ordinal(v_now)
    UNION ALL SELECT jsonb_build_object('semester', v_now, 'label', public.semester_label(v_now), 'role', l.role_label,
      'division', l.division_key, 'team', l.team, 'source', 'live', 'live', true, 'status', l.status),
      public.semester_ordinal(v_now), public.roster_office_rank(l.role_label) FROM public.roster_live() l WHERE l.person_id = v_person
  ) c;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'slug', f.slug, 'title', f.title, 'date', f.date, 'division', f.division,
    'fund', f.fund, 'role', ra.author_role) ORDER BY f.date DESC, f.title), '[]'::jsonb) INTO v_reports
  FROM (SELECT DISTINCT ON (x.report_id) x.report_id, x.author_role FROM public.report_authorships() x
    WHERE x.person_id = v_person ORDER BY x.report_id, x.author_ord) ra JOIN public.archive_files f ON f.id = ra.report_id;
  SELECT jsonb_build_object('id', m.id, 'role', public.roster_role_label(m.role, m.division),
    'division', public.roster_division_key(m.role, m.division), 'membership_status', CASE WHEN v_reader_alumni THEN NULL ELSE m.membership_status END, 'linkedin_url', m.linkedin_url)
  INTO v_member FROM public.person_records pr JOIN public.members m ON m.id = pr.record_id
  WHERE pr.person_id = v_person AND pr.record_type = 'member' LIMIT 1;
  SELECT jsonb_agg(jsonb_build_object('id', al.id, 'graduation_year', al.graduation_year, 'company', al.company,
    'job_area', al.job_area, 'city', al.city, 'linkedin_url', al.linkedin_url) ORDER BY al.graduation_year DESC)
  INTO v_alumni FROM public.person_records pr JOIN public.alumni al ON al.id = pr.record_id
  WHERE pr.person_id = v_person AND pr.record_type = 'alumni';
  RETURN jsonb_build_object('person_id', p.id, 'code', CASE WHEN (a ->> 'show_codes')::boolean THEN p.code END,
    'first_name', p.first_name, 'surname', p.surname, 'public_hidden', p.public_hidden,
    'expelled', CASE WHEN p.expelled_semester IS NOT NULL AND NOT v_reader_alumni THEN jsonb_build_object('semester', p.expelled_semester,
      'label', public.semester_label(p.expelled_semester), 'at', p.expelled_at) END,
    'held_office', EXISTS (SELECT 1 FROM public.roster_entries e WHERE e.person_id = p.id AND public.roster_office_rank(e.role_label) IS NOT NULL),
    'current', v_now, 'career', v_career, 'reports', v_reports, 'member', v_member, 'alumni', coalesce(v_alumni, '[]'::jsonb), 'can_edit', (a ->> 'can_edit')::boolean);
END;
$$;

-- The member directory: alumni read it too, without telephone or email
-- (the Privacy Policy, section 8, since Step 128).
CREATE OR REPLACE FUNCTION public.member_directory_reader(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (
    SELECT 1 FROM public.user_roles ur
     WHERE ur.user_id = _user_id
       AND ur.role::text NOT IN ('candidate', 'pending', 'member')
       AND NOT public.ws_role_hidden(ur.role::text, 'people-members')
  );
$$;

CREATE OR REPLACE FUNCTION public.member_directory()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN auth.uid() IS NULL OR NOT public.member_directory_reader(auth.uid()) THEN '[]'::jsonb ELSE coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'id', m.id,
             'first_name', m.first_name,
             'surname', m.surname,
             'photo_url', m.photo_url,
             'division', m.division,
             'role', m.role,
             'phone', CASE WHEN (SELECT public.is_alumni_only(auth.uid())) THEN NULL ELSE m.phone END,
             'email', CASE WHEN (SELECT public.is_alumni_only(auth.uid())) THEN NULL ELSE m.email END,
             'linkedin_url', m.linkedin_url,
             'since', coalesce((
               SELECT e.semester_key FROM public.person_records pr
                 JOIN public.roster_entries e ON e.person_id = pr.person_id
                WHERE pr.record_type = 'member' AND pr.record_id = m.id
                ORDER BY public.semester_ordinal(e.semester_key) LIMIT 1), public.current_semester_key()))
           ORDER BY lower(m.first_name), lower(m.surname))
      FROM public.members m
     WHERE m.role::text NOT IN ('advisor', 'silent_advisor', 'alumni', 'admin', 'pending', 'candidate')
       AND coalesce(m.membership_status::text, 'active') NOT IN ('alumni', 'expelled')
       AND lower(btrim(coalesce(m.email, ''))) <> 'as.minerva@unibocconi.it'
  ), '[]'::jsonb) END;
$$;

-- The partner codes: the members on the register, the alumni (the
-- President's decision, Step 128) and the association account; never an
-- alumnus's member row that still read active, and never an applicant.
CREATE OR REPLACE FUNCTION public.member_benefits()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RETURN '[]'::jsonb; END IF;
  IF NOT (
    public.is_register_member(v_uid)
    OR EXISTS (SELECT 1 FROM public.user_roles r
                WHERE r.user_id = v_uid AND r.role::text IN ('admin', 'alumni', 'advisor', 'silent_advisor'))
    OR lower(coalesce((SELECT u.email FROM auth.users u WHERE u.id = v_uid), '')) = 'as.minerva@unibocconi.it'
  ) THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
             'id', p.id, 'name', p.name, 'summary', p.summary, 'url', p.url, 'logo_url', p.logo_url,
             'code', nullif(btrim(coalesce(b.code, '')), ''), 'details', nullif(btrim(coalesce(b.details, '')), ''),
             'revealed', EXISTS (
               SELECT 1 FROM public.member_benefit_reveals x
                WHERE x.user_id = v_uid AND x.partner_id = p.id
                  AND x.code_hash = md5(nullif(btrim(coalesce(b.code, '')), ''))))
           ORDER BY p.display_order, p.name)
      FROM public.partnerships p
      JOIN public.partnership_benefits b ON b.partner_id = p.id
     WHERE p.category = 'company'
       AND (nullif(btrim(coalesce(b.code, '')), '') IS NOT NULL OR nullif(btrim(coalesce(b.details, '')), '') IS NOT NULL)
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.reveal_member_benefit(p_partner_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_code text;
  v_name text;
BEGIN
  IF v_uid IS NULL OR p_partner_id IS NULL THEN RETURN false; END IF;
  -- The same people member_benefits() answers.
  IF NOT (
    public.is_register_member(v_uid)
    OR EXISTS (SELECT 1 FROM public.user_roles r
                WHERE r.user_id = v_uid AND r.role::text IN ('admin', 'alumni', 'advisor', 'silent_advisor'))
    OR lower(coalesce((SELECT u.email FROM auth.users u WHERE u.id = v_uid), '')) = 'as.minerva@unibocconi.it'
  ) THEN
    RETURN false;
  END IF;

  SELECT nullif(btrim(coalesce(b.code, '')), ''), p.name
    INTO v_code, v_name
    FROM public.partnerships p
    JOIN public.partnership_benefits b ON b.partner_id = p.id
   WHERE p.id = p_partner_id AND p.category = 'company';
  IF v_code IS NULL THEN RETURN false; END IF;

  -- Written only when something changes: the first scratch, or a new code.
  INSERT INTO public.member_benefit_reveals (user_id, partner_id, partner_name, code_hash)
  VALUES (v_uid, p_partner_id, left(v_name, 160), md5(v_code))
  ON CONFLICT (user_id, partner_id) DO UPDATE
     SET code_hash = EXCLUDED.code_hash, partner_name = EXCLUDED.partner_name, revealed_at = now()
   WHERE public.member_benefit_reveals.code_hash IS DISTINCT FROM EXCLUDED.code_hash;
  RETURN true;
END;
$$;

-- Counted as members nowhere: reminders, commitment, the Dashboard.
CREATE OR REPLACE FUNCTION public.event_reminder_recipients(p_event_id uuid)
RETURNS TABLE(email text, first_name text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (lower(btrim(m.email)))
         btrim(m.email) AS email,
         coalesce(nullif(btrim(m.first_name), ''), 'member') AS first_name
    FROM public.members m
    LEFT JOIN public.profiles p ON p.id = m.user_id
   WHERE m.membership_status = 'active'
     AND m.role::text NOT IN ('member', 'advisor', 'silent_advisor', 'alumni')
     AND nullif(btrim(m.email), '') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.event_registrations r
        WHERE r.event_id = p_event_id
          AND (
            (m.user_id IS NOT NULL AND r.user_id = m.user_id)
            OR lower(btrim(r.email)) = lower(btrim(m.email))
            OR (p.email IS NOT NULL AND lower(btrim(r.email)) = lower(btrim(p.email)))
          )
     )
   ORDER BY lower(btrim(m.email)), m.created_at;
$$;

CREATE OR REPLACE FUNCTION public.commitment_launch(p_label text, p_kind text, p_by uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ DECLARE v_id uuid; v_days integer; BEGIN IF public.semester_key_of_label(p_label) IS NULL THEN RAISE EXCEPTION 'Not a semester: %',p_label USING ERRCODE = '22023'; END IF; SELECT commitment_reminder_days INTO v_days FROM public.commitment_settings WHERE id; INSERT INTO public.commitment_campaigns (semester_label,launched_by,launch_kind,reminder_after) VALUES (btrim(p_label),p_by,CASE WHEN p_kind = 'manual' THEN 'manual' ELSE 'auto' END,make_interval(days => coalesce(v_days,5))) ON CONFLICT (semester_label) DO NOTHING RETURNING id INTO v_id; IF v_id IS NULL THEN SELECT id INTO v_id FROM public.commitment_campaigns WHERE semester_label = btrim(p_label); RETURN v_id; END IF; INSERT INTO public.commitment_requests (campaign_id,member_id,user_id,email,first_name,division) SELECT v_id,m.id,m.user_id,lower(btrim(m.email)),m.first_name,m.division::text FROM public.members m WHERE m.membership_status = 'active' AND m.role::text NOT IN ('advisor', 'silent_advisor', 'alumni') AND m.email IS NOT NULL AND btrim(m.email) <> '' AND lower(btrim(m.email)) <> 'as.minerva@unibocconi.it' ON CONFLICT (campaign_id,member_id) DO NOTHING; RETURN v_id; END; $$;

CREATE OR REPLACE FUNCTION public.workspace_member_count()
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN public.is_staff(auth.uid())
    THEN (SELECT count(*)::integer FROM public.members m
           WHERE coalesce(m.membership_status, 'active') IN ('active', 'on_exchange', 'one_semester_pause')
             AND m.role::text NOT IN ('alumni', 'advisor', 'silent_advisor', 'admin', 'candidate', 'pending')
             AND lower(btrim(coalesce(m.email, ''))) <> 'as.minerva@unibocconi.it')
    ELSE 0 END;
$$;

-- The libraries: each category is read by the readers of its own page
-- (admin-resources' CATEGORY_RESOURCE), the files as the rows.
CREATE OR REPLACE FUNCTION public.ws_resource_page(p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_category
    WHEN 'reports_templates' THEN 'reports-templates'
    WHEN 'smm_instagram' THEN 'smm-ig'
    WHEN 'smm_linkedin' THEN 'smm-li'
    WHEN 'smm_graphics' THEN 'smm-graphics'
    WHEN 'smm_other' THEN 'smm-other'
    WHEN 'external_relations' THEN 'ops-external'
    WHEN 'operations_statuto' THEN 'ops-docs'
    ELSE NULL END;
$$;

CREATE OR REPLACE FUNCTION public.ws_resource_file_open(uid uuid, p_path text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (uid = auth.uid() OR auth.uid() IS NULL) AND NOT EXISTS (
    SELECT 1
      FROM public.workspace_resources r
     WHERE public.ws_resource_page(r.category) IS NOT NULL
       AND coalesce(p_path, '') <> ''
       AND (r.file_url = p_path
            OR right(r.file_url, length(p_path) + 1) = '/' || p_path
            OR position(p_path IN coalesce(r.sources::text, '')) > 0)
       AND NOT public.ws_views(uid, public.ws_resource_page(r.category))
  );
$$;

DROP POLICY IF EXISTS "step106 libraries follow the matrix" ON public.workspace_resources;
CREATE POLICY "step106 libraries follow the matrix" ON public.workspace_resources
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_staff(auth.uid()))
    AND CASE WHEN public.ws_resource_page(category) IS NULL THEN true
             ELSE public.ws_views(auth.uid(), public.ws_resource_page(category)) END
  );

-- ── 4. Policies ───────────────────────────────────────────────────────

-- Reports: everyone reads what is published; drafts, blocked uploads and
-- the recycle bin only their uploader and the archive's managers. The
-- workspace writes reports only through admin-files.
DROP POLICY IF EXISTS "archive files staff read" ON public.archive_files;
DROP POLICY IF EXISTS "archive files unpublished read" ON public.archive_files;
CREATE POLICY "archive files unpublished read" ON public.archive_files
  FOR SELECT TO authenticated
  USING (created_by = (SELECT auth.uid()) OR (SELECT public.reads_unpublished_reports(auth.uid())));
DROP POLICY IF EXISTS "Admins can insert archive files" ON public.archive_files;
DROP POLICY IF EXISTS "Admins can update archive files" ON public.archive_files;
DROP POLICY IF EXISTS "Admins can delete archive files" ON public.archive_files;

-- Roles are written only by the functions (admin-users, admin-members,
-- admin-invites) and the database's own triggers: never directly.
DROP POLICY IF EXISTS "Admin can insert roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admin can update roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admin can delete roles" ON public.user_roles;

-- A profile's name is written when the account is made, never changed
-- from the browser: it is printed as the author of notes and entries.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

-- Events: the Society's roles read every event (an alumnus every event
-- but the alumni calls), a member on the register the members-only
-- registrations, and every signed-in account what a visitor reads.
DROP POLICY IF EXISTS "Events readable when signed in" ON public.events;
CREATE POLICY "Events readable when signed in" ON public.events
  FOR SELECT TO authenticated
  USING (
    ((SELECT public.is_staff(auth.uid())) AND NOT (SELECT public.is_alumni_only(auth.uid())))
    OR (event_type <> 'alumni_call' AND (
          (SELECT public.is_alumni_only(auth.uid()))
          OR show_on_website
          OR (registration_enabled AND registration_audience <> 'members')
          OR (registration_enabled AND registration_audience = 'members' AND (SELECT public.is_register_member(auth.uid())))))
  );

-- The alumni-call planning stays closed to the alumni, a former advisor
-- included.
DROP POLICY IF EXISTS "step120b alumni call guests, not alumni" ON public.event_alumni;
CREATE POLICY "step120b alumni call guests, not alumni" ON public.event_alumni
  FOR SELECT TO authenticated
  USING ((SELECT public.is_staff(auth.uid())) AND NOT (SELECT public.is_alumni_only(auth.uid())));
DROP POLICY IF EXISTS "step120b alumni call planning, not alumni" ON public.event_alumni_calls;
CREATE POLICY "step120b alumni call planning, not alumni" ON public.event_alumni_calls
  FOR SELECT TO authenticated
  USING ((SELECT public.is_staff(auth.uid())) AND NOT (SELECT public.is_alumni_only(auth.uid())));

-- The website's events: a signed-in account reads the internal ones only
-- as a role of the Society or a member on the register.
CREATE OR REPLACE VIEW public.website_events WITH (security_barrier = true) AS
 SELECT id,
    title,
        CASE
            WHEN event_type = 'alumni_call'::text THEN NULL::date
            ELSE date
        END AS date,
        CASE
            WHEN event_type = 'alumni_call'::text THEN NULL::timestamp with time zone
            ELSE start_at
        END AS start_at,
        CASE
            WHEN event_type = 'alumni_call'::text THEN NULL::timestamp with time zone
            ELSE end_at
        END AS end_at,
    place,
    online,
    moderator,
    guest,
    description,
    poster_url,
    event_type,
    division,
    registration_enabled,
    registration_audience,
    capacity,
    show_on_website,
    in_archive,
    aod_day_id,
    (date::timestamp without time zone AT TIME ZONE 'UTC'::text) < now() AS is_past,
    row_number() OVER (ORDER BY e.date DESC, e.start_at DESC NULLS LAST, id) AS listing_order,
        CASE
            WHEN event_type = 'company_visit'::text THEN interest_closes_at
            ELSE NULL::timestamp with time zone
        END AS interest_closes_at
   FROM events e
  WHERE NOT date_tbc
    AND (event_type <> 'alumni_call'::text OR show_on_website OR registration_enabled AND registration_audience <> 'members'::text)
    AND (public.reads_internal_events()
         OR e.show_on_website
         OR (e.registration_enabled AND e.registration_audience <> 'members'));

-- The application documents are deleted only by the functions, which
-- record it.
DROP POLICY IF EXISTS "Admins can delete application documents" ON storage.objects;

-- ── 5. The Activity Log ───────────────────────────────────────────────
-- Where an entry comes from: 'server' (a function, with the service
-- role), 'database' (a trigger recording a write made with a person's
-- session) or 'browser' (a page asking log_activity itself). A page can
-- no longer insert an entry directly, and no account can push another
-- account's entries out: each keeps its newest 20,000, the whole log its
-- newest 200,000, nothing older than ninety days.
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'server';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_logs_source_check') THEN
    ALTER TABLE public.activity_logs
      ADD CONSTRAINT activity_logs_source_check CHECK (source IN ('server', 'database', 'browser'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS activity_logs_user_source_created_idx ON public.activity_logs (user_id, source, created_at DESC);

DROP POLICY IF EXISTS activity_logs_self_insert ON public.activity_logs;
REVOKE INSERT, UPDATE, DELETE ON public.activity_logs FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_activity(p_action text, p_entity_type text, p_entity_name text DEFAULT NULL::text, p_section text DEFAULT NULL::text, p_subsection text DEFAULT NULL::text, p_entity_id text DEFAULT NULL::text, p_details jsonb DEFAULT NULL::jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_email text;
  v_role  text;
BEGIN
  IF v_uid IS NULL THEN RETURN; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  SELECT role::text INTO v_role
    FROM public.user_roles
   WHERE user_id = v_uid
   ORDER BY public.member_rank(role, COALESCE(division, 'none')) ASC
   LIMIT 1;
  INSERT INTO public.activity_logs
    (user_id, user_email, user_role, action, entity_type, entity_id, entity_name, section, subsection, details, source)
  VALUES
    (v_uid, COALESCE(v_email, ''), COALESCE(v_role, 'member'),
     COALESCE(NULLIF(trim(p_action), ''), 'update'),
     COALESCE(NULLIF(trim(p_entity_type), ''), 'item'),
     CASE WHEN p_entity_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN p_entity_id::uuid ELSE NULL END,
     p_entity_name, p_section, p_subsection, p_details,
     -- Step 128: called by a trigger (audit_client_write), the database
     -- records a write; called by itself, a page asked.
     CASE WHEN pg_trigger_depth() > 0 THEN 'database' ELSE 'browser' END);
END;
$$;

CREATE OR REPLACE FUNCTION public.activity_logs_stamp_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_email   text;
  v_role    text;
  v_low     boolean;
  v_browser boolean;
  v_burst   integer;
BEGIN
  IF v_uid IS NULL OR coalesce(auth.role(), '') = 'service_role' THEN
    NEW.source := 'server';
    RETURN NEW;
  END IF;
  -- Step 128: written with a person's session. Only log_activity, called
  -- by a page, marks an entry 'browser'; anything else a trigger of the
  -- database wrote.
  v_browser := coalesce(NEW.source, '') = 'browser';
  NEW.source := CASE WHEN v_browser THEN 'browser' ELSE 'database' END;
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  SELECT role::text INTO v_role
    FROM public.user_roles
   WHERE user_id = v_uid
   ORDER BY public.member_rank(role, COALESCE(division, 'none')) ASC
   LIMIT 1;

  -- Step 118: never enough entries from one person to push anyone
  -- else's out of the log. Left out quietly; the write itself goes on.
  -- Every new account holds `member` from its first day (handle_new_user),
  -- an applicant `candidate` beside it: a person counts as part of the
  -- Society here only through a role beyond those.
  v_low := NOT EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = v_uid AND role::text NOT IN ('member', 'pending', 'candidate', 'alumni'));
  -- Step 128: what a page asks for itself is held to 600 in ten minutes.
  v_burst := CASE WHEN v_low THEN 120 WHEN v_browser THEN 600 ELSE 3000 END;
  IF (SELECT count(*) FROM (
        SELECT 1 FROM public.activity_logs
         WHERE user_id = v_uid AND created_at > now() - interval '10 minutes'
           AND (v_low OR NOT v_browser OR source = 'browser')
         LIMIT v_burst) recent) >= v_burst THEN
    RETURN NULL;
  END IF;
  IF v_low AND (SELECT count(*) FROM (
        SELECT 1 FROM public.activity_logs WHERE user_id = v_uid LIMIT 2000) kept) >= 2000 THEN
    RETURN NULL;
  END IF;

  NEW.user_id     := v_uid;
  NEW.user_email  := COALESCE(v_email, '');
  NEW.user_role   := COALESCE(v_role, 'member');
  NEW.action      := left(NEW.action, 80);
  NEW.entity_type := left(NEW.entity_type, 100);
  NEW.entity_name := left(NEW.entity_name, 300);
  NEW.section     := left(NEW.section, 120);
  NEW.subsection  := left(NEW.subsection, 120);
  IF NEW.details IS NOT NULL AND pg_column_size(NEW.details) > 16384 THEN
    NEW.details := jsonb_build_object('note', 'Details left out: too long to keep.');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.activity_logs_stamp_identity() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trim_activity_logs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- The Privacy Policy's limit: nothing older than ninety days.
  DELETE FROM public.activity_logs WHERE created_at < now() - interval '90 days';
  -- Checked now and then rather than on every write, so it never slows a
  -- save down. Step 128: an account's own flood removes only its own
  -- older entries (each keeps its newest 20,000); the bound on the whole
  -- log comes after.
  IF random() < 0.01 THEN
    DELETE FROM public.activity_logs a
     USING (SELECT x.id FROM (
              SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS n
                FROM public.activity_logs) x
             WHERE x.n > 20000) d
     WHERE a.id = d.id;
    DELETE FROM public.activity_logs
     WHERE id IN (SELECT id FROM public.activity_logs ORDER BY created_at DESC OFFSET 200000);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.trim_activity_logs() FROM PUBLIC, anon, authenticated;

-- ── 6. The applicant's own application ────────────────────────────────
-- What the status, profile, offer and apply pages read, and nothing the
-- association keeps to itself: no internal status (applicant_visible_status),
-- no call outcome, no reviewer's id, no reminder or selection time. The
-- newest application of the signed-in account, or null. Since Step 128
-- the only way an applicant reads their row (the column grants follow in
-- 20270312090100, applied once the website reads this).
CREATE OR REPLACE FUNCTION public.my_application()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE (
    SELECT jsonb_build_object(
      'id', a.id,
      'user_id', a.user_id,
      'semester_label', a.semester_label,
      'first_name', a.first_name,
      'surname', a.surname,
      'bocconi_id', a.bocconi_id,
      'email', a.email,
      'phone', a.phone,
      'linkedin_url', a.linkedin_url,
      'degree_course', a.degree_course,
      'academic_year', a.academic_year,
      'cv_path', a.cv_path,
      'answer_path', a.answer_path,
      'first_choice', a.first_choice,
      'second_choice', a.second_choice,
      'portfolio_fund', a.portfolio_fund,
      'status', public.applicant_visible_status(a.status, a.offer_sent_at, a.call_invited_at),
      'interview_division', a.interview_division,
      'evaluation_division', a.evaluation_division,
      'evaluation_division_previous', a.evaluation_division_previous,
      'interview_invited_at', a.interview_invited_at,
      'interview_bookings_made', a.interview_bookings_made,
      'call_invited_at', a.call_invited_at,
      'call_bookings_made', a.call_bookings_made,
      'offer_sent_at', a.offer_sent_at,
      'offer_deadline', CASE WHEN a.offer_sent_at IS NOT NULL THEN a.offer_deadline END,
      'offer_role', CASE WHEN a.offer_sent_at IS NOT NULL THEN a.offer_role END,
      'offer_division', CASE WHEN a.offer_sent_at IS NOT NULL THEN a.offer_division END,
      'offer_fee_due', CASE WHEN a.offer_sent_at IS NOT NULL THEN a.offer_fee_due END,
      'offer_withdrawn_at', a.offer_withdrawn_at,
      'withdrawn_at', a.withdrawn_at,
      'declaration_asked', a.declaration_asked,
      'created_at', a.created_at,
      'updated_at', a.updated_at)
      FROM public.applications a
     WHERE a.user_id = auth.uid()
     ORDER BY a.created_at DESC
     LIMIT 1) END;
$$;
REVOKE ALL ON FUNCTION public.my_application() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_application() TO authenticated, service_role;

-- An application received without a session whose account has not yet
-- confirmed its address: shown in Candidates Screening with a Not
-- confirmed mark (the President's decision on S-12).
CREATE OR REPLACE FUNCTION public.applications_unconfirmed(p_ids uuid[])
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id
    FROM public.applications a
    JOIN auth.users u ON u.id = a.user_id
   WHERE a.id = ANY (coalesce(p_ids, ARRAY[]::uuid[]))
     AND u.email_confirmed_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.applications_unconfirmed(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.applications_unconfirmed(uuid[]) TO service_role;

-- ── 7. Security notices ───────────────────────────────────────────────
-- A role changed (Settings > Users, People > Members) or a Role
-- Permissions setting changed: kept here, and one summary goes to the
-- President, the Vice President and the association account an hour
-- after the first change not yet reported, listing every change since.
CREATE TABLE IF NOT EXISTS public.security_notices (
  id             bigserial PRIMARY KEY,
  kind           text NOT NULL CHECK (kind IN ('role', 'permissions')),
  actor_id       uuid,
  actor_name     text,
  summary        text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  digest_sent_at timestamptz
);
GRANT ALL ON public.security_notices TO service_role;
GRANT ALL ON SEQUENCE public.security_notices_id_seq TO service_role;
CREATE INDEX IF NOT EXISTS security_notices_unsent_idx ON public.security_notices (created_at) WHERE digest_sent_at IS NULL;
ALTER TABLE public.security_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_notices FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.security_notices_id_seq FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.security_notice_add(p_kind text, p_actor uuid, p_actor_name text, p_summary text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.security_notices (kind, actor_id, actor_name, summary)
  SELECT p_kind, p_actor, left(nullif(btrim(coalesce(p_actor_name, '')), ''), 160), left(btrim(p_summary), 400)
   WHERE p_kind IN ('role', 'permissions') AND nullif(btrim(coalesce(p_summary, '')), '') IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.security_notice_add(text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_notice_add(text, uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.process_security_digest()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_first timestamptz;
  v_last  timestamptz;
  v_ids   bigint[];
  v_n     integer;
  v_lines text;
  v_when  text;
  v_sent  integer := 0;
  r       record;
BEGIN
  -- Two-step confirmation keeps its codes and approvals a day after they lapse.
  DELETE FROM public.step_up_codes WHERE expires_at < now() - interval '1 day';
  DELETE FROM public.step_up_grants WHERE expires_at < now() - interval '1 day';

  SELECT min(created_at) INTO v_first FROM public.security_notices WHERE digest_sent_at IS NULL;
  IF v_first IS NULL OR v_first > now() - interval '1 hour' THEN
    RETURN 0;
  END IF;

  SELECT array_agg(id ORDER BY created_at, id) INTO v_ids
    FROM (SELECT id, created_at FROM public.security_notices
           WHERE digest_sent_at IS NULL
           ORDER BY created_at, id
           FOR UPDATE SKIP LOCKED) c;
  IF v_ids IS NULL THEN
    RETURN 0;
  END IF;
  v_n := cardinality(v_ids);
  SELECT min(created_at), max(created_at) INTO v_first, v_last FROM public.security_notices WHERE id = ANY (v_ids);

  SELECT string_agg(public.security_html(
           to_char(n.created_at AT TIME ZONE 'Europe/Rome', 'HH24:MI') || ' · ' || n.summary
           || CASE WHEN n.actor_name IS NOT NULL THEN ' (by ' || n.actor_name || ')' ELSE '' END),
         '<br />' ORDER BY n.created_at, n.id)
    INTO v_lines
    FROM (SELECT * FROM public.security_notices WHERE id = ANY (v_ids) ORDER BY created_at, id LIMIT 200) n;
  IF v_n > 200 THEN
    v_lines := v_lines || '<br />' || public.security_html(format('and %s more, listed in the Activity Log.', v_n - 200));
  END IF;

  v_when := CASE
    WHEN date_trunc('minute', v_first) = date_trunc('minute', v_last)
      THEN 'at ' || to_char(v_first AT TIME ZONE 'Europe/Rome', 'HH24:MI "on" FMDD FMMonth YYYY')
    WHEN (v_first AT TIME ZONE 'Europe/Rome')::date = (v_last AT TIME ZONE 'Europe/Rome')::date
      THEN 'between ' || to_char(v_first AT TIME ZONE 'Europe/Rome', 'HH24:MI') || ' and '
           || to_char(v_last AT TIME ZONE 'Europe/Rome', 'HH24:MI "on" FMDD FMMonth YYYY')
    ELSE 'between ' || to_char(v_first AT TIME ZONE 'Europe/Rome', 'HH24:MI "on" FMDD FMMonth') || ' and '
         || to_char(v_last AT TIME ZONE 'Europe/Rome', 'HH24:MI "on" FMDD FMMonth YYYY') END;

  UPDATE public.security_notices SET digest_sent_at = now() WHERE id = ANY (v_ids);

  FOR r IN
    SELECT DISTINCT ON (lower(btrim(x.email))) btrim(x.email) AS email
      FROM (
        SELECT u.email FROM public.user_roles ur JOIN auth.users u ON u.id = ur.user_id
         WHERE ur.role::text IN ('president', 'vice_president')
        UNION ALL
        SELECT 'as.minerva@unibocconi.it'
      ) x
     WHERE nullif(btrim(coalesce(x.email, '')), '') IS NOT NULL
     ORDER BY lower(btrim(x.email))
  LOOP
    PERFORM public.enqueue_app_email('ws_security_digest', r.email, jsonb_build_object(
      'changes_count', CASE WHEN v_n = 1 THEN 'One change was' ELSE v_n || ' changes were' END,
      'when', v_when,
      'changes_html', v_lines));
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;
REVOKE ALL ON FUNCTION public.process_security_digest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_security_digest() TO service_role;

-- ── 8. Two-step confirmation ──────────────────────────────────────────
-- Before a change of roles or Role Permissions, an invitation, the
-- deletion of a user or the erasure of an application, the President,
-- the Vice President, the association account and anyone who turned it
-- on in My Profile confirm with a six-digit code sent to their own
-- sign-in address (the step-up function). The approval lasts two hours
-- on that sign-in. Codes are kept hashed; nothing here is readable from
-- the browser.
CREATE TABLE IF NOT EXISTS public.step_up_codes (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code_hash  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  attempts   integer NOT NULL DEFAULT 0,
  used_at    timestamptz
);
GRANT ALL ON public.step_up_codes TO service_role;
GRANT ALL ON SEQUENCE public.step_up_codes_id_seq TO service_role;
CREATE INDEX IF NOT EXISTS step_up_codes_user_idx ON public.step_up_codes (user_id, created_at DESC);
ALTER TABLE public.step_up_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.step_up_codes FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.step_up_codes_id_seq FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.step_up_grants (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id text,
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
GRANT ALL ON public.step_up_grants TO service_role;
GRANT ALL ON SEQUENCE public.step_up_grants_id_seq TO service_role;
CREATE INDEX IF NOT EXISTS step_up_grants_user_idx ON public.step_up_grants (user_id, expires_at DESC);
ALTER TABLE public.step_up_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.step_up_grants FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.step_up_grants_id_seq FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.two_step_optins (
  user_id    uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  enabled_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.two_step_optins TO service_role;
ALTER TABLE public.two_step_optins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.two_step_optins FROM anon, authenticated;

-- Must this account confirm a sensitive change with a code?
CREATE OR REPLACE FUNCTION public.step_up_required(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (SELECT 1 FROM public.user_roles ur
                WHERE ur.user_id = uid AND ur.role::text IN ('admin', 'president', 'vice_president'))
    OR EXISTS (SELECT 1 FROM public.two_step_optins o WHERE o.user_id = uid));
$$;

-- May it make one now? Yes when no code is asked of it, or when it
-- confirmed one in the last two hours on this sign-in (the session of
-- the request, or the one a function passes).
CREATE OR REPLACE FUNCTION public.step_up_ok(uid uuid, p_session text DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    NOT public.step_up_required(uid)
    OR EXISTS (
      SELECT 1 FROM public.step_up_grants g
       WHERE g.user_id = uid AND g.expires_at > now()
         AND (g.session_id IS NULL
              OR g.session_id = coalesce(p_session, nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'))));
$$;
REVOKE ALL ON FUNCTION public.step_up_required(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.step_up_ok(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.step_up_required(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.step_up_ok(uuid, text) TO service_role;

-- Role Permissions: no advisor role to change, a code before a change, and
-- every change told in the next security summary.
CREATE OR REPLACE FUNCTION public.role_access_apply(p_changes jsonb, p_undo_of bigint DEFAULT NULL::bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_name    text;
  c         jsonb;
  v_role    text;
  v_res     text;
  v_level   text;
  v_rule    text;
  v_default text;
  v_now     text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  IF NOT public.role_access_can_edit(v_uid) THEN
    RAISE EXCEPTION 'Only the President and the association account change permissions' USING ERRCODE = '42501';
  END IF;
  -- Step 128: a change of permissions asks for the six-digit code sent by
  -- email, once every two hours on the same sign-in (step-up).
  IF NOT public.step_up_ok(v_uid) THEN
    RAISE EXCEPTION 'STEP_UP_REQUIRED' USING ERRCODE = '42501',
      HINT = 'Confirm with the six-digit code sent to your email.';
  END IF;
  IF p_changes IS NULL OR jsonb_typeof(p_changes) <> 'array' OR jsonb_array_length(p_changes) = 0 OR jsonb_array_length(p_changes) > 500 THEN
    RAISE EXCEPTION 'There is nothing to change' USING ERRCODE = '22023';
  END IF;

  -- Every change is checked before any is written.
  FOR c IN SELECT * FROM jsonb_array_elements(p_changes) LOOP
    v_role := c ->> 'role';
    v_res := c ->> 'resource';
    v_level := c ->> 'level';
    IF v_role IS NULL OR v_res IS NULL OR v_level IS NULL THEN
      RAISE EXCEPTION 'A change is incomplete' USING ERRCODE = '22023';
    END IF;
    IF v_role <> ALL (ARRAY['vice_president', 'head_of_asset_management', 'head_of_division', 'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst', 'alumni']) THEN
      RAISE EXCEPTION 'The role % cannot be changed', v_role USING ERRCODE = '22023';
    END IF;
    v_rule := public.ws_page_rule(v_res);
    IF v_rule IS NULL THEN
      RAISE EXCEPTION 'The page % cannot be changed', v_res USING ERRCODE = '22023';
    END IF;
    IF v_level NOT IN ('none', 'view', 'manage') THEN
      RAISE EXCEPTION 'Unknown level %', v_level USING ERRCODE = '22023';
    END IF;
    IF v_rule = 'view_max' AND v_level = 'manage' THEN
      RAISE EXCEPTION 'Role Permissions can be shown or hidden, never given in full' USING ERRCODE = '22023';
    END IF;
    IF v_rule = 'hide' THEN
      v_default := coalesce((SELECT d.level FROM public.role_access_defaults d WHERE d.role = v_role AND d.resource = v_res), 'none');
      IF public.ws_level_rank(v_level) > public.ws_level_rank(v_default) THEN
        RAISE EXCEPTION '% can only be lowered or given back for this role', public.ws_page_label(v_res) USING ERRCODE = '22023';
      END IF;
    END IF;
  END LOOP;

  v_name := coalesce(
    (SELECT nullif(btrim(concat_ws(' ', m.first_name, m.surname)), '') FROM public.members m WHERE m.user_id = v_uid LIMIT 1),
    (SELECT nullif(btrim(p.full_name), '') FROM public.profiles p WHERE p.id = v_uid),
    'The association account');

  FOR c IN SELECT * FROM jsonb_array_elements(p_changes) LOOP
    v_role := c ->> 'role';
    v_res := c ->> 'resource';
    v_level := c ->> 'level';
    v_default := coalesce((SELECT d.level FROM public.role_access_defaults d WHERE d.role = v_role AND d.resource = v_res), 'none');
    v_now := public.ws_role_level(v_role, v_res);
    CONTINUE WHEN v_now = v_level;
    IF v_level = v_default THEN
      DELETE FROM public.role_access_changes WHERE role = v_role AND resource = v_res;
    ELSE
      INSERT INTO public.role_access_changes (role, resource, level, changed_by, changed_at)
      VALUES (v_role, v_res, v_level, v_uid, now())
      ON CONFLICT (role, resource) DO UPDATE
        SET level = EXCLUDED.level, changed_by = EXCLUDED.changed_by, changed_at = EXCLUDED.changed_at;
    END IF;
    INSERT INTO public.role_access_history (role, resource, from_level, to_level, summary, changed_by, changed_by_name, undo_of)
    VALUES (v_role, v_res, v_now, v_level,
            left(format('%s · %s: %s to %s', public.ws_role_label(v_role), public.ws_page_label(v_res),
                        CASE v_now WHEN 'manage' THEN 'Full' WHEN 'view' THEN 'View' ELSE 'Hidden' END,
                        CASE v_level WHEN 'manage' THEN 'Full' WHEN 'view' THEN 'View' ELSE 'Hidden' END), 300),
            v_uid, v_name, p_undo_of);
    -- Step 128: told to the President, the Vice President and the
    -- association account in the next security summary.
    PERFORM public.security_notice_add('permissions', v_uid, v_name,
      format('Role Permissions, %s · %s: %s to %s', public.ws_role_label(v_role), public.ws_page_label(v_res),
             CASE v_now WHEN 'manage' THEN 'Full' WHEN 'view' THEN 'View' ELSE 'Hidden' END,
             CASE v_level WHEN 'manage' THEN 'Full' WHEN 'view' THEN 'View' ELSE 'Hidden' END));
  END LOOP;

  RETURN public.role_access_overview();
END;
$$;

-- ── 9. Public counts, storage and smaller fixes ───────────────────────

-- The website's search knows the fifty alumni the Alumni page shows, no
-- more (PUBLIC_ALUMNI_SHOWN).
CREATE OR REPLACE FUNCTION public.public_people_index()
RETURNS TABLE(kind text, id uuid, tokens text[])
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'member'::text, t.id, public.person_tokens(COALESCE(t.name, '') || ' ' || COALESCE(t.surname, ''))
    FROM public.team_members t
  UNION ALL
  SELECT 'alumni'::text, a.id, public.person_tokens(COALESCE(a.name, '') || ' ' || COALESCE(a.surname, ''))
    FROM (SELECT id, name, surname FROM public.alumni
           ORDER BY graduation_year DESC, surname ASC, name ASC LIMIT 50) a;
$$;

-- A filtered count of alumni below three is not given (null, shown as
-- "fewer than 3"), so a count can never confirm where one person works.
-- The unfiltered total is given as before.
CREATE OR REPLACE FUNCTION public.public_alumni_filter_count(p_job_area text DEFAULT NULL::text, p_company text DEFAULT NULL::text, p_city text DEFAULT NULL::text)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN (p_job_area IS NOT NULL OR p_company IS NOT NULL OR p_city IS NOT NULL) AND c.n < 3 THEN NULL ELSE c.n END
    FROM (SELECT count(*)::integer AS n
            FROM public.alumni
           WHERE (p_job_area IS NULL OR job_area = p_job_area)
             AND (p_company  IS NULL OR company  = p_company)
             AND (p_city     IS NULL OR city     = p_city)) c;
$$;

CREATE OR REPLACE FUNCTION public.public_alumni_match_count(p_career_area text DEFAULT NULL::text, p_company text DEFAULT NULL::text, p_city text DEFAULT NULL::text)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN (p_career_area IS NOT NULL OR p_company IS NOT NULL OR p_city IS NOT NULL) AND c.n < 3 THEN NULL ELSE c.n END
    FROM (SELECT count(*)::integer AS n
            FROM public.alumni
           WHERE (p_career_area IS NULL OR career_area = p_career_area)
             AND (p_company     IS NULL OR company     = p_company)
             AND (p_city        IS NULL OR city        = p_city)) c;
$$;

-- Which roles open a page is the database's own question, asked inside
-- its functions; nobody signed in asks it directly.
REVOKE ALL ON FUNCTION public.ws_view_roles(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ws_view_roles_default(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ws_view_roles(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.ws_view_roles_default(text) TO service_role;

-- File types and sizes, where the buckets exist and set none: posters
-- are JPG, PNG or PDF up to 10 MB (EventCreate, AlumniCallDialog), the
-- application documents PDFs up to 10 MB (submit-application).
-- Bucket settings applied separately with Cloud storage tools.
-- Bucket settings applied separately with Cloud storage tools.

-- ── Who may run what this migration replaced: exactly its callers, as before ──
REVOKE ALL ON FUNCTION public.reads_internal_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reads_internal_events() TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sees_event_places(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sees_event_places(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.plans_alumni_calls(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plans_alumni_calls(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.roster_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.roster_access(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.time_machine_for(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.time_machine_for(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.people_overview_for(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.people_overview_for(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.person_record_for(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.person_record_for(uuid, text, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.member_directory_reader(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_directory_reader(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.member_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_directory() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.member_benefits() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_benefits() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.reveal_member_benefit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_member_benefit(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.event_reminder_recipients(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_reminder_recipients(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.commitment_launch(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commitment_launch(text, text, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.workspace_member_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_member_count() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.ws_resource_file_open(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ws_resource_file_open(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.log_activity(text, text, text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_activity(text, text, text, text, text, text, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.role_access_apply(jsonb, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.role_access_apply(jsonb, bigint) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.public_people_index() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_people_index() TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.public_alumni_filter_count(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_alumni_filter_count(text, text, text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.public_alumni_match_count(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_alumni_match_count(text, text, text) TO anon, authenticated, service_role;

-- ── 10. The two emails, as transactional-emails.ts renders them ───────

INSERT INTO public.auto_email_templates (key, name, subject, body, connected, optout_topic, trigger_description, recipient_description, schedule_description, send_window)
VALUES ('ws_security_code', $s128n$Workspace · two-step confirmation code$s128n$, $s128s$Your Workspace security code | Minerva IMS$s128s$, $s128b$<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>Your Workspace security code | Minerva IMS</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>body,table,td,p,a{font-family:Calibri,Arial,sans-serif!important;}</style><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0;}
img{border:0;-ms-interpolation-mode:bicubic;}
a{color:#1F0F4D;}
.m-logo-d{display:none;max-height:0;overflow:hidden;mso-hide:all;}
@media only screen and (max-width:620px){
  .m-shell{width:100%!important;}
  .m-pad{padding-left:22px!important;padding-right:22px!important;}
  .m-h1{font-size:25px!important;}
  .m-sc{font-size:11px!important;letter-spacing:.1em!important;}
  .m-btn-t{width:100%!important;}
  .m-btn-a{display:block!important;text-align:center!important;}
  .m-kv-l,.m-kv-v{display:block!important;width:auto!important;padding-left:0!important;}
  .m-kv-l{padding-bottom:0!important;}
  .m-kv-v{padding-top:2px!important;}
  .m-nowrap-s{font-size:15px!important;}
  .m-stack-s{display:block!important;}
  .m-stack-s .m-dot{display:none!important;}
}
@media (prefers-color-scheme:dark){
  .m-page{background:#0D0D0D!important;}
  .m-box{background:#262626!important;}
  .m-ink{color:#F2F2F2!important;}
  .m-muted{color:#A6A6A6!important;}
  .m-line{border-color:#333333!important;}
  .m-rule{border-color:#6F54DE!important;}
  .m-link,.m-ink a,.m-muted a{color:#A99ED6!important;}
  .m-btn,.m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;color:#FFFFFF!important;}
  .m-logo-l{display:none!important;}
  .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
}
[data-ogsc] .m-ink{color:#F2F2F2!important;}
[data-ogsc] .m-muted{color:#A6A6A6!important;}
[data-ogsc] .m-link,[data-ogsc] .m-ink a,[data-ogsc] .m-muted a{color:#A99ED6!important;}
[data-ogsc] .m-logo-l{display:none!important;}
[data-ogsc] .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
[data-ogsb] .m-page{background:#0D0D0D!important;}
[data-ogsb] .m-box{background:#262626!important;}
[data-ogsb] .m-btn,[data-ogsb] .m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;}
[data-ogsb] .m-rule{border-color:#6F54DE!important;}
[data-ogsb] .m-line{border-color:#333333!important;}
</style>
</head>
<body class="m-page" data-mims-layout="2" style="margin:0;padding:0;background:#FFFFFF;">
<div class="m-pre" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">Your six-digit code to confirm a change in the Minerva Workspace. It works for the next 10 minutes.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-page" style="background:#FFFFFF;"><tr><td align="center" style="padding:0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="m-shell m-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;margin:0 auto;">
<tr><td class="m-pad" align="center" style="padding:34px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center"><img class="m-logo-l" src="https://minervaims.org/email/minerva-logo-light.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /><!--[if !mso]><!--><div class="m-logo-d" style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><img src="https://minervaims.org/email/minerva-logo-dark.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /></div><!--<![endif]--></td></tr></table><p class="m-ink m-sc" style="margin:12px 0 0;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:13px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;color:#1F0F4D;"><span class="m-ink" style="color:#1F0F4D;">Minerva Investment Management Society</span></p></td></tr>
<tr><td class="m-pad" style="padding:22px 40px 0;"><div class="m-rule" style="border-top:1px solid #1F0F4D;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="m-pad" style="padding:28px 40px 4px;"><h1 class="m-h1 m-ink" style="margin:0 0 18px;font-family:'Times New Roman',Times,Georgia,serif;font-size:28px;line-height:1.25;font-weight:400;color:#141414;">Your security code</h1></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Dear {{first_name}},</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Enter this code in the Workspace to confirm the change you are making. It works once, for the next 10 minutes.</p></td></tr>
<tr><td class="m-pad" style="padding:4px 40px 22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="m-rule" style="border-left:2px solid #1F0F4D;padding:2px 0 2px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="m-kv-l m-muted" valign="top" style="width:104px;padding:6px 12px 6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#737373;">Code</td><td class="m-kv-v m-ink" valign="top" style="padding:6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#141414;"><strong style="font-size:24px;letter-spacing:.2em;">{{code}}</strong></td></tr></table></td></tr></table></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-muted" style="margin:0 0 10px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#737373;">Once you have entered it, the Workspace does not ask again for two hours. If you did not ask for this code, someone may know your password: change it now from the sign-in page and tell the President.</p></td></tr>
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Kind regards,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Operations Team</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s128b$, true, NULL, $s128t$A President, a Vice President, the association account or anyone who turned on two-step confirmation asks for a code before changing a role or Role Permissions, sending an invitation, deleting a user or erasing an application.$s128t$, $s128r$The account that asked, at its own sign-in address.$s128r$, $s128w$At once; the code works once, for 10 minutes.$s128w$, 'immediate')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.auto_email_templates (key, name, subject, body, connected, optout_topic, trigger_description, recipient_description, schedule_description, send_window)
VALUES ('ws_security_digest', $s128n$Workspace · security summary$s128n$, $s128s$Security summary: roles and permissions changed | Minerva IMS$s128s$, $s128b$<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>Security summary: roles and permissions changed | Minerva IMS</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>body,table,td,p,a{font-family:Calibri,Arial,sans-serif!important;}</style><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0;}
img{border:0;-ms-interpolation-mode:bicubic;}
a{color:#1F0F4D;}
.m-logo-d{display:none;max-height:0;overflow:hidden;mso-hide:all;}
@media only screen and (max-width:620px){
  .m-shell{width:100%!important;}
  .m-pad{padding-left:22px!important;padding-right:22px!important;}
  .m-h1{font-size:25px!important;}
  .m-sc{font-size:11px!important;letter-spacing:.1em!important;}
  .m-btn-t{width:100%!important;}
  .m-btn-a{display:block!important;text-align:center!important;}
  .m-kv-l,.m-kv-v{display:block!important;width:auto!important;padding-left:0!important;}
  .m-kv-l{padding-bottom:0!important;}
  .m-kv-v{padding-top:2px!important;}
  .m-nowrap-s{font-size:15px!important;}
  .m-stack-s{display:block!important;}
  .m-stack-s .m-dot{display:none!important;}
}
@media (prefers-color-scheme:dark){
  .m-page{background:#0D0D0D!important;}
  .m-box{background:#262626!important;}
  .m-ink{color:#F2F2F2!important;}
  .m-muted{color:#A6A6A6!important;}
  .m-line{border-color:#333333!important;}
  .m-rule{border-color:#6F54DE!important;}
  .m-link,.m-ink a,.m-muted a{color:#A99ED6!important;}
  .m-btn,.m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;color:#FFFFFF!important;}
  .m-logo-l{display:none!important;}
  .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
}
[data-ogsc] .m-ink{color:#F2F2F2!important;}
[data-ogsc] .m-muted{color:#A6A6A6!important;}
[data-ogsc] .m-link,[data-ogsc] .m-ink a,[data-ogsc] .m-muted a{color:#A99ED6!important;}
[data-ogsc] .m-logo-l{display:none!important;}
[data-ogsc] .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
[data-ogsb] .m-page{background:#0D0D0D!important;}
[data-ogsb] .m-box{background:#262626!important;}
[data-ogsb] .m-btn,[data-ogsb] .m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;}
[data-ogsb] .m-rule{border-color:#6F54DE!important;}
[data-ogsb] .m-line{border-color:#333333!important;}
</style>
</head>
<body class="m-page" data-mims-layout="2" style="margin:0;padding:0;background:#FFFFFF;">
<div class="m-pre" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">The changes to roles and to Role Permissions made in the Workspace in the last hour.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-page" style="background:#FFFFFF;"><tr><td align="center" style="padding:0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="m-shell m-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;margin:0 auto;">
<tr><td class="m-pad" align="center" style="padding:34px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center"><img class="m-logo-l" src="https://minervaims.org/email/minerva-logo-light.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /><!--[if !mso]><!--><div class="m-logo-d" style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><img src="https://minervaims.org/email/minerva-logo-dark.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /></div><!--<![endif]--></td></tr></table><p class="m-ink m-sc" style="margin:12px 0 0;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:13px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;color:#1F0F4D;"><span class="m-ink" style="color:#1F0F4D;">Minerva Investment Management Society</span></p></td></tr>
<tr><td class="m-pad" style="padding:22px 40px 0;"><div class="m-rule" style="border-top:1px solid #1F0F4D;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="m-pad" style="padding:28px 40px 4px;"><h1 class="m-h1 m-ink" style="margin:0 0 18px;font-family:'Times New Roman',Times,Georgia,serif;font-size:28px;line-height:1.25;font-weight:400;color:#141414;">Changes to roles and permissions</h1></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Dear {{first_name}},</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">{{changes_count}} made in the Workspace {{when}}, Rome time:</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">{{changes_html}}</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-muted" style="margin:0 0 10px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#737373;">If you do not recognise one of them, open the Activity Log and ask the person who made it. If nobody did, change the password of the account it names and tell the President at once.</p></td></tr>
<tr><td class="m-pad" style="padding:6px 40px 22px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" class="m-btn-t"><tr><td class="m-btn" bgcolor="#1F0F4D" style="background:#1F0F4D;"><a class="m-btn-a" href="https://minervaims.org/workspace/settings/activity-log" style="display:inline-block;padding:13px 24px;border:1px solid #1F0F4D;background:#1F0F4D;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none;">Open the Activity Log</a></td></tr></table></td></tr>
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Kind regards,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Operations Team</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s128b$, true, NULL, $s128t$A role is changed in Settings, Users or People, Members, or a Role Permissions setting is changed, and an hour has passed since the first change not yet reported.$s128t$, $s128r$The President, the Vice President and the association account.$s128r$, $s128w$One summary an hour after the first unreported change, listing every change since.$s128w$, 'immediate')
ON CONFLICT (key) DO NOTHING;

-- The summary is looked for every five minutes: it goes between sixty
-- and sixty-five minutes after the first change not yet reported.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN PERFORM cron.unschedule('process_security_digest'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule('process_security_digest', '*/5 * * * *', $cron$SELECT public.process_security_digest()$cron$);
  END IF;
END $$;

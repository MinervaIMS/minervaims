-- =====================================================================
-- STEP 124: WHAT A ROLE CAN DO, CHANGED FROM SETTINGS > ROLE PERMISSIONS
-- ---------------------------------------------------------------------
-- The President and the association account can now change, for a role,
-- the level of a page (Hidden, View or Full) from the workspace. The
-- code's table (src/lib/access/matrix.ts) stays the default; the database
-- keeps only the cells that differ from it, with their history, and every
-- layer applies them the same way: the workspace's menu and pages
-- (useAccess), every edge function (supabase/functions/_shared/access.ts)
-- and the database below.
--
-- 1. public.role_access_defaults: the code's levels for the roles and
--    pages that can change, written from the code (scripts/step124.test.mjs
--    recomputes them). A copy of code, no user data: rebuilt on every run.
-- 2. public.role_access_changes: the changed cells (closed to the
--    browser; read through the functions below).
-- 3. public.role_access_history: every change, who made it and when; each
--    one recorded in the Activity Log by the audit trigger.
-- 4. Helpers: a role's canonical name, its stored aliases, a level's rank,
--    a page's rule, a role's level on a page with the change applied.
-- 5. The database's access answers follow the changes, and answer exactly
--    as before for any role and page nobody changed:
--      ws_view_roles (today's lists kept in ws_view_roles_default),
--      can_manage_calendar, sees_event_places, plans_alumni_calls,
--      members_full_read, member_division_read, roster_access.
-- 6. The workspace's calls: my_role_access (the caller's own roles'
--    changes), role_access_overview (the changes and the history, for the
--    readers of Role Permissions), role_access_apply and role_access_undo
--    (the President and the association account only, every rule of
--    src/lib/access/role-access.ts checked again here).
--
-- No existing row is read, written or deleted outside the three new
-- tables. Safe to run twice.
-- =====================================================================

-- 1. ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_access_defaults (
  role     text NOT NULL,
  resource text NOT NULL,
  level    text NOT NULL CHECK (level IN ('view', 'edit', 'manage')),
  PRIMARY KEY (role, resource)
);
ALTER TABLE public.role_access_defaults ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.role_access_defaults FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.role_access_defaults TO service_role;

WITH v(role, resource, level) AS (VALUES
  ('vice_president', 'applications-form', 'manage'),
  ('vice_president', 'applications-website', 'manage'),
  ('vice_president', 'calendar', 'manage'),
  ('vice_president', 'career-brainteasers', 'manage'),
  ('vice_president', 'career-cl', 'manage'),
  ('vice_president', 'career-cv', 'manage'),
  ('vice_president', 'career-gmat', 'view'),
  ('vice_president', 'career-gpa', 'view'),
  ('vice_president', 'career-ib', 'manage'),
  ('vice_president', 'career-linkedin', 'manage'),
  ('vice_president', 'career-smart', 'view'),
  ('vice_president', 'events-alumni-calls', 'manage'),
  ('vice_president', 'events-archive', 'manage'),
  ('vice_president', 'events-attendance', 'manage'),
  ('vice_president', 'events-create', 'manage'),
  ('vice_president', 'events-forms', 'manage'),
  ('vice_president', 'events-mine', 'view'),
  ('vice_president', 'events-on-display', 'manage'),
  ('vice_president', 'ops-auto-emails', 'view'),
  ('vice_president', 'ops-docs', 'manage'),
  ('vice_president', 'ops-external', 'manage'),
  ('vice_president', 'ops-fee', 'manage'),
  ('vice_president', 'ops-forms', 'manage'),
  ('vice_president', 'ops-newsletter', 'view'),
  ('vice_president', 'ops-treasury', 'manage'),
  ('vice_president', 'people-alumni', 'view'),
  ('vice_president', 'people-invites', 'manage'),
  ('vice_president', 'people-members', 'manage'),
  ('vice_president', 'people-network', 'manage'),
  ('vice_president', 'people-rosters', 'manage'),
  ('vice_president', 'reports-archive', 'manage'),
  ('vice_president', 'reports-divisions', 'manage'),
  ('vice_president', 'reports-funds', 'manage'),
  ('vice_president', 'reports-templates', 'manage'),
  ('vice_president', 'reports-upload', 'manage'),
  ('vice_president', 'settings-certificates', 'manage'),
  ('vice_president', 'settings-roles', 'view'),
  ('vice_president', 'smm-ads', 'manage'),
  ('vice_president', 'smm-brand', 'manage'),
  ('vice_president', 'smm-editorial', 'manage'),
  ('vice_president', 'smm-graphics', 'manage'),
  ('vice_president', 'smm-ig', 'manage'),
  ('vice_president', 'smm-li', 'manage'),
  ('vice_president', 'smm-other', 'manage'),
  ('vice_president', 'website-faqs', 'manage'),
  ('vice_president', 'website-history', 'manage'),
  ('vice_president', 'website-pages', 'view'),
  ('vice_president', 'website-partnerships', 'manage'),
  ('vice_president', 'website-readings', 'manage'),
  ('vice_president', 'website-testimonials', 'manage'),
  ('head_of_asset_management', 'applications-form', 'manage'),
  ('head_of_asset_management', 'calendar', 'view'),
  ('head_of_asset_management', 'career-brainteasers', 'view'),
  ('head_of_asset_management', 'career-cl', 'view'),
  ('head_of_asset_management', 'career-cv', 'view'),
  ('head_of_asset_management', 'career-gmat', 'view'),
  ('head_of_asset_management', 'career-gpa', 'view'),
  ('head_of_asset_management', 'career-ib', 'view'),
  ('head_of_asset_management', 'career-linkedin', 'view'),
  ('head_of_asset_management', 'career-smart', 'view'),
  ('head_of_asset_management', 'events-alumni-calls', 'manage'),
  ('head_of_asset_management', 'events-archive', 'view'),
  ('head_of_asset_management', 'events-attendance', 'view'),
  ('head_of_asset_management', 'events-mine', 'view'),
  ('head_of_asset_management', 'events-on-display', 'view'),
  ('head_of_asset_management', 'ops-docs', 'view'),
  ('head_of_asset_management', 'ops-external', 'view'),
  ('head_of_asset_management', 'ops-treasury', 'view'),
  ('head_of_asset_management', 'people-alumni', 'view'),
  ('head_of_asset_management', 'people-members', 'view'),
  ('head_of_asset_management', 'people-network', 'view'),
  ('head_of_asset_management', 'people-rosters', 'view'),
  ('head_of_asset_management', 'reports-archive', 'manage'),
  ('head_of_asset_management', 'reports-divisions', 'manage'),
  ('head_of_asset_management', 'reports-funds', 'manage'),
  ('head_of_asset_management', 'reports-templates', 'manage'),
  ('head_of_asset_management', 'reports-upload', 'manage'),
  ('head_of_asset_management', 'smm-ads', 'view'),
  ('head_of_asset_management', 'smm-brand', 'view'),
  ('head_of_asset_management', 'smm-editorial', 'view'),
  ('head_of_asset_management', 'smm-graphics', 'view'),
  ('head_of_asset_management', 'smm-ig', 'view'),
  ('head_of_asset_management', 'smm-li', 'view'),
  ('head_of_asset_management', 'smm-other', 'view'),
  ('head_of_asset_management', 'website-readings', 'manage'),
  ('head_of_division', 'applications-form', 'manage'),
  ('head_of_division', 'calendar', 'view'),
  ('head_of_division', 'career-brainteasers', 'view'),
  ('head_of_division', 'career-cl', 'view'),
  ('head_of_division', 'career-cv', 'view'),
  ('head_of_division', 'career-gmat', 'view'),
  ('head_of_division', 'career-gpa', 'view'),
  ('head_of_division', 'career-ib', 'view'),
  ('head_of_division', 'career-linkedin', 'view'),
  ('head_of_division', 'career-smart', 'view'),
  ('head_of_division', 'events-alumni-calls', 'manage'),
  ('head_of_division', 'events-archive', 'view'),
  ('head_of_division', 'events-attendance', 'view'),
  ('head_of_division', 'events-mine', 'view'),
  ('head_of_division', 'events-on-display', 'view'),
  ('head_of_division', 'ops-docs', 'view'),
  ('head_of_division', 'ops-external', 'view'),
  ('head_of_division', 'ops-treasury', 'view'),
  ('head_of_division', 'people-alumni', 'view'),
  ('head_of_division', 'people-members', 'view'),
  ('head_of_division', 'people-network', 'view'),
  ('head_of_division', 'people-rosters', 'view'),
  ('head_of_division', 'reports-archive', 'manage'),
  ('head_of_division', 'reports-divisions', 'manage'),
  ('head_of_division', 'reports-funds', 'manage'),
  ('head_of_division', 'reports-templates', 'manage'),
  ('head_of_division', 'reports-upload', 'manage'),
  ('head_of_division', 'website-readings', 'manage'),
  ('portfolio_manager', 'calendar', 'view'),
  ('portfolio_manager', 'career-brainteasers', 'view'),
  ('portfolio_manager', 'career-cl', 'view'),
  ('portfolio_manager', 'career-cv', 'view'),
  ('portfolio_manager', 'career-gmat', 'view'),
  ('portfolio_manager', 'career-gpa', 'view'),
  ('portfolio_manager', 'career-ib', 'view'),
  ('portfolio_manager', 'career-linkedin', 'view'),
  ('portfolio_manager', 'career-smart', 'view'),
  ('portfolio_manager', 'events-archive', 'view'),
  ('portfolio_manager', 'events-mine', 'view'),
  ('portfolio_manager', 'events-on-display', 'view'),
  ('portfolio_manager', 'people-alumni', 'view'),
  ('portfolio_manager', 'people-members', 'view'),
  ('portfolio_manager', 'people-rosters', 'view'),
  ('portfolio_manager', 'reports-archive', 'view'),
  ('portfolio_manager', 'reports-funds', 'manage'),
  ('portfolio_manager', 'reports-templates', 'manage'),
  ('portfolio_manager', 'website-readings', 'manage'),
  ('team_leader', 'calendar', 'view'),
  ('team_leader', 'career-brainteasers', 'view'),
  ('team_leader', 'career-cl', 'view'),
  ('team_leader', 'career-cv', 'view'),
  ('team_leader', 'career-gmat', 'view'),
  ('team_leader', 'career-gpa', 'view'),
  ('team_leader', 'career-ib', 'view'),
  ('team_leader', 'career-linkedin', 'view'),
  ('team_leader', 'career-smart', 'view'),
  ('team_leader', 'events-archive', 'view'),
  ('team_leader', 'events-mine', 'view'),
  ('team_leader', 'events-on-display', 'view'),
  ('team_leader', 'people-alumni', 'view'),
  ('team_leader', 'people-members', 'view'),
  ('team_leader', 'people-rosters', 'view'),
  ('team_leader', 'reports-archive', 'view'),
  ('team_leader', 'reports-templates', 'manage'),
  ('team_leader', 'website-readings', 'manage'),
  ('senior_analyst', 'calendar', 'view'),
  ('senior_analyst', 'career-brainteasers', 'view'),
  ('senior_analyst', 'career-cl', 'view'),
  ('senior_analyst', 'career-cv', 'view'),
  ('senior_analyst', 'career-gmat', 'view'),
  ('senior_analyst', 'career-gpa', 'view'),
  ('senior_analyst', 'career-ib', 'view'),
  ('senior_analyst', 'career-linkedin', 'view'),
  ('senior_analyst', 'career-smart', 'view'),
  ('senior_analyst', 'events-archive', 'view'),
  ('senior_analyst', 'events-mine', 'view'),
  ('senior_analyst', 'events-on-display', 'view'),
  ('senior_analyst', 'people-alumni', 'view'),
  ('senior_analyst', 'people-members', 'view'),
  ('senior_analyst', 'people-rosters', 'view'),
  ('senior_analyst', 'reports-archive', 'view'),
  ('senior_analyst', 'reports-templates', 'manage'),
  ('senior_analyst', 'website-readings', 'view'),
  ('analyst', 'calendar', 'view'),
  ('analyst', 'career-brainteasers', 'view'),
  ('analyst', 'career-cl', 'view'),
  ('analyst', 'career-cv', 'view'),
  ('analyst', 'career-gmat', 'view'),
  ('analyst', 'career-gpa', 'view'),
  ('analyst', 'career-ib', 'view'),
  ('analyst', 'career-linkedin', 'view'),
  ('analyst', 'career-smart', 'view'),
  ('analyst', 'events-archive', 'view'),
  ('analyst', 'events-mine', 'view'),
  ('analyst', 'events-on-display', 'view'),
  ('analyst', 'people-alumni', 'view'),
  ('analyst', 'people-members', 'view'),
  ('analyst', 'people-rosters', 'view'),
  ('analyst', 'reports-archive', 'view'),
  ('analyst', 'reports-templates', 'view'),
  ('analyst', 'website-readings', 'view'),
  ('head_of_media', 'calendar', 'view'),
  ('head_of_media', 'career-brainteasers', 'view'),
  ('head_of_media', 'career-cl', 'view'),
  ('head_of_media', 'career-cv', 'view'),
  ('head_of_media', 'career-gmat', 'view'),
  ('head_of_media', 'career-gpa', 'view'),
  ('head_of_media', 'career-ib', 'view'),
  ('head_of_media', 'career-linkedin', 'view'),
  ('head_of_media', 'career-smart', 'view'),
  ('head_of_media', 'events-alumni-calls', 'view'),
  ('head_of_media', 'events-archive', 'manage'),
  ('head_of_media', 'events-attendance', 'manage'),
  ('head_of_media', 'events-mine', 'view'),
  ('head_of_media', 'events-on-display', 'view'),
  ('head_of_media', 'ops-docs', 'manage'),
  ('head_of_media', 'ops-external', 'manage'),
  ('head_of_media', 'people-alumni', 'view'),
  ('head_of_media', 'people-members', 'view'),
  ('head_of_media', 'people-network', 'view'),
  ('head_of_media', 'people-rosters', 'view'),
  ('head_of_media', 'smm-ads', 'manage'),
  ('head_of_media', 'smm-brand', 'manage'),
  ('head_of_media', 'smm-editorial', 'manage'),
  ('head_of_media', 'smm-graphics', 'manage'),
  ('head_of_media', 'smm-ig', 'manage'),
  ('head_of_media', 'smm-li', 'manage'),
  ('head_of_media', 'smm-other', 'manage'),
  ('media_analyst', 'calendar', 'view'),
  ('media_analyst', 'career-brainteasers', 'view'),
  ('media_analyst', 'career-cl', 'view'),
  ('media_analyst', 'career-cv', 'view'),
  ('media_analyst', 'career-gmat', 'view'),
  ('media_analyst', 'career-gpa', 'view'),
  ('media_analyst', 'career-ib', 'view'),
  ('media_analyst', 'career-linkedin', 'view'),
  ('media_analyst', 'career-smart', 'view'),
  ('media_analyst', 'events-attendance', 'manage'),
  ('media_analyst', 'events-mine', 'view'),
  ('media_analyst', 'events-on-display', 'view'),
  ('media_analyst', 'people-alumni', 'view'),
  ('media_analyst', 'people-members', 'view'),
  ('media_analyst', 'people-rosters', 'view'),
  ('media_analyst', 'smm-ads', 'view'),
  ('media_analyst', 'smm-brand', 'view'),
  ('media_analyst', 'smm-editorial', 'manage'),
  ('media_analyst', 'smm-graphics', 'manage'),
  ('media_analyst', 'smm-ig', 'manage'),
  ('media_analyst', 'smm-li', 'manage'),
  ('media_analyst', 'smm-other', 'manage'),
  ('head_of_operations', 'calendar', 'manage'),
  ('head_of_operations', 'career-brainteasers', 'manage'),
  ('head_of_operations', 'career-cl', 'manage'),
  ('head_of_operations', 'career-cv', 'manage'),
  ('head_of_operations', 'career-gmat', 'view'),
  ('head_of_operations', 'career-gpa', 'view'),
  ('head_of_operations', 'career-ib', 'manage'),
  ('head_of_operations', 'career-linkedin', 'manage'),
  ('head_of_operations', 'career-smart', 'view'),
  ('head_of_operations', 'events-alumni-calls', 'manage'),
  ('head_of_operations', 'events-archive', 'manage'),
  ('head_of_operations', 'events-attendance', 'manage'),
  ('head_of_operations', 'events-create', 'manage'),
  ('head_of_operations', 'events-forms', 'manage'),
  ('head_of_operations', 'events-mine', 'view'),
  ('head_of_operations', 'events-on-display', 'manage'),
  ('head_of_operations', 'ops-auto-emails', 'view'),
  ('head_of_operations', 'ops-docs', 'manage'),
  ('head_of_operations', 'ops-external', 'manage'),
  ('head_of_operations', 'ops-fee', 'manage'),
  ('head_of_operations', 'ops-forms', 'manage'),
  ('head_of_operations', 'ops-newsletter', 'view'),
  ('head_of_operations', 'ops-treasury', 'manage'),
  ('head_of_operations', 'people-alumni', 'view'),
  ('head_of_operations', 'people-members', 'manage'),
  ('head_of_operations', 'people-network', 'view'),
  ('head_of_operations', 'people-rosters', 'view'),
  ('head_of_operations', 'smm-ads', 'view'),
  ('head_of_operations', 'smm-brand', 'view'),
  ('head_of_operations', 'smm-editorial', 'view'),
  ('head_of_operations', 'website-faqs', 'manage'),
  ('head_of_operations', 'website-history', 'manage'),
  ('head_of_operations', 'website-pages', 'view'),
  ('head_of_operations', 'website-partnerships', 'manage'),
  ('head_of_operations', 'website-readings', 'view'),
  ('head_of_operations', 'website-testimonials', 'manage'),
  ('operations_analyst', 'calendar', 'view'),
  ('operations_analyst', 'career-brainteasers', 'view'),
  ('operations_analyst', 'career-cl', 'view'),
  ('operations_analyst', 'career-cv', 'view'),
  ('operations_analyst', 'career-gmat', 'view'),
  ('operations_analyst', 'career-gpa', 'view'),
  ('operations_analyst', 'career-ib', 'view'),
  ('operations_analyst', 'career-linkedin', 'view'),
  ('operations_analyst', 'career-smart', 'view'),
  ('operations_analyst', 'events-attendance', 'manage'),
  ('operations_analyst', 'events-mine', 'view'),
  ('operations_analyst', 'events-on-display', 'view'),
  ('operations_analyst', 'ops-fee', 'manage'),
  ('operations_analyst', 'ops-forms', 'manage'),
  ('operations_analyst', 'people-alumni', 'view'),
  ('operations_analyst', 'people-members', 'view'),
  ('operations_analyst', 'people-network', 'view'),
  ('operations_analyst', 'people-rosters', 'view'),
  ('operations_analyst', 'smm-ads', 'view'),
  ('operations_analyst', 'smm-brand', 'view'),
  ('operations_analyst', 'smm-editorial', 'manage'),
  ('operations_analyst', 'smm-graphics', 'manage'),
  ('operations_analyst', 'smm-ig', 'manage'),
  ('operations_analyst', 'smm-li', 'manage'),
  ('operations_analyst', 'smm-other', 'manage'),
  ('advisor', 'applications-form', 'view'),
  ('advisor', 'applications-website', 'view'),
  ('advisor', 'calendar', 'view'),
  ('advisor', 'career-brainteasers', 'view'),
  ('advisor', 'career-cl', 'view'),
  ('advisor', 'career-cv', 'view'),
  ('advisor', 'career-gmat', 'view'),
  ('advisor', 'career-gpa', 'view'),
  ('advisor', 'career-ib', 'view'),
  ('advisor', 'career-linkedin', 'view'),
  ('advisor', 'career-smart', 'view'),
  ('advisor', 'events-alumni-calls', 'view'),
  ('advisor', 'events-archive', 'view'),
  ('advisor', 'events-attendance', 'view'),
  ('advisor', 'events-create', 'view'),
  ('advisor', 'events-forms', 'view'),
  ('advisor', 'events-mine', 'view'),
  ('advisor', 'events-on-display', 'view'),
  ('advisor', 'ops-auto-emails', 'view'),
  ('advisor', 'ops-docs', 'view'),
  ('advisor', 'ops-external', 'view'),
  ('advisor', 'ops-fee', 'view'),
  ('advisor', 'ops-newsletter', 'view'),
  ('advisor', 'ops-treasury', 'view'),
  ('advisor', 'people-alumni', 'view'),
  ('advisor', 'people-invites', 'view'),
  ('advisor', 'people-members', 'view'),
  ('advisor', 'people-network', 'view'),
  ('advisor', 'people-rosters', 'view'),
  ('advisor', 'reports-archive', 'view'),
  ('advisor', 'reports-divisions', 'view'),
  ('advisor', 'reports-funds', 'view'),
  ('advisor', 'reports-templates', 'view'),
  ('advisor', 'reports-upload', 'view'),
  ('advisor', 'smm-ads', 'view'),
  ('advisor', 'smm-brand', 'view'),
  ('advisor', 'smm-editorial', 'view'),
  ('advisor', 'smm-graphics', 'view'),
  ('advisor', 'smm-ig', 'view'),
  ('advisor', 'smm-li', 'view'),
  ('advisor', 'smm-other', 'view'),
  ('advisor', 'website-faqs', 'view'),
  ('advisor', 'website-history', 'view'),
  ('advisor', 'website-pages', 'view'),
  ('advisor', 'website-partnerships', 'view'),
  ('advisor', 'website-readings', 'view'),
  ('advisor', 'website-testimonials', 'view'),
  ('alumni', 'calendar', 'view'),
  ('alumni', 'career-brainteasers', 'view'),
  ('alumni', 'career-cl', 'view'),
  ('alumni', 'career-cv', 'view'),
  ('alumni', 'career-gmat', 'view'),
  ('alumni', 'career-gpa', 'view'),
  ('alumni', 'career-ib', 'view'),
  ('alumni', 'career-linkedin', 'view'),
  ('alumni', 'career-smart', 'view'),
  ('alumni', 'people-alumni', 'view'),
  ('alumni', 'people-network', 'view')
), gone AS (
  DELETE FROM public.role_access_defaults d
   WHERE NOT EXISTS (SELECT 1 FROM v WHERE v.role = d.role AND v.resource = d.resource)
  RETURNING 1
)
INSERT INTO public.role_access_defaults (role, resource, level)
SELECT role, resource, level FROM v
ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;

-- 2. ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_access_changes (
  role       text NOT NULL,
  resource   text NOT NULL,
  level      text NOT NULL CHECK (level IN ('none', 'view', 'manage')),
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, resource)
);
ALTER TABLE public.role_access_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.role_access_changes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.role_access_changes TO service_role;

-- 3. ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_access_history (
  id              bigserial PRIMARY KEY,
  role            text NOT NULL,
  resource        text NOT NULL,
  from_level      text NOT NULL CHECK (from_level IN ('none', 'view', 'manage')),
  to_level        text NOT NULL CHECK (to_level IN ('none', 'view', 'manage')),
  summary         text NOT NULL,
  changed_by      uuid,
  changed_by_name text,
  changed_at      timestamptz NOT NULL DEFAULT now(),
  undo_of         bigint
);
ALTER TABLE public.role_access_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.role_access_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.role_access_history TO service_role;
GRANT USAGE ON SEQUENCE public.role_access_history_id_seq TO service_role;

DROP TRIGGER IF EXISTS role_access_history_audit ON public.role_access_history;
CREATE TRIGGER role_access_history_audit
  AFTER INSERT ON public.role_access_history
  FOR EACH ROW EXECUTE FUNCTION public.audit_client_write('Settings', 'Role Permissions', 'role_access_history', 'summary');

-- 4. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ws_canonical_role(p_role text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_role IN ('head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant') THEN 'head_of_division'
    WHEN p_role = 'silent_advisor' THEN 'advisor'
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
    WHEN 'advisor' THEN ARRAY['advisor', 'silent_advisor']
    ELSE ARRAY[p_role] END;
$$;

CREATE OR REPLACE FUNCTION public.ws_level_rank(p_level text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_level WHEN 'manage' THEN 3 WHEN 'edit' THEN 2 WHEN 'view' THEN 1 ELSE 0 END;
$$;

-- How far a page can be changed (src/lib/access/role-access.ts, PAGE_RULES);
-- NULL: the page is fixed.
CREATE OR REPLACE FUNCTION public.ws_page_rule(p_resource text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_resource IN ('applications-form', 'applications-website', 'calendar', 'career-brainteasers', 'career-cl', 'career-cv', 'career-gmat', 'career-gpa', 'career-ib', 'career-linkedin', 'career-smart', 'events-alumni-calls', 'events-archive', 'events-attendance', 'events-create', 'events-forms', 'events-mine', 'events-on-display', 'ops-auto-emails', 'ops-docs', 'ops-external', 'ops-fee', 'ops-forms', 'ops-treasury', 'people-alumni', 'people-invites', 'people-network', 'reports-funds', 'reports-templates', 'settings-certificates', 'smm-ads', 'smm-brand', 'smm-editorial', 'smm-graphics', 'smm-ig', 'smm-li', 'smm-other', 'website-faqs', 'website-history', 'website-partnerships', 'website-readings', 'website-testimonials') THEN 'any'
    WHEN p_resource IN ('ops-newsletter', 'people-members', 'people-rosters', 'reports-archive', 'reports-divisions', 'reports-upload', 'website-pages') THEN 'hide'
    WHEN p_resource IN ('settings-roles') THEN 'view_max'
    ELSE NULL END;
$$;

CREATE OR REPLACE FUNCTION public.ws_page_label(p_resource text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_resource
    WHEN 'calendar' THEN 'General > Calendar'
    WHEN 'career-smart' THEN 'Career > Smart Tracker'
    WHEN 'career-cv' THEN 'Career > CV & Cover Letter, CV'
    WHEN 'career-cl' THEN 'Career > CV & Cover Letter, Cover Letter'
    WHEN 'career-linkedin' THEN 'Career > LinkedIn'
    WHEN 'career-gpa' THEN 'Career > GPA Converter'
    WHEN 'career-brainteasers' THEN 'Career > Brainteasers'
    WHEN 'career-gmat' THEN 'Career > GMAT Resources'
    WHEN 'career-ib' THEN 'Career > IB Questions'
    WHEN 'reports-archive' THEN 'Reports > Report Archive'
    WHEN 'reports-upload' THEN 'Reports > Upload Report'
    WHEN 'reports-templates' THEN 'Reports > Templates & Repositories'
    WHEN 'reports-funds' THEN 'Reports > Fund Performances'
    WHEN 'applications-website' THEN 'Recruiting > Application Setup, Dates and Divisions'
    WHEN 'applications-form' THEN 'Recruiting > Application Setup, Division Questions'
    WHEN 'events-mine' THEN 'Events > My Events'
    WHEN 'events-create' THEN 'Events > Create Event'
    WHEN 'events-forms' THEN 'Events > Registration Forms'
    WHEN 'events-attendance' THEN 'Events > Attendance'
    WHEN 'events-archive' THEN 'Events > Event Archive'
    WHEN 'events-alumni-calls' THEN 'Events > Alumni Calls'
    WHEN 'events-on-display' THEN 'Events > Association On Display'
    WHEN 'people-members' THEN 'People > Members'
    WHEN 'people-alumni' THEN 'People > Alumni'
    WHEN 'people-rosters' THEN 'People > Time Machine'
    WHEN 'people-network' THEN 'People > Network'
    WHEN 'smm-editorial' THEN 'Media & Communication > Editorial Calendar'
    WHEN 'smm-ig' THEN 'Media & Communication > Social Templates, Instagram'
    WHEN 'smm-li' THEN 'Media & Communication > Social Templates, LinkedIn'
    WHEN 'smm-other' THEN 'Media & Communication > Social Templates, Other Resources'
    WHEN 'smm-graphics' THEN 'Media & Communication > MIMS Graphics'
    WHEN 'smm-brand' THEN 'Media & Communication > Design System'
    WHEN 'smm-ads' THEN 'Media & Communication > Ads & Spending'
    WHEN 'ops-fee' THEN 'Operations > Membership Fees'
    WHEN 'ops-treasury' THEN 'Operations > Treasury'
    WHEN 'ops-forms' THEN 'Operations > Forms'
    WHEN 'ops-external' THEN 'Operations > External Relations'
    WHEN 'ops-docs' THEN 'Operations > Statute & Documents'
    WHEN 'website-pages' THEN 'Website > Pages'
    WHEN 'reports-divisions' THEN 'Website > Division Pages'
    WHEN 'website-readings' THEN 'Website > Readings'
    WHEN 'website-testimonials' THEN 'Website > Testimonials'
    WHEN 'website-partnerships' THEN 'Website > Partnerships'
    WHEN 'website-history' THEN 'Website > History'
    WHEN 'website-faqs' THEN 'Website > FAQs'
    WHEN 'people-invites' THEN 'Settings > Invites'
    WHEN 'settings-roles' THEN 'Settings > Role Permissions'
    WHEN 'ops-auto-emails' THEN 'Settings > Emails, Automatic Emails'
    WHEN 'ops-newsletter' THEN 'Settings > Emails, Newsletter'
    WHEN 'settings-certificates' THEN 'Settings > Certificates'
    ELSE p_resource END;
$$;

CREATE OR REPLACE FUNCTION public.ws_role_label(p_role text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_role
    WHEN 'vice_president' THEN 'Vice President'
    WHEN 'head_of_asset_management' THEN 'Head of Asset Management'
    WHEN 'head_of_division' THEN 'Head of Division'
    WHEN 'portfolio_manager' THEN 'Portfolio Manager'
    WHEN 'team_leader' THEN 'Team Leader'
    WHEN 'senior_analyst' THEN 'Senior Analyst'
    WHEN 'analyst' THEN 'Analyst'
    WHEN 'head_of_media' THEN 'Head of Media & Communication'
    WHEN 'media_analyst' THEN 'Media & Communication Analyst'
    WHEN 'head_of_operations' THEN 'Head of Operations'
    WHEN 'operations_analyst' THEN 'Operations Analyst'
    WHEN 'advisor' THEN 'Advisor'
    WHEN 'alumni' THEN 'Alumni'
    ELSE p_role END;
$$;

-- The level one role has on one page: the President's change if there is
-- one, the code's table otherwise (only the roles and pages that can
-- change are in it; the others are never asked for here).
CREATE OR REPLACE FUNCTION public.ws_role_level(p_role text, p_resource text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT c.level FROM public.role_access_changes c WHERE c.role = public.ws_canonical_role(p_role) AND c.resource = p_resource),
    (SELECT d.level FROM public.role_access_defaults d WHERE d.role = public.ws_canonical_role(p_role) AND d.resource = p_resource),
    'none');
$$;

-- Was this role changed on any of these pages?
CREATE OR REPLACE FUNCTION public.ws_role_changed(p_role text, p_resources text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.role_access_changes c
     WHERE c.role = public.ws_canonical_role(p_role) AND c.resource = ANY (p_resources));
$$;

-- Was this page hidden from this role?
CREATE OR REPLACE FUNCTION public.ws_role_hidden(p_role text, p_resource text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.role_access_changes c
     WHERE c.role = public.ws_canonical_role(p_role) AND c.resource = p_resource AND c.level = 'none');
$$;

REVOKE ALL ON FUNCTION public.ws_role_level(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ws_role_changed(text, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ws_role_hidden(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ws_role_level(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.ws_role_changed(text, text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.ws_role_hidden(text, text) TO service_role;

-- 5. ------------------------------------------------------------------
-- The lists as they were (Step 120), kept as the default.
CREATE OR REPLACE FUNCTION public.ws_view_roles_default(p_resource text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_resource
    WHEN 'ops-treasury' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_division', 'advisor', 'silent_advisor']
    WHEN 'ops-fee' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations', 'advisor', 'silent_advisor', 'operations_analyst']
    WHEN 'smm-ads' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations', 'head_of_media', 'media_analyst', 'advisor', 'silent_advisor', 'operations_analyst']
    WHEN 'people-invites' THEN ARRAY['admin', 'president', 'vice_president', 'advisor', 'silent_advisor']
    WHEN 'settings-activity' THEN ARRAY['admin', 'president', 'vice_president']
    WHEN 'ops-auto-emails' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations', 'advisor', 'silent_advisor']
    WHEN 'smm-editorial' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations', 'head_of_media', 'media_analyst', 'advisor', 'silent_advisor', 'operations_analyst']
    WHEN 'events-on-display' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'media_analyst', 'advisor', 'silent_advisor', 'senior_analyst', 'operations_analyst']
    WHEN 'applications-screening' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'advisor', 'silent_advisor']
    WHEN 'applications-interview-calendar' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'advisor', 'silent_advisor']
    WHEN 'settings-roles' THEN ARRAY['admin', 'president', 'vice_president']
    WHEN 'people-alumni' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'media_analyst', 'advisor', 'silent_advisor', 'senior_analyst', 'operations_analyst', 'alumni']
    WHEN 'ops-external' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'head_of_division', 'advisor', 'silent_advisor']
    WHEN 'ops-docs' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'head_of_division', 'advisor', 'silent_advisor']
    ELSE ARRAY[]::text[]
  END;
$$;
REVOKE ALL ON FUNCTION public.ws_view_roles_default(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ws_view_roles_default(text) TO authenticated, service_role;

-- The roles that read a page's rows: the default list, less the roles the
-- President hid it from, plus the roles given it (with their stored
-- aliases). With no change on the page, exactly the default list.
CREATE OR REPLACE FUNCTION public.ws_view_roles(p_resource text)
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM public.role_access_changes c WHERE c.resource = p_resource)
    THEN public.ws_view_roles_default(p_resource)
    ELSE coalesce(ARRAY(
      SELECT DISTINCT x.role FROM (
        SELECT r AS role FROM unnest(public.ws_view_roles_default(p_resource)) AS r
          WHERE NOT EXISTS (SELECT 1 FROM public.role_access_changes c
                            WHERE c.resource = p_resource AND c.role = public.ws_canonical_role(r))
        UNION
        SELECT a AS role FROM public.role_access_changes c
          CROSS JOIN LATERAL unnest(public.ws_role_aliases(c.role)) AS a
         WHERE c.resource = p_resource AND c.level <> 'none'
      ) x ORDER BY x.role), ARRAY[]::text[]) END;
$$;
REVOKE ALL ON FUNCTION public.ws_view_roles(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ws_view_roles(text) TO authenticated, service_role;

-- Calendar, to manage: today's list, or the change where one was made.
CREATE OR REPLACE FUNCTION public.can_manage_calendar(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (uid = auth.uid() OR auth.uid() IS NULL) AND (
    (SELECT email FROM auth.users WHERE id = uid) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = uid
         AND CASE WHEN public.ws_role_changed(ur.role::text, ARRAY['calendar'])
                  THEN public.ws_level_rank(public.ws_role_level(ur.role::text, 'calendar')) >= 3
                  ELSE ur.role IN ('admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations') END
    )
  );
$$;

-- The places of an event: the roles that open Create Event or Attendance.
CREATE OR REPLACE FUNCTION public.sees_event_places(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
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
                    'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst', 'advisor', 'silent_advisor') END
    )
  );
$$;

-- Planning alumni calls: Create Event at any level, or Alumni Calls to manage.
CREATE OR REPLACE FUNCTION public.plans_alumni_calls(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (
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
                    'head_of_operations', 'advisor', 'silent_advisor') END
    )
  );
$$;

-- People > Members, the whole register: today's list, less a role the
-- page was hidden from.
CREATE OR REPLACE FUNCTION public.members_full_read(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (_user_id = auth.uid() OR auth.role() = 'service_role') AND EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = _user_id
       AND role IN ('admin', 'president', 'vice_president', 'head_of_asset_management',
                    'head_of_division', 'head_of_equity', 'head_of_investment', 'head_of_macro',
                    'head_of_portfolio', 'head_of_quant', 'head_of_media', 'head_of_operations',
                    'advisor', 'silent_advisor', 'media_analyst', 'operations_analyst')
       AND NOT public.ws_role_hidden(role::text, 'people-members')
  );
$$;

-- People > Members, one's own division.
CREATE OR REPLACE FUNCTION public.member_division_read(_user_id uuid, _division public.org_division)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = _user_id
       AND role IN ('portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'media_analyst', 'operations_analyst')
       AND division = _division
       AND NOT public.ws_role_hidden(role::text, 'people-members')
  );
$$;

-- People > Time Machine: what a caller reads and may correct. A role the
-- page was hidden from counts for nothing; a role taken down to View no
-- longer corrects.
CREATE OR REPLACE FUNCTION public.roster_access(p_uid uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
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
             'head_of_media', 'head_of_operations', 'operations_analyst', 'advisor', 'silent_advisor')) THEN 'all'
      WHEN EXISTS (SELECT 1 FROM r WHERE role IN ('portfolio_manager', 'team_leader', 'senior_analyst', 'analyst',
             'media_analyst') AND division IS NOT NULL) THEN 'division'
      ELSE 'none' END,
    'divisions', coalesce((SELECT jsonb_agg(DISTINCT division) FROM r
                             WHERE role IN ('portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'media_analyst')
                               AND division IS NOT NULL), '[]'::jsonb),
    'can_edit', coalesce((SELECT full_edit FROM f), false) OR EXISTS (SELECT 1 FROM edits WHERE role = 'vice_president'),
    'show_codes', coalesce((SELECT is_full FROM f), false)
                  OR EXISTS (SELECT 1 FROM r WHERE role IN ('vice_president', 'head_of_operations'))
  )
$$;
REVOKE ALL ON FUNCTION public.plans_alumni_calls(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plans_alumni_calls(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.roster_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.roster_access(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.can_manage_calendar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_calendar(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.sees_event_places(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sees_event_places(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.members_full_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.members_full_read(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.member_division_read(uuid, public.org_division) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_division_read(uuid, public.org_division) TO authenticated, service_role;

-- 6. ------------------------------------------------------------------
-- May this account change permissions? The President and the
-- association account only (asked for the caller alone, or by the server).
CREATE OR REPLACE FUNCTION public.role_access_can_edit(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = uid AND ur.role IN ('admin', 'president'))
  );
$$;
REVOKE ALL ON FUNCTION public.role_access_can_edit(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.role_access_can_edit(uuid) TO service_role;

-- The changes that concern the caller's own roles (the workspace applies
-- them to its menu and pages).
CREATE OR REPLACE FUNCTION public.my_role_access()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('role', c.role, 'resource', c.resource, 'level', c.level)
                            ORDER BY c.role, c.resource), '[]'::jsonb)
    FROM public.role_access_changes c
   WHERE auth.uid() IS NOT NULL
     AND c.role IN (SELECT public.ws_canonical_role(ur.role::text) FROM public.user_roles ur WHERE ur.user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.my_role_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_role_access() TO authenticated, service_role;

-- The changes and their history, for the readers of Role Permissions.
CREATE OR REPLACE FUNCTION public.role_access_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.ws_views(auth.uid(), 'settings-roles') THEN
    RAISE EXCEPTION 'Role Permissions is not open to this account' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'can_edit', public.role_access_can_edit(auth.uid()),
    'changes', coalesce((SELECT jsonb_agg(jsonb_build_object('role', c.role, 'resource', c.resource, 'level', c.level,
                                                            'changed_at', c.changed_at) ORDER BY c.role, c.resource)
                          FROM public.role_access_changes c), '[]'::jsonb),
    'history', coalesce((SELECT jsonb_agg(jsonb_build_object('id', h.id, 'role', h.role, 'resource', h.resource,
                                                            'from', h.from_level, 'to', h.to_level, 'summary', h.summary,
                                                            'by', h.changed_by_name, 'at', h.changed_at, 'undo_of', h.undo_of)
                                         ORDER BY h.id DESC)
                          FROM (SELECT * FROM public.role_access_history ORDER BY id DESC LIMIT 200) h), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.role_access_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.role_access_overview() TO authenticated, service_role;

-- Apply changes: all of them or none. Every rule of the page is checked
-- again here: the role can be changed, the page can be changed, the level
-- is offered for it. A cell set back to the code's level is no longer a
-- change. Each change is written to the history (and so to the Activity
-- Log), with what it was before.
CREATE OR REPLACE FUNCTION public.role_access_apply(p_changes jsonb, p_undo_of bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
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
    IF v_role <> ALL (ARRAY['vice_president', 'head_of_asset_management', 'head_of_division', 'portfolio_manager', 'team_leader', 'senior_analyst', 'analyst', 'head_of_media', 'media_analyst', 'head_of_operations', 'operations_analyst', 'advisor', 'alumni']) THEN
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
  END LOOP;

  RETURN public.role_access_overview();
END;
$$;
REVOKE ALL ON FUNCTION public.role_access_apply(jsonb, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.role_access_apply(jsonb, bigint) TO authenticated, service_role;

-- Undo one change from the history: its page goes back to what it was
-- before, recorded as a change of its own.
CREATE OR REPLACE FUNCTION public.role_access_undo(p_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  h public.role_access_history%ROWTYPE;
BEGIN
  SELECT * INTO h FROM public.role_access_history WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'There is no such change' USING ERRCODE = '22023';
  END IF;
  RETURN public.role_access_apply(
    jsonb_build_array(jsonb_build_object('role', h.role, 'resource', h.resource, 'level', h.from_level)), h.id);
END;
$$;
REVOKE ALL ON FUNCTION public.role_access_undo(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.role_access_undo(bigint) TO authenticated, service_role;

-- =====================================================================
-- STEP 127: ROLE PERMISSIONS OPENS MOST PAGES.
-- ---------------------------------------------------------------------
-- The President asked to change most subsections in Settings > Role
-- Permissions, keeping locked only those that hold very personal data or
-- give access. As src/lib/access/role-access.ts says (and
-- scripts/step127.test.mjs keeps this file equal to it):
--
--   * Candidates Screening, Technical Interviews and Phone Interviews can
--     now be set for a role: View reads and leaves notes, Full also moves
--     candidates and books, in the role's own division's intake. Their
--     functions apply the change (_shared/recruiting-access.ts).
--   * People > Members can be set to any level (every member reads the
--     directory since this step; Full manages the register).
--   * Settings > Invites is locked: an invitation gives an account access.
--     Locked as before: the Dashboard, My Profile and its pages, How To
--     Use, Users, Role Permissions above View, the Activity Log,
--     Declarations, Offers and Past Rounds.
--   * A CHANGE COUNTS ONLY ON A PAGE THAT CAN BE CHANGED. A change saved on
--     a page since locked stays in role_access_changes and its history,
--     untouched, but no layer applies it any more: ws_role_level,
--     ws_role_changed, ws_role_hidden, ws_view_roles and my_role_access
--     read only the pages ws_page_rule names (the workspace's
--     changesFromRows and the functions' EDITABLE_PAGES do the same).
--   * The page People > Network is called Network Analysis.
--   * role_access_defaults gains the code's levels for the three recruiting
--     pages, so Reset to the default and a cell set back to its default
--     read the right level (role_access_apply). The rows are written from
--     the code's table (defaultLevel in role-access.ts); a row already
--     there is set to the same level. Nothing is deleted: the rows of
--     Settings > Invites stay, with the level the code still gives.
--
-- Every function below is as migration 20270122090000 wrote it, with the
-- lines named here changed. Apart from those default rows, no row is read,
-- written or deleted. Safe to run twice.
-- =====================================================================

-- 0. The default levels of the pages that can now be changed. ----------
INSERT INTO public.role_access_defaults (role, resource, level)
SELECT role, resource, level FROM (VALUES
  ('vice_president', 'applications-screening', 'manage'),
  ('vice_president', 'applications-interview-calendar', 'manage'),
  ('vice_president', 'applications-calls', 'manage'),
  ('head_of_asset_management', 'applications-screening', 'manage'),
  ('head_of_asset_management', 'applications-interview-calendar', 'manage'),
  ('head_of_division', 'applications-screening', 'manage'),
  ('head_of_division', 'applications-interview-calendar', 'manage'),
  ('portfolio_manager', 'applications-screening', 'view'),
  ('portfolio_manager', 'applications-interview-calendar', 'view'),
  ('team_leader', 'applications-screening', 'view'),
  ('team_leader', 'applications-interview-calendar', 'view'),
  ('head_of_media', 'applications-screening', 'manage'),
  ('head_of_media', 'applications-interview-calendar', 'manage'),
  ('head_of_operations', 'applications-screening', 'manage'),
  ('head_of_operations', 'applications-interview-calendar', 'manage'),
  ('advisor', 'applications-screening', 'view'),
  ('advisor', 'applications-interview-calendar', 'view'),
  ('advisor', 'applications-calls', 'view')
) AS v(role, resource, level)
ON CONFLICT (role, resource) DO UPDATE SET level = EXCLUDED.level;

CREATE OR REPLACE FUNCTION public.ws_page_rule(p_resource text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_resource IN ('applications-calls', 'applications-form', 'applications-interview-calendar', 'applications-screening', 'applications-website', 'calendar', 'career-brainteasers', 'career-cl', 'career-cv', 'career-gmat', 'career-gpa', 'career-ib', 'career-linkedin', 'career-smart', 'events-alumni-calls', 'events-archive', 'events-attendance', 'events-create', 'events-forms', 'events-mine', 'events-on-display', 'ops-auto-emails', 'ops-docs', 'ops-external', 'ops-fee', 'ops-forms', 'ops-treasury', 'people-alumni', 'people-members', 'people-network', 'reports-funds', 'reports-templates', 'settings-certificates', 'smm-ads', 'smm-brand', 'smm-editorial', 'smm-graphics', 'smm-ig', 'smm-li', 'smm-other', 'website-faqs', 'website-history', 'website-partnerships', 'website-readings', 'website-testimonials') THEN 'any'
    WHEN p_resource IN ('ops-newsletter', 'people-rosters', 'reports-archive', 'reports-divisions', 'reports-upload', 'website-pages') THEN 'hide'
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
    WHEN 'applications-screening' THEN 'Recruiting > Candidates Screening'
    WHEN 'applications-interview-calendar' THEN 'Recruiting > Technical Interviews'
    WHEN 'applications-calls' THEN 'Recruiting > Phone Interviews'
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
    WHEN 'people-network' THEN 'People > Network Analysis'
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

CREATE OR REPLACE FUNCTION public.ws_role_level(p_role text, p_resource text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT c.level FROM public.role_access_changes c WHERE c.role = public.ws_canonical_role(p_role) AND c.resource = p_resource
        AND public.ws_page_rule(c.resource) IS NOT NULL),
    (SELECT d.level FROM public.role_access_defaults d WHERE d.role = public.ws_canonical_role(p_role) AND d.resource = p_resource),
    'none');
$$;

CREATE OR REPLACE FUNCTION public.ws_role_changed(p_role text, p_resources text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.role_access_changes c
     WHERE c.role = public.ws_canonical_role(p_role) AND c.resource = ANY (p_resources)
       AND public.ws_page_rule(c.resource) IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION public.ws_role_hidden(p_role text, p_resource text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.role_access_changes c
     WHERE c.role = public.ws_canonical_role(p_role) AND c.resource = p_resource AND c.level = 'none'
       AND public.ws_page_rule(c.resource) IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION public.ws_view_roles(p_resource text)
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN public.ws_page_rule(p_resource) IS NULL
              OR NOT EXISTS (SELECT 1 FROM public.role_access_changes c WHERE c.resource = p_resource)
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
     AND public.ws_page_rule(c.resource) IS NOT NULL
     AND c.role IN (SELECT public.ws_canonical_role(ur.role::text) FROM public.user_roles ur WHERE ur.user_id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.ws_role_level(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ws_role_changed(text, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ws_role_hidden(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ws_role_level(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.ws_role_changed(text, text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.ws_role_hidden(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.ws_view_roles(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ws_view_roles(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.my_role_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_role_access() TO authenticated, service_role;

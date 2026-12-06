-- =====================================================================
-- STEP 120b. The last four role probes, and the alumni-call planning
-- rows closed to alumni accounts.
-- ---------------------------------------------------------------------
-- 1. ROLE PROBES. Lovable's security pass made has_role, is_staff,
--    is_full_access and is_board_member (migration 0059), and before them
--    is_admin, member_division_read (0041) and members_full_read (0055),
--    answer only about the account that asks, or for the server. Four
--    functions of the same kind still answered about anybody: a signed-in
--    account could ask them about another account's id and learn its
--    role, or whether it is the association's own account:
--      can_manage_calendar, sees_event_places, ws_views,
--      ws_resource_file_open.
--    Each keeps its body word for word and gains the same guard: the id
--    asked about is the caller's own, or the server is asking (no signed-in
--    caller: edge functions with the service role, scheduled jobs). Every
--    policy calls them with auth.uid() and admin-resources calls
--    ws_resource_file_open as the server, so no reader loses anything.
--
-- 2. ALUMNI-CALL PLANNING. The planning of an alumni call
--    (event_alumni_calls: its state, who is responsible, notes) and its
--    guests (event_alumni) were readable by every Workspace account but
--    members, candidates and pending accounts, alumni accounts included,
--    by asking the data API directly. No page an alumni account opens
--    reads them (they are read by Events > Alumni Calls and Create
--    Event), and Step 120 promised that alumni accounts read the
--    directory and never the alumni calls. Every other reader keeps them.
--
-- No row is read, written or deleted: four functions and two policies.
-- Safe to run twice.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.can_manage_calendar(uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (uid = auth.uid() OR auth.uid() IS NULL) AND (
    (SELECT email FROM auth.users WHERE id = uid) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = uid
        AND ur.role IN ('admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations')
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.sees_event_places(uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = uid
         AND ur.role::text IN (
           'admin', 'president', 'vice_president',
           'head_of_asset_management', 'head_of_division',
           'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant',
           'head_of_media', 'media_analyst',
           'head_of_operations', 'operations_analyst',
           'advisor', 'silent_advisor'
         )
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.ws_views(uid uuid, p_resource text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT uid IS NOT NULL AND (uid = auth.uid() OR auth.uid() IS NULL) AND (
    lower(coalesce((SELECT email FROM auth.users WHERE id = uid), '')) = 'as.minerva@unibocconi.it'
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = uid
         AND ur.role::text = ANY (public.ws_view_roles(p_resource))
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.ws_resource_file_open(uid uuid, p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (uid = auth.uid() OR auth.uid() IS NULL) AND NOT EXISTS (
    SELECT 1
      FROM public.workspace_resources r
     WHERE r.category IN ('external_relations', 'operations_statuto')
       AND coalesce(p_path, '') <> ''
       AND (r.file_url = p_path
            OR right(r.file_url, length(p_path) + 1) = '/' || p_path
            OR position(p_path IN coalesce(r.sources::text, '')) > 0)
       AND NOT public.ws_views(uid, CASE r.category WHEN 'external_relations' THEN 'ops-external' ELSE 'ops-docs' END)
  );
$function$;

REVOKE ALL ON FUNCTION public.can_manage_calendar(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sees_event_places(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ws_views(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ws_resource_file_open(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_calendar(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sees_event_places(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ws_views(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ws_resource_file_open(uuid, text) TO authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.event_alumni_calls') IS NOT NULL THEN
    DROP POLICY IF EXISTS "alumni call planning readable by staff" ON public.event_alumni_calls;
    DROP POLICY IF EXISTS "step120b alumni call planning, not alumni" ON public.event_alumni_calls;
    CREATE POLICY "step120b alumni call planning, not alumni" ON public.event_alumni_calls
      FOR SELECT TO authenticated
      USING ((SELECT public.is_staff(auth.uid())) AND NOT (SELECT public.has_role(auth.uid(), 'alumni'::public.app_role)));
  END IF;
  IF to_regclass('public.event_alumni') IS NOT NULL THEN
    DROP POLICY IF EXISTS "alumni call guests readable by staff" ON public.event_alumni;
    DROP POLICY IF EXISTS "step120b alumni call guests, not alumni" ON public.event_alumni;
    CREATE POLICY "step120b alumni call guests, not alumni" ON public.event_alumni
      FOR SELECT TO authenticated
      USING ((SELECT public.is_staff(auth.uid())) AND NOT (SELECT public.has_role(auth.uid(), 'alumni'::public.app_role)));
  END IF;
END
$$;

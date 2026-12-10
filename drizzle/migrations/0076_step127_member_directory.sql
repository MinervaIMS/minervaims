CREATE OR REPLACE FUNCTION public.member_directory_reader(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (
    SELECT 1 FROM public.user_roles ur
     WHERE ur.user_id = _user_id
       AND ur.role::text NOT IN ('candidate', 'pending', 'member', 'alumni')
       AND NOT public.ws_role_hidden(ur.role::text, 'people-members')
  );
$$;
REVOKE ALL ON FUNCTION public.member_directory_reader(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_directory_reader(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.member_directory()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN auth.uid() IS NULL OR NOT public.member_directory_reader(auth.uid()) THEN '[]'::jsonb ELSE coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'id', m.id,
             'first_name', m.first_name,
             'surname', m.surname,
             'photo_url', m.photo_url,
             'division', m.division,
             'role', m.role,
             'phone', m.phone,
             'email', m.email,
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
REVOKE ALL ON FUNCTION public.member_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_directory() TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.members_full_read(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user_id = auth.uid() OR auth.role() = 'service_role') AND EXISTS (
    SELECT 1 FROM public.user_roles ur
     WHERE ur.user_id = _user_id
       AND NOT public.ws_role_hidden(ur.role::text, 'people-members')
       AND (ur.role::text IN ('admin', 'president', 'vice_president', 'head_of_asset_management',
                              'head_of_division', 'head_of_equity', 'head_of_investment', 'head_of_macro',
                              'head_of_portfolio', 'head_of_quant', 'head_of_media', 'head_of_operations',
                              'operations_analyst')
            OR (public.ws_role_changed(ur.role::text, ARRAY['people-members'])
                AND public.ws_level_rank(public.ws_role_level(ur.role::text, 'people-members')) >= 3))
  );
$$;
REVOKE ALL ON FUNCTION public.members_full_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.members_full_read(uuid) TO authenticated, service_role;
DROP POLICY IF EXISTS "members readable by staff" ON public.members;
CREATE POLICY "members readable by staff" ON public.members
  FOR SELECT TO authenticated
  USING (public.members_full_read(auth.uid()));
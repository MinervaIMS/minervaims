-- =====================================================================
-- STEP 127: THE MEMBER DIRECTORY.
-- ---------------------------------------------------------------------
-- The President asked that every member see every other member of the
-- Society (no longer only their own division), with the fields that are
-- public inside the Society: name and surname, photograph, division,
-- role, telephone, email address, LinkedIn and the semester they joined.
-- Everything else in the member record (participation, emails received,
-- membership status, visibility on the website, the fee) stays with the
-- Board of Directors and Operations. The Privacy Policy (section 8,
-- Member directory) says so, in the words the President approved.
--
--   1. member_directory_reader(uid): an account holding a role of the
--      register (not an applicant, an account waiting for approval, a bare
--      member account or an alumnus), unless the President hid People >
--      Members from that role.
--   2. member_directory(): the directory, for that reader alone: the
--      current members (never an advisor, an alumnus or the association's
--      own account), their public fields and their first semester on the
--      rosters. Nothing else leaves the table.
--   3. members_full_read(uid): the whole record, for the Board of
--      Directors (the President, the Vice President, the Head of Asset
--      Management, the Heads of Division, of Media & Communication and of
--      Operations), Operations (the Operations Analysts) and the
--      association account, unless hidden; and for a role the President
--      set to Full on People > Members. Media & Communication Analysts and
--      advisors read the directory instead from now on.
--   4. The members table's read policy: the whole record for those of 3,
--      and each person their own row (unchanged). The division read
--      (`member_division_read`, kept for the tests and any later use) no
--      longer opens rows of the table: its readers use the directory,
--      which gives them every division but only the directory's fields.
--
-- No row is written or deleted. Safe to run twice.
-- =====================================================================

-- 1. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.member_directory_reader(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL) AND EXISTS (
    SELECT 1 FROM public.user_roles ur
     WHERE ur.user_id = _user_id
       AND ur.role::text NOT IN ('candidate', 'pending', 'member', 'alumni')
       AND NOT public.ws_role_hidden(ur.role::text, 'people-members')
  );
$$;
REVOKE ALL ON FUNCTION public.member_directory_reader(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_directory_reader(uuid) TO service_role;

-- 2. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.member_directory()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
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

-- 3. ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.members_full_read(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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

-- 4. ------------------------------------------------------------------
DROP POLICY IF EXISTS "members readable by staff" ON public.members;
CREATE POLICY "members readable by staff" ON public.members
  FOR SELECT TO authenticated
  USING (public.members_full_read(auth.uid()));

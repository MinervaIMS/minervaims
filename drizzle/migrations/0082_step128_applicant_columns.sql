-- =====================================================================
-- STEP 128 (second part): AN APPLICANT READS THEIR OWN APPLICATION ONLY
-- THROUGH my_application().
-- ---------------------------------------------------------------------
-- Until now a signed-in applicant could read every column of their own
-- row, the Board's undisclosed decision included (an internal status, the
-- phone call's outcome, the reviewers' ids). The website reads the row
-- through public.my_application() since Step 128 (20270312090000), which
-- returns only what the applicant's pages show.
--
-- APPLY ONLY AFTER THE WEBSITE THAT READS my_application() IS PUBLISHED:
-- a page still reading the whole row would fail until then.
--
-- A signed-in account keeps the two columns three pages ask, to know
-- whether it has an application at all (PendingApproval, the workspace's
-- safety net, EmailVerification): id and user_id. The reviewers read
-- applications through admin-applications, with the service role.
--
-- ONE POLICY LOOKED INTO THE ROW. "candidates read own division interview
-- slots" on interview_slots read the applicant's divisions straight from
-- applications, and a policy runs with the reader's own column rights: once
-- those columns are closed, every signed-in read of interview_slots (the
-- policies of a table are combined, so a reviewer's too) would fail with
-- "permission denied". The policy now asks applicant_slot_divisions(),
-- which answers for the signed-in caller alone, and says the same thing.
-- Safe to run twice; no row changes.
-- =====================================================================

-- The divisions whose open interview slots an applicant may see: the one
-- assessing them, else the one that invited them, else their first choice.
CREATE OR REPLACE FUNCTION public.applicant_slot_divisions(p_uid uuid)
RETURNS SETOF text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT COALESCE(a.evaluation_division, a.interview_division, a.first_choice)::text
    FROM public.applications a
   WHERE a.user_id = p_uid
     AND (p_uid = auth.uid() OR auth.uid() IS NULL);
$$;
REVOKE ALL ON FUNCTION public.applicant_slot_divisions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.applicant_slot_divisions(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "candidates read own division interview slots" ON public.interview_slots;
CREATE POLICY "candidates read own division interview slots"
  ON public.interview_slots FOR SELECT
  TO authenticated
  USING (
    is_active = true
    AND (
      interview_slots.division::text IN (SELECT public.applicant_slot_divisions(auth.uid()))
      OR EXISTS (SELECT 1 FROM public.interview_bookings b
                  WHERE b.slot_id = interview_slots.id AND b.candidate_user_id = auth.uid())
    )
  );

REVOKE ALL ON public.applications FROM anon, authenticated;
GRANT SELECT (id, user_id) ON public.applications TO authenticated;

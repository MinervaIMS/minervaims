-- =====================================================================
-- STEP 116: AN ALUMNUS'S LAST ROLE, FOR A TESTIMONIAL.
-- ---------------------------------------------------------------------
-- Website > Testimonials > Add testimonial: once the alumnus is picked,
-- the role label is filled in from the records ("Former Head of Portfolio
-- Management") rather than typed. It is the LAST role the person held in
-- the Society: the most recent semester of their roster history (and, in
-- a semester where they held two, the higher office). A placeholder role
-- ("Member (...)", "On semester break") never counts. The editor can
-- always change what was filled in.
--
-- alumni_call_prefill (Step 105) answers a different question, the
-- HIGHEST office held, for an alumni call; it is unchanged.
--
-- Who may ask: the same people as alumni_call_prefill
-- (plans_alumni_calls: the President, the Vice President, the heads, the
-- Head of Operations, the advisors and the association's account), who
-- include everybody who edits Testimonials. Anybody else gets nothing, and
-- at most ten alumni are answered at a time.
--
-- Adds one function. Nothing is changed or deleted, and it holds no
-- personal data. Safe to run twice.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.alumni_last_role(p_alumni_ids uuid[])
RETURNS TABLE(alumni_id uuid, role_label text, semester_key text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, last.role_label, last.semester_key
    FROM public.alumni a
    LEFT JOIN LATERAL (
      SELECT e.role_label, e.semester_key
        FROM public.person_records pr
        JOIN public.roster_entries e ON e.person_id = pr.person_id
       WHERE pr.record_type = 'alumni' AND pr.record_id = a.id
         AND e.role_label !~* '^(member \(|on semester break)'
       ORDER BY public.semester_ordinal(e.semester_key) DESC,
                public.roster_office_rank(e.role_label) NULLS LAST
       LIMIT 1
    ) last ON true
   WHERE a.id = ANY (coalesce(p_alumni_ids, ARRAY[]::uuid[]))
     AND cardinality(coalesce(p_alumni_ids, ARRAY[]::uuid[])) <= 10
     AND public.plans_alumni_calls(auth.uid());
$$;
REVOKE ALL ON FUNCTION public.alumni_last_role(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alumni_last_role(uuid[]) TO authenticated, service_role;

-- =====================================================================
-- STEP 127: HOW MANY PEOPLE YOU WORKED WITH, FOR MY PROFILE > MEMBERSHIP.
-- ---------------------------------------------------------------------
-- The welcome on My Profile > Membership counts, for the member who reads
-- it, the people they worked with in Minerva: everyone who shared a
-- division (or the Board) with them in a semester, on the rosters and
-- on this semester's register, and everyone who wrote a report with them
-- (as report_authorships() matches authors to people, in one pass).
--
-- my_circle() answers for the signed-in caller alone (my_person_id()),
-- and returns three counts and nothing else: never a name, never an id,
-- so no member learns anything about another person from it. A caller
-- with no person on record reads zeros.
--
-- Nothing is written. Safe to run twice.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.my_circle()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_person uuid;
  v_current text := public.current_semester_key();
  v_team integer := 0;
  v_authors integer := 0;
  v_people integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('teammates', 0, 'coauthors', 0, 'people', 0);
  END IF;
  v_person := public.my_person_id();
  IF v_person IS NULL THEN
    RETURN jsonb_build_object('teammates', 0, 'coauthors', 0, 'people', 0);
  END IF;

  WITH mine AS MATERIALIZED (
    SELECT e.semester_key, e.division_key FROM public.roster_entries e
     WHERE e.person_id = v_person
       AND public.semester_ordinal(e.semester_key) < public.semester_ordinal(v_current)
       AND coalesce(e.division_key, 'none') <> 'none'
    UNION
    SELECT v_current, l.division_key FROM public.roster_live() l
     WHERE l.person_id = v_person AND coalesce(l.division_key, 'none') <> 'none'
  ), team AS (
    SELECT e.person_id::text AS who FROM public.roster_entries e
      JOIN mine m ON m.semester_key = e.semester_key AND m.division_key = e.division_key
     WHERE e.person_id IS DISTINCT FROM v_person
    UNION
    SELECT coalesce(l.person_id::text, 'm:' || l.member_id::text) FROM public.roster_live() l
      JOIN mine m ON m.semester_key = v_current AND m.division_key = l.division_key
     WHERE l.person_id IS DISTINCT FROM v_person
  ), authorship AS MATERIALIZED (
    SELECT x.person_id, x.report_id FROM public.report_authorships() x
  ), coauthors AS (
    SELECT DISTINCT a.person_id::text AS who FROM authorship a
     WHERE a.report_id IN (SELECT report_id FROM authorship WHERE person_id = v_person)
       AND a.person_id IS DISTINCT FROM v_person
  )
  SELECT (SELECT count(DISTINCT who) FROM team),
         (SELECT count(*) FROM coauthors),
         (SELECT count(*) FROM (SELECT who FROM team UNION SELECT who FROM coauthors) u)
    INTO v_team, v_authors, v_people;

  RETURN jsonb_build_object('teammates', v_team, 'coauthors', v_authors, 'people', v_people);
END;
$$;
REVOKE ALL ON FUNCTION public.my_circle() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_circle() TO authenticated, service_role;

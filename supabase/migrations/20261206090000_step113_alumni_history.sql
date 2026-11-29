-- =====================================================================
-- STEP 113: AN ALUMNUS ALWAYS CARRIES THEIR HISTORY IN MINERVA.
-- ---------------------------------------------------------------------
-- People > Alumni shows, for each alumnus, the semester they joined, how
-- long they stayed and how many reports carry their name, read from the
-- person record the alumnus is linked to. An alumnus added from People >
-- Alumni, from "To complete", by Move to alumni or by an import is linked
-- when the row is written (person_link_new_alumni): to the person waiting
-- in "To complete", or to the one person with the same name who has no
-- alumni entry yet. When two people carried the name, or none did, a new
-- person was created with no history at all, and the alumnus showed an
-- empty Joined and no reports, although the Time Machine and the archive
-- know them by exactly that name.
--
--   alumni_join_history(id)  an alumnus whose person has no semester on
--                            record is joined to the one person with
--                            exactly the same name (accents and case
--                            aside) who has semesters on record and no
--                            alumni entry of their own, unless the
--                            President or the Vice-President decided they
--                            are not the same person. The join is
--                            people_join (Step 108): everything is copied
--                            into data_backup first, and logged.
--   when it runs             once now, for every alumnus; then for every
--                            new alumnus, whichever way it is added, and
--                            whenever an alumnus's name is corrected
--   Joined                   people_overview_for counts the semester of a
--                            person's first published report too, when it
--                            comes before their first semester on record
--                            (the rosters begin in Fall 2019; the archive
--                            goes back further)
--   alumni_import(rows)      People > Alumni > Import CSV (admin-alumni,
--                            for the President and the association
--                            account, who manage the directory): the changes the reader
--                            reviewed, applied in one transaction, every
--                            row copied into alumni_import_backup first
--
-- A name that differs by more than accents and case (a middle name, two
-- names in another order) is never joined automatically: it stays in
-- "Possibly the same person" (People > Time Machine) for the President
-- and the Vice-President to answer. Nothing is deleted except the empty
-- person a join absorbs, which people_join backs up first. Safe to run
-- twice: a second run finds nothing left to join.
-- =====================================================================

-- 1. THE JOIN ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.alumni_join_history(p_alumni uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a record;
  v_person uuid;
  v_tok text[];
  v_into uuid;
  v_n integer;
BEGIN
  SELECT id, name, surname INTO a FROM public.alumni WHERE id = p_alumni;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT person_id INTO v_person FROM public.person_records WHERE record_type = 'alumni' AND record_id = p_alumni;
  IF v_person IS NULL THEN v_person := public.person_for_alumni(p_alumni); END IF;
  IF v_person IS NULL THEN RETURN false; END IF;

  -- Already the person of a history: nothing to join.
  IF EXISTS (SELECT 1 FROM public.roster_entries e WHERE e.person_id = v_person) THEN RETURN false; END IF;

  v_tok := public.person_tokens(coalesce(a.name, '') || ' ' || coalesce(a.surname, ''));
  IF cardinality(v_tok) < 2 THEN RETURN false; END IF;

  SELECT min(h.id::text)::uuid, count(*) INTO v_into, v_n
    FROM public.people h
   WHERE h.id <> v_person
     AND public.person_tokens(h.first_name || ' ' || h.surname) = v_tok
     AND EXISTS (SELECT 1 FROM public.roster_entries e WHERE e.person_id = h.id)
     AND NOT EXISTS (SELECT 1 FROM public.person_records r WHERE r.person_id = h.id AND r.record_type = 'alumni')
     AND NOT EXISTS (
       SELECT 1 FROM public.people_match_decisions d
        WHERE d.decision = 'different'
          AND d.person_a = least(h.id, v_person) AND d.person_b = greatest(h.id, v_person));
  IF v_n IS DISTINCT FROM 1 THEN RETURN false; END IF;

  -- Never two records of the same kind on one person.
  IF EXISTS (
    SELECT 1 FROM public.person_records x JOIN public.person_records y ON y.record_type = x.record_type
     WHERE x.person_id = v_person AND y.person_id = v_into) THEN
    RETURN false;
  END IF;

  RETURN public.people_join(v_into, v_person, 'step113 alumni history');
END;
$$;
REVOKE ALL ON FUNCTION public.alumni_join_history(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alumni_join_history(uuid) TO service_role;

-- 2. EVERY NEW ALUMNUS, WHICHEVER WAY IT IS ADDED ----------------------
CREATE OR REPLACE FUNCTION public.person_link_new_alumni()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_person uuid;
  v_pending uuid;
BEGIN
  BEGIN
    -- A former member waiting in "to complete" is this person: link them
    -- and close the item.
    SELECT ap.id, ap.person_id INTO v_pending, v_person
    FROM public.alumni_pending ap JOIN public.people p ON p.id = ap.person_id
    WHERE ap.status = 'open' AND p.name_key = public.person_name_key(NEW.name, NEW.surname)
    ORDER BY ap.created_at LIMIT 1;
    IF v_pending IS NOT NULL THEN
      INSERT INTO public.person_records (person_id, record_type, record_id) VALUES (v_person, 'alumni', NEW.id)
      ON CONFLICT (record_type, record_id) DO NOTHING;
      UPDATE public.alumni_pending SET status = 'added', alumni_id = NEW.id, resolved_at = now() WHERE id = v_pending;
    ELSE
      PERFORM public.person_for_alumni(NEW.id);
    END IF;
    -- Step 113: and with the history the records hold under their name.
    PERFORM public.alumni_join_history(NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'person_link_new_alumni: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

-- Run by its trigger only: nobody calls it directly.
REVOKE ALL ON FUNCTION public.person_link_new_alumni() FROM PUBLIC, anon, authenticated;

-- A corrected name is looked for again.
CREATE OR REPLACE FUNCTION public.alumni_join_history_on_rename()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM public.alumni_join_history(NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'alumni_join_history_on_rename: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.alumni_join_history_on_rename() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS alumni_join_history_on_rename_trg ON public.alumni;
CREATE TRIGGER alumni_join_history_on_rename_trg
  AFTER UPDATE OF name, surname ON public.alumni
  FOR EACH ROW
  WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.surname IS DISTINCT FROM NEW.surname)
  EXECUTE FUNCTION public.alumni_join_history_on_rename();

-- 3. THE ALUMNI THERE ALREADY ------------------------------------------
DO $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT id FROM public.alumni ORDER BY created_at LOOP
    IF public.alumni_join_history(r.id) THEN n := n + 1; END IF;
  END LOOP;
  RAISE NOTICE 'Step 113: % alumni joined to their history.', n;
END $$;

-- 4. JOINED: THE FIRST REPORT COUNTS TOO --------------------------------
CREATE OR REPLACE FUNCTION public.people_overview_for(p_uid uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a jsonb := public.roster_access(p_uid);
  v_now text := public.current_semester_key();
  v_out jsonb;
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
             'reports', coalesce(au.n, 0)) AS o
    FROM public.person_records pr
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
REVOKE ALL ON FUNCTION public.people_overview_for(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.people_overview_for(uuid) TO service_role;

-- 5. THE IMPORT ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alumni_import_backup (
  batch_id    uuid        NOT NULL,
  alumni_id   uuid        NOT NULL,
  kind        text        NOT NULL CHECK (kind IN ('updated', 'added')),
  before      jsonb,
  imported_by uuid,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (batch_id, alumni_id)
);
ALTER TABLE public.alumni_import_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alumni_import_backup FROM anon, authenticated;

-- The rows the reader reviewed: with an id, the fields given are written
-- (a field left out is not touched, so an empty cell never erases
-- anything); without one, a new alumnus. One transaction, every row
-- copied first. Returns how many were updated, added and unchanged.
CREATE OR REPLACE FUNCTION public.alumni_import(p_rows jsonb, p_by uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch uuid := gen_random_uuid();
  r jsonb;
  cur public.alumni;
  v_id uuid;
  v_new uuid;
  n_up integer := 0;
  n_add integer := 0;
  n_same integer := 0;
  n_missing integer := 0;
  txt text;
BEGIN
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'The rows must be a list.'; END IF;
  IF jsonb_array_length(p_rows) > 2000 THEN RAISE EXCEPTION 'At most 2,000 rows at a time.'; END IF;

  FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_id := CASE WHEN coalesce(r ->> 'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (r ->> 'id')::uuid END;
    IF v_id IS NOT NULL THEN
      SELECT * INTO cur FROM public.alumni WHERE id = v_id FOR UPDATE;
      IF NOT FOUND THEN n_missing := n_missing + 1; CONTINUE; END IF;
      IF (r ? 'name' AND r ->> 'name' IS DISTINCT FROM cur.name)
         OR (r ? 'surname' AND r ->> 'surname' IS DISTINCT FROM cur.surname)
         OR (r ? 'graduation_year' AND (r ->> 'graduation_year')::integer IS DISTINCT FROM cur.graduation_year)
         OR (r ? 'company' AND r ->> 'company' IS DISTINCT FROM cur.company)
         OR (r ? 'city' AND r ->> 'city' IS DISTINCT FROM cur.city)
         OR (r ? 'linkedin_url' AND r ->> 'linkedin_url' IS DISTINCT FROM cur.linkedin_url)
         OR (r ? 'job_area' AND r ->> 'job_area' IS DISTINCT FROM cur.job_area)
         OR (r ? 'career_area' AND r ->> 'career_area' IS DISTINCT FROM cur.career_area) THEN
        INSERT INTO public.alumni_import_backup (batch_id, alumni_id, kind, before, imported_by)
        VALUES (v_batch, v_id, 'updated', to_jsonb(cur), p_by)
        ON CONFLICT (batch_id, alumni_id) DO NOTHING;
        UPDATE public.alumni SET
          name = CASE WHEN r ? 'name' THEN r ->> 'name' ELSE name END,
          surname = CASE WHEN r ? 'surname' THEN r ->> 'surname' ELSE surname END,
          graduation_year = CASE WHEN r ? 'graduation_year' THEN (r ->> 'graduation_year')::integer ELSE graduation_year END,
          company = CASE WHEN r ? 'company' THEN r ->> 'company' ELSE company END,
          city = CASE WHEN r ? 'city' THEN r ->> 'city' ELSE city END,
          linkedin_url = CASE WHEN r ? 'linkedin_url' THEN r ->> 'linkedin_url' ELSE linkedin_url END,
          job_area = CASE WHEN r ? 'job_area' THEN r ->> 'job_area' ELSE job_area END,
          career_area = CASE WHEN r ? 'career_area' THEN r ->> 'career_area' ELSE career_area END,
          career_area_manual = CASE WHEN r ? 'career_area' THEN (r ->> 'career_area') IS NOT NULL ELSE career_area_manual END
        WHERE id = v_id;
        n_up := n_up + 1;
      ELSE
        n_same := n_same + 1;
      END IF;
    ELSE
      txt := nullif(btrim(coalesce(r ->> 'name', '')), '');
      IF txt IS NULL OR nullif(btrim(coalesce(r ->> 'surname', '')), '') IS NULL OR (r ->> 'graduation_year') IS NULL THEN
        RAISE EXCEPTION 'A new alumnus needs a first name, a last name and a graduation year.';
      END IF;
      INSERT INTO public.alumni (name, surname, graduation_year, company, city, linkedin_url, job_area, career_area, career_area_manual)
      VALUES (r ->> 'name', r ->> 'surname', (r ->> 'graduation_year')::integer, r ->> 'company', r ->> 'city',
              r ->> 'linkedin_url', r ->> 'job_area', r ->> 'career_area', (r ->> 'career_area') IS NOT NULL)
      RETURNING id INTO v_new;
      INSERT INTO public.alumni_import_backup (batch_id, alumni_id, kind, before, imported_by)
      VALUES (v_batch, v_new, 'added', NULL, p_by);
      n_add := n_add + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('batch', v_batch, 'updated', n_up, 'added', n_add, 'unchanged', n_same, 'missing', n_missing);
END;
$$;
REVOKE ALL ON FUNCTION public.alumni_import(jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alumni_import(jsonb, uuid) TO service_role;

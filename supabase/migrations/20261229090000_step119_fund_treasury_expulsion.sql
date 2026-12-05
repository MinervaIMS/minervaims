-- =====================================================================
-- STEP 119 (1 of 2): the fund on an application, Treasury receipts and
-- the expulsion mark.
-- ---------------------------------------------------------------------
-- Safe to run twice: every column, constraint, bucket, function, trigger
-- and index is created only if missing or replaced as a whole. It adds
-- and fills new columns only: no existing value is changed or deleted,
-- and nothing is sent.
-- =====================================================================

-- ── 1. The fund a Portfolio Management applicant chooses ─────────────
-- Information for the recruiters (src/lib/portfolio-fund.ts); the
-- selection is the same for both funds. Null for every other applicant
-- and for every application received before this step.
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS portfolio_fund text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'applications_portfolio_fund_check') THEN
    ALTER TABLE public.applications ADD CONSTRAINT applications_portfolio_fund_check
      CHECK (portfolio_fund IS NULL OR portfolio_fund IN ('long-short', 'multi-asset'));
  END IF;
END $$;

-- ── 2. Treasury receipts ─────────────────────────────────────────────
-- A PDF of at most 10 MB per entry, in a private bucket that only the
-- admin-treasury function reaches (no policy lets a browser read or
-- write it). The amounts are never touched.
ALTER TABLE public.treasury_entries ADD COLUMN IF NOT EXISTS receipt_path text;
ALTER TABLE public.treasury_entries ADD COLUMN IF NOT EXISTS receipt_name text;
ALTER TABLE public.treasury_entries ADD COLUMN IF NOT EXISTS receipt_added_at timestamptz;
ALTER TABLE public.treasury_entries ADD COLUMN IF NOT EXISTS receipt_added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('treasury-receipts', 'treasury-receipts', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
   SET public = false, file_size_limit = 10485760, allowed_mime_types = ARRAY['application/pdf'];

-- ── 3. The expulsion mark ────────────────────────────────────────────
-- An expelled member's account and member record are deleted thirty days
-- after the expulsion (Privacy Policy, section 15), which took the fact
-- with them. It is now kept on the person, as a governance record: the
-- semester of the expulsion (Statute, Art. 9), when it was recorded and
-- by whom. It shows wherever the person's past semesters already show
-- (People > Time Machine and the person's record, People > Alumni and
-- Members), and nowhere on the public website.
ALTER TABLE public.people ADD COLUMN IF NOT EXISTS expelled_semester text;
ALTER TABLE public.people ADD COLUMN IF NOT EXISTS expelled_at timestamptz;
ALTER TABLE public.people ADD COLUMN IF NOT EXISTS expelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'people_expelled_semester_check') THEN
    ALTER TABLE public.people ADD CONSTRAINT people_expelled_semester_check
      CHECK (expelled_semester IS NULL OR expelled_semester ~ '^[0-9]{4}-(fall|spring)$');
  END IF;
END $$;

-- Setting a member's status to Expelled marks their person at once, in
-- the current semester (only when the person is not marked yet).
CREATE OR REPLACE FUNCTION public.members_mark_person_expelled()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NEW.membership_status = 'expelled'
     AND (TG_OP = 'INSERT' OR OLD.membership_status IS DISTINCT FROM 'expelled') THEN
    UPDATE public.people p
       SET expelled_semester = public.current_semester_key(), expelled_at = now(), expelled_by = auth.uid()
      FROM public.person_records pr
     WHERE pr.record_type = 'member' AND pr.record_id = NEW.id AND p.id = pr.person_id
       AND p.expelled_semester IS NULL;
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.members_mark_person_expelled() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS members_mark_person_expelled ON public.members;
CREATE TRIGGER members_mark_person_expelled
  AFTER INSERT OR UPDATE OF membership_status ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.members_mark_person_expelled();

-- Members expelled today (within their thirty days) are marked now; a
-- person already marked is left as they are.
UPDATE public.people p
   SET expelled_semester = public.current_semester_key(), expelled_at = coalesce(m.updated_at, now())
  FROM public.person_records pr JOIN public.members m ON m.id = pr.record_id
 WHERE pr.record_type = 'member' AND pr.person_id = p.id
   AND m.membership_status = 'expelled' AND p.expelled_semester IS NULL;

-- The President and the Vice-President record or remove the mark through
-- admin-rosters (set-expelled), which checks who is asking; the function
-- itself is for the service role alone. p_semester null removes it.
CREATE OR REPLACE FUNCTION public.person_set_expelled(p_person uuid, p_semester text, p_by uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE v jsonb;
BEGIN
  IF p_semester IS NOT NULL AND (p_semester !~ '^[0-9]{4}-(fall|spring)$'
     OR public.semester_ordinal(p_semester) > public.semester_ordinal(public.current_semester_key())) THEN
    RAISE EXCEPTION 'Choose a semester up to the current one.' USING ERRCODE = '22023';
  END IF;
  UPDATE public.people
     SET expelled_semester = p_semester,
         expelled_at = CASE WHEN p_semester IS NULL THEN NULL ELSE now() END,
         expelled_by = CASE WHEN p_semester IS NULL THEN NULL ELSE p_by END
   WHERE id = p_person
  RETURNING jsonb_build_object('person_id', id, 'first_name', first_name, 'surname', surname, 'expelled', expelled_semester) INTO v;
  RETURN v;
END;
$fn$;
REVOKE ALL ON FUNCTION public.person_set_expelled(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.person_set_expelled(uuid, text, uuid) TO service_role;

-- The readers say it: People > Time Machine (each row), the person's
-- record, and People > Members and Alumni (the overview).
CREATE OR REPLACE FUNCTION public.time_machine_for(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a jsonb := public.roster_access(p_uid); v_scope text := a ->> 'scope'; v_all boolean := (a ->> 'scope') = 'all';
  v_divs text[] := ARRAY(SELECT jsonb_array_elements_text(a -> 'divisions')); v_codes boolean := (a ->> 'show_codes')::boolean;
  v_now text := public.current_semester_key(); v_out jsonb;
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
        'linkedin_url', li.url, 'expelled', p.expelled_semester)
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
$function$;

CREATE OR REPLACE FUNCTION public.person_record_for(p_uid uuid, p_kind text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a jsonb := public.roster_access(p_uid); v_now text := public.current_semester_key(); v_person uuid; p record;
  v_career jsonb; v_reports jsonb; v_member jsonb; v_alumni jsonb;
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
    'division', public.roster_division_key(m.role, m.division), 'membership_status', m.membership_status, 'linkedin_url', m.linkedin_url)
  INTO v_member FROM public.person_records pr JOIN public.members m ON m.id = pr.record_id
  WHERE pr.person_id = v_person AND pr.record_type = 'member' LIMIT 1;
  SELECT jsonb_agg(jsonb_build_object('id', al.id, 'graduation_year', al.graduation_year, 'company', al.company,
    'job_area', al.job_area, 'city', al.city, 'linkedin_url', al.linkedin_url) ORDER BY al.graduation_year DESC)
  INTO v_alumni FROM public.person_records pr JOIN public.alumni al ON al.id = pr.record_id
  WHERE pr.person_id = v_person AND pr.record_type = 'alumni';
  RETURN jsonb_build_object('person_id', p.id, 'code', CASE WHEN (a ->> 'show_codes')::boolean THEN p.code END,
    'first_name', p.first_name, 'surname', p.surname, 'public_hidden', p.public_hidden,
    'expelled', CASE WHEN p.expelled_semester IS NOT NULL THEN jsonb_build_object('semester', p.expelled_semester,
      'label', public.semester_label(p.expelled_semester), 'at', p.expelled_at) END,
    'held_office', EXISTS (SELECT 1 FROM public.roster_entries e WHERE e.person_id = p.id AND public.roster_office_rank(e.role_label) IS NOT NULL),
    'current', v_now, 'career', v_career, 'reports', v_reports, 'member', v_member, 'alumni', coalesce(v_alumni, '[]'::jsonb), 'can_edit', (a ->> 'can_edit')::boolean);
END;
$function$;

CREATE OR REPLACE FUNCTION public.people_overview_for(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
             'reports', coalesce(au.n, 0),
             'expelled', pe.expelled_semester) AS o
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
$function$;

-- An expelled person is never offered under "To complete" in People >
-- Alumni.
CREATE OR REPLACE FUNCTION public.alumni_pending_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT ((public.roster_access(auth.uid()) ->> 'can_edit')::boolean) THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', ap.id, 'person_id', p.id, 'first_name', p.first_name, 'surname', p.surname,
             'last_semester', public.semester_label(ap.last_semester_key), 'last_semester_key', ap.last_semester_key,
             'last_role', ap.last_role, 'career', ap.career)
             ORDER BY public.semester_ordinal(ap.last_semester_key) DESC, p.surname, p.first_name), '[]'::jsonb)
    FROM public.alumni_pending ap JOIN public.people p ON p.id = ap.person_id
    WHERE ap.status = 'open' AND p.expelled_semester IS NULL);
END;
$function$;

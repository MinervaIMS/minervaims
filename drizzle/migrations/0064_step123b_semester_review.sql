-- =====================================================================
-- STEP 123b. Your semester, in review: the Society's figures for it.
-- ---------------------------------------------------------------------
-- My Profile > Commitment offers each member the story of a semester,
-- from the penultimate weekend of January (Fall) and of June (Spring)
-- until the next one. The member's own part is read as it is read
-- everywhere else: their roles through my_roster_history(), the reports
-- that name them through my_report_projects(), the events they attended
-- through admin-event-reg (my-tickets). This function adds only what is
-- the Society's, counted exactly as the key numbers count it
-- (refresh_key_numbers), within the semester asked:
--
--   * events held: the date confirmed and not in the future, no internal
--     meeting and no Association on Display stand; their titles, dates
--     and kinds (every member can already read the events);
--   * registrations to those events, every one (members and guests), as
--     a count only;
--   * reports published (they are public): their titles, divisions and
--     dates, and their pages, in all and per division;
--   * people on that semester's register per division, as counts (the
--     live register for the current semester, the roster history for a
--     past one, as my_roster_history reads them);
--   * alumni in the directory: the number the Society stands at today.
--
-- Never a name, an address or a registration row. Only an account that
-- was on that semester's register may ask, and only about a semester
-- that has begun. Read-only: it changes no data.
--
-- Idempotent: safe to run twice.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.semester_review(p_semester text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_current text := public.current_semester_key();
  v_today date := (now() AT TIME ZONE 'Europe/Rome')::date;
  v_person uuid;
  v_live boolean;
  v_year int;
  v_from date;
  v_to date;
  v_ids uuid[];
  v_events jsonb;
  v_regs int;
  v_reports int;
  v_pages int;
  v_measured int;
  v_published jsonb;
  v_divisions jsonb;
  v_alumni int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to read your semester.' USING ERRCODE = '42501';
  END IF;
  IF p_semester IS NULL OR p_semester !~ '^[0-9]{4}-(fall|spring)$' THEN
    RAISE EXCEPTION 'Unknown semester.' USING ERRCODE = '22023';
  END IF;
  IF public.semester_ordinal(p_semester) > public.semester_ordinal(v_current) THEN
    RAISE EXCEPTION 'That semester has not begun.' USING ERRCODE = '22023';
  END IF;
  v_live := p_semester = v_current;
  v_year := split_part(p_semester, '-', 1)::int;
  IF split_part(p_semester, '-', 2) = 'fall' THEN
    v_from := make_date(v_year, 9, 1);
    v_to := make_date(v_year + 1, 1, 31);
  ELSE
    v_from := make_date(v_year, 2, 1);
    v_to := make_date(v_year, 8, 31);
  END IF;

  -- Only someone on that semester's register.
  v_person := public.my_person_id();
  IF v_person IS NULL OR NOT (
       (v_live AND EXISTS (SELECT 1 FROM public.roster_live() l WHERE l.person_id = v_person))
    OR (NOT v_live AND EXISTS (SELECT 1 FROM public.roster_entries e
                                WHERE e.person_id = v_person AND e.semester_key = p_semester))
  ) THEN
    RAISE EXCEPTION 'This story is for the members of that semester.' USING ERRCODE = '42501';
  END IF;

  -- Events held, as the key numbers count them.
  SELECT coalesce(array_agg(e.id), '{}'::uuid[]),
         coalesce(jsonb_agg(jsonb_build_object(
           'title', e.title, 'date', e.date, 'event_type', e.event_type,
           'online', coalesce(e.online, false))
           ORDER BY e.date DESC, e.start_at DESC NULLS LAST), '[]'::jsonb)
    INTO v_ids, v_events
    FROM public.events e
   WHERE NOT coalesce(e.date_tbc, false)
     AND e.date IS NOT NULL
     AND e.date::date BETWEEN v_from AND least(v_to, v_today)
     AND e.aod_day_id IS NULL
     AND e.event_type NOT IN ('meeting', 'association_on_display');

  SELECT count(*)::int INTO v_regs
    FROM public.event_registrations r
   WHERE r.event_id = ANY (v_ids);

  -- Reports published, as the public archive lists them.
  SELECT count(*)::int, coalesce(sum(f.page_count), 0)::int, count(f.page_count)::int
    INTO v_reports, v_pages, v_measured
    FROM public.archive_files f
   WHERE f.status = 'published' AND f.deleted_at IS NULL
     AND f.date BETWEEN v_from AND v_to;

  SELECT coalesce(jsonb_agg(jsonb_build_object('title', x.title, 'division', x.division, 'date', x.date)
           ORDER BY x.date DESC, x.title), '[]'::jsonb)
    INTO v_published
    FROM (SELECT f.title, f.division::text AS division, f.date
            FROM public.archive_files f
           WHERE f.status = 'published' AND f.deleted_at IS NULL
             AND f.date BETWEEN v_from AND v_to
           ORDER BY f.date DESC, f.title
           LIMIT 60) x;

  -- Per division: reports, pages, and people on the register.
  WITH r AS (
    SELECT f.division::text AS division, count(*)::int AS reports,
           coalesce(sum(f.page_count), 0)::int AS pages
      FROM public.archive_files f
     WHERE f.status = 'published' AND f.deleted_at IS NULL
       AND f.date BETWEEN v_from AND v_to AND f.division IS NOT NULL
     GROUP BY 1
  ), m AS (
    SELECT x.division, count(DISTINCT x.person_id)::int AS people
      FROM (
        SELECT l.division_key AS division, l.person_id FROM public.roster_live() l WHERE v_live
        UNION ALL
        SELECT e.division_key, e.person_id FROM public.roster_entries e
         WHERE NOT v_live AND e.semester_key = p_semester
      ) x
     WHERE x.division IS NOT NULL AND x.person_id IS NOT NULL
     GROUP BY 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'division', coalesce(r.division, m.division),
           'reports', coalesce(r.reports, 0), 'pages', coalesce(r.pages, 0),
           'people', coalesce(m.people, 0))
           ORDER BY coalesce(r.division, m.division)), '[]'::jsonb)
    INTO v_divisions
    FROM r FULL JOIN m ON m.division = r.division;

  SELECT count(*)::int INTO v_alumni FROM public.alumni;

  RETURN jsonb_build_object(
    'semester', p_semester,
    'label', public.semester_label(p_semester),
    'from', v_from, 'to', v_to, 'live', v_live,
    'events_held', cardinality(v_ids),
    'events', v_events,
    'registrations', v_regs,
    'reports_published', v_reports,
    'reports', v_published,
    'pages_published', v_pages,
    'pages_measured', v_measured,
    'divisions', v_divisions,
    'alumni', v_alumni);
END;
$fn$;
REVOKE ALL ON FUNCTION public.semester_review(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.semester_review(text) TO authenticated, service_role;

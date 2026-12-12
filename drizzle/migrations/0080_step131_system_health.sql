-- =====================================================================
-- STEP 131: SYSTEM HEALTH AND THE ERROR REPORTS (decisions D5 and D8).
-- ---------------------------------------------------------------------
-- D5: no email. Settings, System health shows, for whoever looks, what
-- runs behind the scenes: the scheduled jobs and whether they failed,
-- the emails set aside or held, and the errors people met. It is open to
-- the association account, the President, the Vice President and the
-- Head of Operations, and to nobody else (a fixed page in Role
-- Permissions).
--
-- D8: our own simple error log. When a page fails, the site sends the
-- error message, the page address, the browser type and the time to the
-- `client-errors` function, which keeps them here: no name, no email
-- address, no account, no address of the device. The message and the
-- page are cleaned twice, in the browser and in the function
-- (src/lib/error-report.ts, mirrored as _shared/error-report.ts), so an
-- email address, a number, a code or a token never reaches the table.
-- The same error on the same page in the same browser is one row a day,
-- with a count. Reports are kept thirty days (Privacy Policy, sections
-- 4, 5 and 15) and deleted by `client_error_reports_prune`, every night.
--
-- Safe to run twice: every object is created only if missing or replaced
-- with the same definition, and the job is scheduled again in place.
-- Nothing existing is changed or deleted.
-- =====================================================================

-- ── 1. The error reports ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.client_error_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text NOT NULL CHECK (char_length(fingerprint) BETWEEN 1 AND 64),
  message     text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 300),
  page        text NOT NULL CHECK (char_length(page) BETWEEN 1 AND 200),
  browser     text NOT NULL CHECK (char_length(browser) BETWEEN 1 AND 60),
  area        text NOT NULL CHECK (area IN ('website', 'workspace')),
  kind        text NOT NULL CHECK (kind IN ('error', 'rejection', 'render')),
  day         date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Rome')::date,
  occurrences integer NOT NULL DEFAULT 1 CHECK (occurrences >= 1),
  first_seen  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS client_error_reports_one_a_day
  ON public.client_error_reports (fingerprint, browser, day);
CREATE INDEX IF NOT EXISTS client_error_reports_last_seen_idx
  ON public.client_error_reports (last_seen DESC);

-- Closed to the browser: written only by the function, read only through
-- system_health().
ALTER TABLE public.client_error_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_error_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.client_error_reports TO service_role;

-- ── 2. Keeping one report ─────────────────────────────────────────────
-- Called by the `client-errors` function with the service role, once its
-- own checks and the limit per address have passed. A new row a day is
-- refused past the daily ceiling (the counts of the rows already kept
-- still grow), so no flood can fill the table.
CREATE OR REPLACE FUNCTION public.client_error_add(
  p_fingerprint text, p_message text, p_page text, p_browser text, p_area text, p_kind text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_day date := (now() AT TIME ZONE 'Europe/Rome')::date;
  v_new integer;
BEGIN
  IF coalesce(p_fingerprint, '') = '' OR coalesce(p_message, '') = '' OR coalesce(p_page, '') = ''
     OR coalesce(p_browser, '') = '' OR p_area NOT IN ('website', 'workspace') OR p_kind NOT IN ('error', 'rejection', 'render') THEN
    RETURN false;
  END IF;

  UPDATE public.client_error_reports
     SET occurrences = LEAST(occurrences + 1, 1000000), last_seen = now()
   WHERE fingerprint = left(p_fingerprint, 64) AND browser = left(p_browser, 60) AND day = v_day;
  IF FOUND THEN RETURN true; END IF;

  SELECT count(*) INTO v_new FROM public.client_error_reports WHERE day = v_day;
  IF v_new >= 500 THEN RETURN false; END IF;

  INSERT INTO public.client_error_reports (fingerprint, message, page, browser, area, kind, day)
  VALUES (left(p_fingerprint, 64), left(p_message, 300), left(p_page, 200), left(p_browser, 60), p_area, p_kind, v_day)
  ON CONFLICT (fingerprint, browser, day)
  DO UPDATE SET occurrences = LEAST(public.client_error_reports.occurrences + 1, 1000000), last_seen = now();
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.client_error_add(text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_error_add(text, text, text, text, text, text) TO service_role;

-- ── 3. Thirty days, then deleted ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.client_error_reports_prune()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_gone integer;
BEGIN
  DELETE FROM public.client_error_reports WHERE last_seen < now() - interval '30 days';
  GET DIAGNOSTICS v_gone = ROW_COUNT;
  RETURN v_gone;
END;
$$;
REVOKE ALL ON FUNCTION public.client_error_reports_prune() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_error_reports_prune() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN PERFORM cron.unschedule('client_error_reports_prune'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule('client_error_reports_prune', '23 3 * * *', $cron$SELECT public.client_error_reports_prune()$cron$);
  END IF;
END $$;

-- ── 4. What System health shows ───────────────────────────────────────
-- One answer, for the four roles that open the page and for nobody else:
-- the caller's own roles are read, never another account's. Counts, job
-- names and email kinds only: no recipient, no person, no job's error
-- text (which can quote a row). Each part is read only if its source is
-- there, so the page answers on a database without pg_cron or pgmq.
CREATE OR REPLACE FUNCTION public.system_health()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_jobs jsonb := '[]'::jsonb;
  v_jobs_known boolean := false;
  v_queues jsonb := '[]'::jsonb;
  v_queues_known boolean := false;
  v_set_aside jsonb := '[]'::jsonb;
  v_emails jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_q text;
  v_len bigint;
  v_age integer;
BEGIN
  IF v_uid IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles r
     WHERE r.user_id = v_uid AND r.role::text IN ('admin', 'president', 'vice_president', 'head_of_operations')
  ) THEN
    RAISE EXCEPTION 'System health is open to the association account, the President, the Vice President and the Head of Operations.'
      USING ERRCODE = '42501';
  END IF;

  -- The scheduled jobs: each one's schedule, its last run and the runs
  -- that failed in the last 24 hours and 7 days.
  IF to_regclass('cron.job') IS NOT NULL AND to_regclass('cron.job_run_details') IS NOT NULL THEN
    BEGIN
      EXECUTE $q$
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'name', j.jobname, 'schedule', j.schedule, 'active', j.active,
                 'last_run', d.last_run, 'last_status', d.last_status,
                 'runs_24h', coalesce(d.runs_24h, 0), 'failed_24h', coalesce(d.failed_24h, 0),
                 'failed_7d', coalesce(d.failed_7d, 0))
               ORDER BY coalesce(d.failed_24h, 0) DESC, j.jobname), '[]'::jsonb)
          FROM cron.job j
          LEFT JOIN LATERAL (
            SELECT max(r.start_time) AS last_run,
                   (SELECT r2.status FROM cron.job_run_details r2 WHERE r2.jobid = j.jobid ORDER BY r2.start_time DESC LIMIT 1) AS last_status,
                   count(*) FILTER (WHERE r.start_time > now() - interval '24 hours') AS runs_24h,
                   count(*) FILTER (WHERE r.status = 'failed' AND r.start_time > now() - interval '24 hours') AS failed_24h,
                   count(*) FILTER (WHERE r.status = 'failed') AS failed_7d
              FROM cron.job_run_details r
             WHERE r.jobid = j.jobid AND r.start_time > now() - interval '7 days'
          ) d ON true
      $q$ INTO v_jobs;
      v_jobs_known := true;
    EXCEPTION WHEN OTHERS THEN
      v_jobs := '[]'::jsonb; v_jobs_known := false;
    END;
  END IF;

  -- The email queues: how many messages wait, and for how long the oldest.
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'pgmq') THEN
    BEGIN
      FOREACH v_q IN ARRAY ARRAY['auth_emails', 'transactional_emails'] LOOP
        IF to_regclass(format('pgmq.q_%s', v_q)) IS NOT NULL THEN
          EXECUTE format('SELECT count(*), coalesce(extract(epoch FROM now() - min(enqueued_at))::integer / 60, 0) FROM pgmq.%I', 'q_' || v_q)
            INTO v_len, v_age;
          v_queues := v_queues || jsonb_build_array(jsonb_build_object('name', v_q, 'waiting', v_len, 'oldest_minutes', v_age));
          v_queues_known := true;
        END IF;
      END LOOP;
    EXCEPTION WHEN OTHERS THEN
      v_queues := '[]'::jsonb; v_queues_known := false;
    END;
  END IF;

  -- Emails set aside (moved out of the queue after their retries or their
  -- time ran out), by kind, in the last 7 days.
  IF to_regclass('public.email_send_log') IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('template', t.template_name, 'count_24h', t.c24, 'count_7d', t.c7) ORDER BY t.c7 DESC, t.template_name), '[]'::jsonb)
      INTO v_set_aside
      FROM (
        SELECT l.template_name,
               count(DISTINCT coalesce(l.message_id, l.id::text)) FILTER (WHERE l.created_at > now() - interval '24 hours') AS c24,
               count(DISTINCT coalesce(l.message_id, l.id::text)) AS c7
          FROM public.email_send_log l
         WHERE l.status = 'dlq' AND l.created_at > now() - interval '7 days'
         GROUP BY l.template_name
      ) t;
  END IF;

  v_emails := jsonb_build_object(
    'set_aside', v_set_aside,
    'failed_24h', CASE WHEN to_regclass('public.email_send_log') IS NULL THEN 0 ELSE
      (SELECT count(DISTINCT coalesce(l.message_id, l.id::text)) FROM public.email_send_log l
        WHERE l.status = 'failed' AND l.created_at > now() - interval '24 hours') END,
    'held', CASE WHEN to_regclass('public.email_held') IS NULL THEN 0 ELSE
      (SELECT count(*) FROM public.email_held h WHERE h.released_at IS NULL) END,
    'next_release', CASE WHEN to_regclass('public.email_held') IS NULL THEN NULL ELSE
      (SELECT min(h.release_at) FROM public.email_held h WHERE h.released_at IS NULL) END,
    'queues', v_queues,
    'queues_known', v_queues_known
  );

  -- The errors people met, newest first (at most 200 rows of the 30 days).
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'message', e.message, 'page', e.page, 'browser', e.browser, 'area', e.area, 'kind', e.kind,
           'occurrences', e.occurrences, 'first_seen', e.first_seen, 'last_seen', e.last_seen)
         ORDER BY e.last_seen DESC), '[]'::jsonb)
    INTO v_errors
    FROM (SELECT * FROM public.client_error_reports ORDER BY last_seen DESC LIMIT 200) e;

  RETURN jsonb_build_object(
    'generated_at', now(),
    'jobs', v_jobs,
    'jobs_known', v_jobs_known,
    'emails', v_emails,
    'errors', v_errors,
    'errors_total', (SELECT coalesce(sum(occurrences), 0) FROM public.client_error_reports),
    'errors_24h', (SELECT coalesce(sum(occurrences), 0) FROM public.client_error_reports WHERE last_seen > now() - interval '24 hours')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.system_health() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.system_health() TO authenticated;

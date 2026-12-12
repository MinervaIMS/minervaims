-- =====================================================================
-- Step 132: System health answers in time.
-- ---------------------------------------------------------------------
-- Step 131's system_health() read the scheduler's log once for every
-- job, filtering on the job and the date. That log has no index on
-- either, and one job (the email queue) writes a line every five
-- seconds: several million lines since May 2026. Twenty-odd passes over
-- them took far longer than the eight seconds the database gives a
-- signed-in reader, so the page never opened on the live data.
--
-- The log is now read ONCE, from its newest line backwards along its
-- primary key, and no further than 60,000 lines (about three days at
-- the email queue's pace): that is a short walk of an index, whatever
-- the size of the log. Everything a job needs is worked out from those
-- lines in the same pass: its last run and result, its runs and its
-- failures in the last 24 hours, and its failures in the lines read (at
-- most 7 days). The answer says how far back the log was read
-- (`jobs_since`), so the page never claims a week it did not see.
--
-- The email log is read once as well (it was read twice).
--
-- The function no longer builds any command from text (Step 131 did,
-- for tables that may be absent): every statement is written out and is
-- only reached where its table exists.
--
-- Nothing else changes: the same four roles, the same counts, job names
-- and email kinds, never a recipient or a job's error text, and no table
-- is touched. Safe to run twice: it only replaces the function.
-- =====================================================================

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
  v_jobs_since timestamptz;
  v_jobs_whole boolean := true;
  v_queues jsonb := '[]'::jsonb;
  v_queues_known boolean := false;
  v_set_aside jsonb := '[]'::jsonb;
  v_failed_24h bigint := 0;
  v_emails jsonb;
  v_errors jsonb := '[]'::jsonb;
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

  -- The scheduled jobs, from the newest 60,000 lines of the scheduler's
  -- log, read once along its primary key. Plain SQL, no command built
  -- from text: the tables are named here, and the statement is only
  -- reached where they exist.
  IF to_regclass('cron.job') IS NOT NULL AND to_regclass('cron.job_run_details') IS NOT NULL THEN
    BEGIN
      WITH recent AS MATERIALIZED (
        SELECT r.runid, r.jobid, r.status, r.start_time
          FROM cron.job_run_details r
         ORDER BY r.runid DESC
         LIMIT 60000
      ), per_job AS (
        SELECT x.jobid,
               max(x.start_time) AS last_run,
               (max(ARRAY[lpad(x.runid::text, 20, '0'), coalesce(x.status, '')]))[2] AS last_status,
               count(*) FILTER (WHERE x.start_time > now() - interval '24 hours') AS runs_24h,
               count(*) FILTER (WHERE x.status = 'failed' AND x.start_time > now() - interval '24 hours') AS failed_24h,
               count(*) FILTER (WHERE x.status = 'failed' AND x.start_time > now() - interval '7 days') AS failed_7d
          FROM recent x
         GROUP BY x.jobid
      )
      SELECT coalesce(jsonb_agg(jsonb_build_object(
               'name', j.jobname, 'schedule', j.schedule, 'active', j.active,
               'last_run', d.last_run, 'last_status', nullif(d.last_status, ''),
               'runs_24h', coalesce(d.runs_24h, 0), 'failed_24h', coalesce(d.failed_24h, 0),
               'failed_7d', coalesce(d.failed_7d, 0))
             ORDER BY coalesce(d.failed_24h, 0) DESC, j.jobname), '[]'::jsonb),
             (SELECT min(start_time) FROM recent),
             (SELECT count(*) < 60000 FROM recent)
        INTO v_jobs, v_jobs_since, v_jobs_whole
        FROM cron.job j
        LEFT JOIN per_job d ON d.jobid = j.jobid;
      v_jobs_known := true;
    EXCEPTION WHEN OTHERS THEN
      v_jobs := '[]'::jsonb; v_jobs_known := false; v_jobs_since := NULL; v_jobs_whole := true;
    END;
  END IF;

  -- The email queues: how many messages wait, and for how long the oldest.
  IF to_regclass('pgmq.q_auth_emails') IS NOT NULL THEN
    BEGIN
      SELECT count(*), coalesce(extract(epoch FROM now() - min(q.enqueued_at))::integer / 60, 0)
        INTO v_len, v_age FROM pgmq.q_auth_emails q;
      v_queues := v_queues || jsonb_build_array(jsonb_build_object('name', 'auth_emails', 'waiting', v_len, 'oldest_minutes', v_age));
      v_queues_known := true;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  IF to_regclass('pgmq.q_transactional_emails') IS NOT NULL THEN
    BEGIN
      SELECT count(*), coalesce(extract(epoch FROM now() - min(q.enqueued_at))::integer / 60, 0)
        INTO v_len, v_age FROM pgmq.q_transactional_emails q;
      v_queues := v_queues || jsonb_build_array(jsonb_build_object('name', 'transactional_emails', 'waiting', v_len, 'oldest_minutes', v_age));
      v_queues_known := true;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  -- Emails set aside (moved out of the queue after their retries or their
  -- time ran out) by kind in the last 7 days, and the sends that failed in
  -- the last 24 hours: one pass over the last 7 days of the email log.
  IF to_regclass('public.email_send_log') IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('template', t.template_name, 'count_24h', t.c24, 'count_7d', t.c7)
                              ORDER BY t.c7 DESC, t.template_name) FILTER (WHERE t.c7 > 0), '[]'::jsonb),
           coalesce(sum(t.f24), 0)
      INTO v_set_aside, v_failed_24h
      FROM (
        SELECT l.template_name,
               count(DISTINCT coalesce(l.message_id, l.id::text)) FILTER (WHERE l.status = 'dlq' AND l.created_at > now() - interval '24 hours') AS c24,
               count(DISTINCT coalesce(l.message_id, l.id::text)) FILTER (WHERE l.status = 'dlq') AS c7,
               count(DISTINCT coalesce(l.message_id, l.id::text)) FILTER (WHERE l.status = 'failed' AND l.created_at > now() - interval '24 hours') AS f24
          FROM public.email_send_log l
         WHERE l.created_at > now() - interval '7 days' AND l.status IN ('dlq', 'failed')
         GROUP BY l.template_name
      ) t;
  END IF;

  v_emails := jsonb_build_object(
    'set_aside', v_set_aside,
    'failed_24h', v_failed_24h,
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
    -- How far back the scheduler's log was read; null when all of it was.
    'jobs_since', CASE WHEN v_jobs_whole THEN NULL ELSE v_jobs_since END,
    'emails', v_emails,
    'errors', v_errors,
    'errors_total', (SELECT coalesce(sum(occurrences), 0) FROM public.client_error_reports),
    'errors_24h', (SELECT coalesce(sum(occurrences), 0) FROM public.client_error_reports WHERE last_seen > now() - interval '24 hours')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.system_health() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.system_health() TO authenticated;

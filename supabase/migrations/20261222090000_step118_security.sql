-- =====================================================================
-- STEP 118: THE SECURITY CHECK, TWO DOORS NARROWED.
-- ---------------------------------------------------------------------
-- 1. THE ACTIVITY LOG CANNOT BE FLOODED. A signed-in person writes their
--    own entries (log_activity, and the audit of their direct writes),
--    stamped with who they are (activity_logs_stamp_identity). Nothing
--    limited how many: the log keeps at most 200,000 entries
--    (trim_activity_logs), so a script run from any account, an
--    applicant's included, could have pushed everybody else's entries
--    out. Now a person writes at most 3,000 entries in ten minutes, far
--    above any day's work; an account with no role beyond member,
--    applicant or alumnus at most 120 in ten minutes and 2,000 in all
--    (the log keeps ninety days). Past that the entry is left out quietly, and
--    the write it records goes ahead as before. Entries written by the
--    Society's functions (the service role) are not counted.
--
-- 2. THE NEWSLETTER CANNOT BE FLOODED, AND DOES NOT SAY WHO IS ON IT.
--    Anybody may subscribe from the footer or the Events page. An
--    address must now look like one, at most 120 sign-ups are taken in
--    ten minutes (a script filling the list with other people's
--    addresses would have the Society writing to strangers), and an
--    address already on the list is taken without an error, so the form
--    no longer tells a stranger whether someone subscribed.
--
-- Safe to run twice: functions are replaced, the index is created only
-- if missing, the trigger is dropped and created again. No row is
-- changed or deleted.
-- =====================================================================

CREATE INDEX IF NOT EXISTS activity_logs_user_created_idx
  ON public.activity_logs (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.activity_logs_stamp_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid   uuid := auth.uid();
  v_email text;
  v_role  text;
  v_low   boolean;
  v_burst integer;
BEGIN
  IF v_uid IS NULL OR coalesce(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  SELECT role::text INTO v_role
    FROM public.user_roles
   WHERE user_id = v_uid
   ORDER BY public.member_rank(role, COALESCE(division, 'none')) ASC
   LIMIT 1;

  -- Step 118: never enough entries from one person to push anyone
  -- else's out of the log. Left out quietly; the write itself goes on.
  -- Every new account holds `member` from its first day (handle_new_user),
  -- an applicant `candidate` beside it: a person counts as part of the
  -- Society here only through a role beyond those.
  v_low := NOT EXISTS (
    SELECT 1 FROM public.user_roles
     WHERE user_id = v_uid AND role::text NOT IN ('member', 'pending', 'candidate', 'alumni'));
  v_burst := CASE WHEN v_low THEN 120 ELSE 3000 END;
  IF (SELECT count(*) FROM (
        SELECT 1 FROM public.activity_logs
         WHERE user_id = v_uid AND created_at > now() - interval '10 minutes'
         LIMIT v_burst) recent) >= v_burst THEN
    RETURN NULL;
  END IF;
  IF v_low AND (SELECT count(*) FROM (
        SELECT 1 FROM public.activity_logs WHERE user_id = v_uid LIMIT 2000) kept) >= 2000 THEN
    RETURN NULL;
  END IF;

  NEW.user_id     := v_uid;
  NEW.user_email  := COALESCE(v_email, '');
  NEW.user_role   := COALESCE(v_role, 'member');
  NEW.action      := left(NEW.action, 80);
  NEW.entity_type := left(NEW.entity_type, 100);
  NEW.entity_name := left(NEW.entity_name, 300);
  NEW.section     := left(NEW.section, 120);
  NEW.subsection  := left(NEW.subsection, 120);
  IF NEW.details IS NOT NULL AND pg_column_size(NEW.details) > 16384 THEN
    NEW.details := jsonb_build_object('note', 'Details left out: too long to keep.');
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.newsletter_signup_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- The Society's own functions add and import as before.
  IF coalesce(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;
  -- normalize_newsletter_email (an earlier trigger, by name) has already
  -- trimmed the address and put it in lower case.
  IF NEW.email IS NULL OR NEW.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Please enter a valid email address.' USING ERRCODE = 'check_violation';
  END IF;
  -- Already on the list: taken without an error, so the form says the
  -- same to everyone.
  IF EXISTS (SELECT 1 FROM public.newsletter_subscribers WHERE email = NEW.email) THEN
    RETURN NULL;
  END IF;
  IF (SELECT count(*) FROM (
        SELECT 1 FROM public.newsletter_subscribers
         WHERE created_at > now() - interval '10 minutes' LIMIT 120) recent) >= 120 THEN
    RAISE EXCEPTION 'Too many sign-ups at once. Please try again in a few minutes.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;

-- Both run only as triggers: nobody calls them, so nobody is granted them
-- (a trigger fires whatever the writer's own rights on its function).
REVOKE ALL ON FUNCTION public.activity_logs_stamp_identity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.newsletter_signup_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS throttle_newsletter_signup ON public.newsletter_subscribers;
CREATE TRIGGER throttle_newsletter_signup
  BEFORE INSERT ON public.newsletter_subscribers
  FOR EACH ROW EXECUTE FUNCTION public.newsletter_signup_guard();

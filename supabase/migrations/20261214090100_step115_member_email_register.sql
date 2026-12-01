-- =====================================================================
-- STEP 115: EVERY EMAIL A MEMBER HAS RECEIVED, IN PEOPLE > MEMBERS.
-- ---------------------------------------------------------------------
-- People > Members counts, beside each member, the automatic emails they
-- have received this semester, and lists them on a press (Step 110). The
-- list missed many: event and fee emails above all. Three causes, all in
-- how the emails were looked up, none in how they are sent:
--
--   1. The workspace read the register of sent emails 150 addresses at a
--      time, oldest first, and the database hands back at most 1,000 rows
--      per read. Each email writes two rows or more (queued, then sent),
--      so a semester's register passed 1,000 rows long before its end and
--      everything after that point, the newest emails (fees, the latest
--      events), was never read.
--   2. Addresses were compared letter for letter: an email sent to
--      "Name.Surname@..." was not found under "name.surname@...".
--   3. Only the address on the member register was looked at. An event
--      confirmation goes to the address typed on the registration, and an
--      account email to the account's address, which can differ.
--
-- Now one call answers for every member at once, inside the database, so
-- no row limit applies:
--
--   member_email_addresses(ids)   every address a member is known by: the
--                                 register, their account, their profile,
--                                 their event registrations, waiting lists
--                                 and interest, commitment requests, the
--                                 fee registers and their application. An
--                                 address known for two members counts for
--                                 neither, so nobody is shown another
--                                 person's email.
--   member_email_register(ids, since)
--                                 for each member, every message sent to
--                                 any of those addresses since the day
--                                 given, one entry per message whatever
--                                 rows its sending wrote, with its best
--                                 outcome (sent before failed before
--                                 waiting) and the address it went to.
--                                 Copies held back as duplicates are not
--                                 emails and are left out.
--
-- Both are closed to every browser: only the workspace's server reads
-- them, for the roles that read the Sent Emails register, as before.
-- Adds one index (addresses in lower case, newest first) and two
-- functions. Nothing is deleted or rewritten, no email is sent, and it
-- holds no personal data. Safe to run twice.
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient_lower
  ON public.email_send_log (lower(btrim(recipient_email)), created_at DESC);

CREATE OR REPLACE FUNCTION public.member_email_addresses(p_member_ids uuid[])
RETURNS TABLE(member_id uuid, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH m AS MATERIALIZED (
    SELECT id, user_id, email FROM public.members
  ), known AS (
    SELECT m.id AS member_id, m.email AS email FROM m
    UNION ALL SELECT m.id, u.email FROM m JOIN auth.users u ON u.id = m.user_id
    UNION ALL SELECT m.id, p.email FROM m JOIN public.profiles p ON p.id = m.user_id
    UNION ALL SELECT m.id, r.email FROM m JOIN public.event_registrations r
      ON r.member_id = m.id OR (m.user_id IS NOT NULL AND r.user_id = m.user_id)
    UNION ALL SELECT m.id, w.email FROM m JOIN public.event_waitlist w
      ON m.user_id IS NOT NULL AND w.user_id = m.user_id
    UNION ALL SELECT m.id, i.email FROM m JOIN public.event_interest i
      ON i.member_id = m.id OR (m.user_id IS NOT NULL AND i.user_id = m.user_id)
    UNION ALL SELECT m.id, c.email FROM m JOIN public.commitment_requests c
      ON c.member_id = m.id OR (m.user_id IS NOT NULL AND c.user_id = m.user_id)
    UNION ALL SELECT m.id, s.email FROM m JOIN public.semester_members s ON s.member_id = m.id
    UNION ALL SELECT m.id, a.email FROM m JOIN public.applications a
      ON m.user_id IS NOT NULL AND a.user_id = m.user_id
  ), clean AS (
    SELECT DISTINCT member_id, lower(btrim(email)) AS email
      FROM known
     WHERE email IS NOT NULL AND btrim(email) LIKE '%_@_%'
  ), own AS (
    -- An address two members share belongs to neither here.
    SELECT email FROM clean GROUP BY email HAVING count(DISTINCT member_id) = 1
  )
  SELECT c.member_id, c.email
    FROM clean c JOIN own o ON o.email = c.email
   WHERE c.member_id = ANY (p_member_ids);
$$;
REVOKE ALL ON FUNCTION public.member_email_addresses(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_email_addresses(uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.member_email_register(p_member_ids uuid[], p_since timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH addr AS MATERIALIZED (
    SELECT member_id, email FROM public.member_email_addresses(p_member_ids)
  ), r AS MATERIALIZED (
    SELECT a.member_id, coalesce(l.message_id, l.id::text) AS msg, l.template_name,
           lower(btrim(l.recipient_email)) AS email, l.status, l.created_at
      FROM addr a
      JOIN public.email_send_log l ON lower(btrim(l.recipient_email)) = a.email
     WHERE l.created_at >= p_since
       AND l.status <> 'duplicate'
  ), best AS (
    -- One entry per message: its best outcome, dated by its first row.
    SELECT DISTINCT ON (member_id, msg)
           member_id, msg, template_name, email, status,
           min(created_at) OVER (PARTITION BY member_id, msg) AS at
      FROM r
     ORDER BY member_id, msg,
              CASE status WHEN 'sent' THEN 5 WHEN 'bounced' THEN 4 WHEN 'complained' THEN 4
                          WHEN 'failed' THEN 3 WHEN 'dlq' THEN 3 WHEN 'suppressed' THEN 2
                          WHEN 'rate_limited' THEN 1 ELSE 0 END DESC,
              created_at DESC
  ), per AS (
    SELECT member_id, jsonb_build_object(
             'received', count(*) FILTER (WHERE status = 'sent'),
             'items', jsonb_agg(jsonb_build_object(
                        'key', msg, 'template', template_name, 'status', status, 'at', at, 'to', email)
                      ORDER BY at DESC, msg)) AS j
      FROM best
     GROUP BY member_id
  )
  SELECT coalesce(jsonb_object_agg(member_id::text, j), '{}'::jsonb) FROM per;
$$;
REVOKE ALL ON FUNCTION public.member_email_register(uuid[], timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_email_register(uuid[], timestamptz) TO service_role;

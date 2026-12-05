-- lovable-cron-fallback-reviewed: package-specified cadence; held emails must leave within minutes of working hours opening and report emails ten minutes after publication
-- =====================================================================
-- STEP 119 (2 of 2): when emails go out, and the two report emails.
-- ---------------------------------------------------------------------
-- 1. WORKING HOURS. Each automatic email has a window
--    (auto_email_templates.send_window): 'immediate' (at once, at any
--    hour) or 'working_hours' (Monday to Friday 08:00 to 20:00, Saturday
--    09:00 to 17:00, Rome time, never on Sunday). An email whose window
--    is closed waits in email_held and goes when it opens. The windows
--    each email starts with are those of
--    supabase/functions/_shared/email-send-window.ts; the President can
--    change them in Settings > Emails. Set once, when the column is
--    added: a second run never overwrites a window changed since.
-- 2. THE REPORT EMAILS. When a report is published, report_publications
--    remembers when (a table of its own, so that archive_files and its
--    updated_at, which the report page and the search engines read, are
--    never touched). Ten minutes later the member who uploaded it is
--    thanked (ws_report_upload_thanks); after twelve hours still
--    published, in working hours, Media & Communication is asked to cover
--    it (ws_report_media_coverage). Once per report, never for a report
--    published before this step, and never for a report dated more than
--    sixty days before its publication (the archive's older reports).
--
-- Safe to run twice. It adds columns, tables, functions and two
-- scheduled jobs; it changes no existing row except the window of the
-- emails listed below, the first time only. Nothing is sent by running it.
-- =====================================================================

-- ── 1a. The window of each email ──────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'auto_email_templates' AND column_name = 'send_window') THEN
    ALTER TABLE public.auto_email_templates ADD COLUMN send_window text NOT NULL DEFAULT 'immediate';
    ALTER TABLE public.auto_email_templates ADD CONSTRAINT auto_email_templates_send_window_check
      CHECK (send_window IN ('immediate', 'working_hours'));
    UPDATE public.auto_email_templates SET send_window = 'working_hours'
     WHERE key IN ('rejection_pre_interview', 'rejection_post_interview', 'division_reassignment', 'offer_withdrawn', 'offer_expired', 'staff_offer_sent', 'staff_offer_accepted', 'staff_offer_declined', 'staff_offer_expired', 'commitment_request', 'commitment_reminder', 'ws_fee_collection', 'ws_membership_reminder', 'ws_fee_payment_received', 'ws_complete_profile', 'ws_event_thank_you', 'company_visit_not_selected', 'ws_report_media_coverage');
  END IF;
END $$;

-- ── 1b. Working hours, as the database reads them ─────────────────────
-- Twins of inWorkingHours and nextWorkingTime in email-send-window.ts
-- (scripts/step119.test.mjs compares them).
CREATE OR REPLACE FUNCTION public.email_in_working_hours(p_at timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $fn$
  SELECT CASE extract(isodow FROM (p_at AT TIME ZONE 'Europe/Rome'))::int
    WHEN 7 THEN false
    WHEN 6 THEN (p_at AT TIME ZONE 'Europe/Rome')::time >= time '09:00' AND (p_at AT TIME ZONE 'Europe/Rome')::time < time '17:00'
    ELSE (p_at AT TIME ZONE 'Europe/Rome')::time >= time '08:00' AND (p_at AT TIME ZONE 'Europe/Rome')::time < time '20:00'
  END
$fn$;

CREATE OR REPLACE FUNCTION public.email_next_working_time(p_at timestamptz)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $fn$
DECLARE d date := (p_at AT TIME ZONE 'Europe/Rome')::date; i int; v_open timestamptz; dow int;
BEGIN
  IF public.email_in_working_hours(p_at) THEN RETURN p_at; END IF;
  FOR i IN 0..7 LOOP
    dow := extract(isodow FROM d + i)::int;
    CONTINUE WHEN dow = 7;
    v_open := ((d + i) + CASE WHEN dow = 6 THEN time '09:00' ELSE time '08:00' END) AT TIME ZONE 'Europe/Rome';
    IF v_open > p_at THEN RETURN v_open; END IF;
  END LOOP;
  RETURN p_at;
END;
$fn$;
REVOKE ALL ON FUNCTION public.email_in_working_hours(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_next_working_time(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_in_working_hours(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.email_next_working_time(timestamptz) TO service_role;

-- ── 1c. The emails waiting for working hours ──────────────────────────
CREATE TABLE IF NOT EXISTS public.email_held (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_name  text NOT NULL,
  payload     jsonb NOT NULL,
  label       text,
  release_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz
);
CREATE INDEX IF NOT EXISTS email_held_due_idx ON public.email_held (release_at) WHERE released_at IS NULL;
ALTER TABLE public.email_held ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_held FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.email_held TO service_role;

-- Every email reaches the queue here, from the database and from the
-- send-transactional-email function alike. An email whose window is
-- closed waits; everything else goes on exactly as before. A test sent
-- from Settings > Emails goes at once (enqueue_app_email_now).
CREATE OR REPLACE FUNCTION public.enqueue_email(queue_name text, payload jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_window text; v_release timestamptz;
BEGIN
  IF queue_name = 'transactional_emails' AND coalesce(current_setting('mims.email_send_now', true), '') <> 'on' THEN
    SELECT t.send_window INTO v_window FROM public.auto_email_templates t WHERE t.key = payload ->> 'label';
    IF v_window = 'working_hours' AND NOT public.email_in_working_hours(now()) THEN
      v_release := public.email_next_working_time(now());
      INSERT INTO public.email_held (queue_name, payload, label, release_at)
      VALUES (queue_name, payload, payload ->> 'label', v_release);
      UPDATE public.email_send_log
         SET error_message = 'Held for working hours until ' || to_char(v_release AT TIME ZONE 'Europe/Rome', 'FMDay DD Mon, HH24:MI')
       WHERE message_id = payload ->> 'message_id' AND status = 'pending';
      RETURN 0;
    END IF;
  END IF;
  RETURN pgmq.send(queue_name, payload);
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN pgmq.send(queue_name, payload);
END;
$function$;

-- The held emails go when their window opens, oldest first, each with a
-- fresh queued_at so the queue's one-hour limit counts from now.
CREATE OR REPLACE FUNCTION public.release_held_emails()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE r record; n int := 0;
BEGIN
  IF NOT public.email_in_working_hours(now()) THEN RETURN 0; END IF;
  FOR r IN SELECT * FROM public.email_held WHERE released_at IS NULL AND release_at <= now()
           ORDER BY release_at, created_at LIMIT 300 FOR UPDATE SKIP LOCKED LOOP
    UPDATE public.email_held SET released_at = now() WHERE id = r.id;
    PERFORM pgmq.send(r.queue_name, jsonb_set(r.payload, '{queued_at}',
      to_jsonb(to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
    UPDATE public.email_send_log SET error_message = NULL
     WHERE message_id = r.payload ->> 'message_id' AND status = 'pending' AND error_message LIKE 'Held for working hours%';
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$fn$;
REVOKE ALL ON FUNCTION public.release_held_emails() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_held_emails() TO service_role;

-- A test from Settings > Emails: the same email, at once.
CREATE OR REPLACE FUNCTION public.enqueue_app_email_now(p_key text, p_to text, p_vars jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  PERFORM set_config('mims.email_send_now', 'on', true);
  PERFORM public.enqueue_app_email(p_key, p_to, p_vars);
  PERFORM set_config('mims.email_send_now', 'off', true);
END;
$fn$;
REVOKE ALL ON FUNCTION public.enqueue_app_email_now(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_app_email_now(text, text, jsonb) TO service_role;

-- ── 2a. The two report emails ─────────────────────────────────────────
INSERT INTO public.auto_email_templates (key, name, subject, body, connected, optout_topic, trigger_description, recipient_description, schedule_description, send_window)
VALUES ('ws_report_media_coverage', $s119n0$Workspace · new report to cover on social media$s119n0$, $s119s0$New report to cover: {{report_title}} | Minerva IMS$s119s0$, $s119b0$<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>New report to cover: {{report_title}} | Minerva IMS</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>body,table,td,p,a{font-family:Calibri,Arial,sans-serif!important;}</style><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0;}
img{border:0;-ms-interpolation-mode:bicubic;}
a{color:#1F0F4D;}
.m-logo-d{display:none;max-height:0;overflow:hidden;mso-hide:all;}
@media only screen and (max-width:620px){
  .m-shell{width:100%!important;}
  .m-pad{padding-left:22px!important;padding-right:22px!important;}
  .m-h1{font-size:25px!important;}
  .m-sc{font-size:11px!important;letter-spacing:.1em!important;}
  .m-btn-t{width:100%!important;}
  .m-btn-a{display:block!important;text-align:center!important;}
  .m-kv-l,.m-kv-v{display:block!important;width:auto!important;padding-left:0!important;}
  .m-kv-l{padding-bottom:0!important;}
  .m-kv-v{padding-top:2px!important;}
  .m-nowrap-s{font-size:15px!important;}
  .m-stack-s{display:block!important;}
  .m-stack-s .m-dot{display:none!important;}
}
@media (prefers-color-scheme:dark){
  .m-page{background:#0D0D0D!important;}
  .m-box{background:#262626!important;}
  .m-ink{color:#F2F2F2!important;}
  .m-muted{color:#A6A6A6!important;}
  .m-line{border-color:#333333!important;}
  .m-rule{border-color:#6F54DE!important;}
  .m-link,.m-ink a,.m-muted a{color:#A99ED6!important;}
  .m-btn,.m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;color:#FFFFFF!important;}
  .m-logo-l{display:none!important;}
  .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
}
[data-ogsc] .m-ink{color:#F2F2F2!important;}
[data-ogsc] .m-muted{color:#A6A6A6!important;}
[data-ogsc] .m-link,[data-ogsc] .m-ink a,[data-ogsc] .m-muted a{color:#A99ED6!important;}
[data-ogsc] .m-logo-l{display:none!important;}
[data-ogsc] .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
[data-ogsb] .m-page{background:#0D0D0D!important;}
[data-ogsb] .m-box{background:#262626!important;}
[data-ogsb] .m-btn,[data-ogsb] .m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;}
[data-ogsb] .m-rule{border-color:#6F54DE!important;}
[data-ogsb] .m-line{border-color:#333333!important;}
</style>
</head>
<body class="m-page" data-mims-layout="2" style="margin:0;padding:0;background:#FFFFFF;">
<div class="m-pre" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">{{report_title}} is live on the website. Please cover it on Instagram and LinkedIn within 48 hours.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-page" style="background:#FFFFFF;"><tr><td align="center" style="padding:0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="m-shell m-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;margin:0 auto;">
<tr><td class="m-pad" align="center" style="padding:34px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center"><img class="m-logo-l" src="https://minervaims.org/email/minerva-logo-light.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /><!--[if !mso]><!--><div class="m-logo-d" style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><img src="https://minervaims.org/email/minerva-logo-dark.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /></div><!--<![endif]--></td></tr></table><p class="m-ink m-sc" style="margin:12px 0 0;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:13px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;color:#1F0F4D;"><span class="m-ink" style="color:#1F0F4D;">Minerva Investment Management Society</span></p></td></tr>
<tr><td class="m-pad" style="padding:22px 40px 0;"><div class="m-rule" style="border-top:1px solid #1F0F4D;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="m-pad" style="padding:28px 40px 4px;"><h1 class="m-h1 m-ink" style="margin:0 0 18px;font-family:'Times New Roman',Times,Georgia,serif;font-size:28px;line-height:1.25;font-weight:400;color:#141414;">A new report to cover</h1></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Dear {{first_name}},</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">A new report is live on the website: <strong>{{report_title}}</strong>. Please agree within Media &amp; Communication who does what, and cover it on Instagram and on LinkedIn within the next 48 hours.</p></td></tr>
<tr><td class="m-pad" style="padding:4px 40px 22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="m-rule" style="border-left:2px solid #1F0F4D;padding:2px 0 2px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="m-kv-l m-muted" valign="top" style="width:104px;padding:6px 12px 6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#737373;">Report</td><td class="m-kv-v m-ink" valign="top" style="padding:6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#141414;">{{report_title}}</td></tr><tr><td class="m-kv-l m-muted" valign="top" style="width:104px;padding:6px 12px 6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#737373;">Division</td><td class="m-kv-v m-ink" valign="top" style="padding:6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#141414;">{{division_name}}</td></tr><tr><td class="m-kv-l m-muted" valign="top" style="width:104px;padding:6px 12px 6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#737373;">Cover it by</td><td class="m-kv-v m-ink" valign="top" style="padding:6px 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#141414;">{{cover_by}}</td></tr></table></td></tr></table></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:8px 0 6px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;font-weight:700;">When we publish</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;"><strong>LinkedIn:</strong> on weekdays only, always.<br /><strong>Instagram:</strong> reports go out on weekdays.</p></td></tr>
<tr><td class="m-pad" style="padding:6px 40px 22px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" class="m-btn-t"><tr><td class="m-btn" bgcolor="#1F0F4D" style="background:#1F0F4D;"><a class="m-btn-a" href="{{report_url}}" style="display:inline-block;padding:13px 24px;border:1px solid #1F0F4D;background:#1F0F4D;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none;">Open the report page</a></td></tr></table></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-muted" style="margin:0 0 10px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#737373;">The page has the report, its authors and the link to share. Plan the posts in <a class="m-link" href="https://minervaims.org/workspace/social-media/editorial-calendar" style="color:#1F0F4D;text-decoration:underline;">Social Media, Editorial Calendar</a>, in the Workspace.</p></td></tr>
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Kind regards,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Board of Directors</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s119b0$, true, NULL, $s119t0$A report has stayed published for twelve hours (Reports). Only reports dated within sixty days of their publication: an older report added to the archive is not announced.$s119t0$, $s119r0$Media & Communication: the Head of Media & Communication and the Media Analysts on the member register.$s119r0$, $s119w0$Once per report, twelve hours after it is published, in working hours (Monday to Friday 08:00 to 20:00, Saturday 09:00 to 17:00).$s119w0$, 'working_hours')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.auto_email_templates (key, name, subject, body, connected, optout_topic, trigger_description, recipient_description, schedule_description, send_window)
VALUES ('ws_report_upload_thanks', $s119n1$Workspace · thank you for a published report$s119n1$, $s119s1$Your report is live: {{report_title}} | Minerva IMS$s119s1$, $s119b1$<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>Your report is live: {{report_title}} | Minerva IMS</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>body,table,td,p,a{font-family:Calibri,Arial,sans-serif!important;}</style><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0;}
img{border:0;-ms-interpolation-mode:bicubic;}
a{color:#1F0F4D;}
.m-logo-d{display:none;max-height:0;overflow:hidden;mso-hide:all;}
@media only screen and (max-width:620px){
  .m-shell{width:100%!important;}
  .m-pad{padding-left:22px!important;padding-right:22px!important;}
  .m-h1{font-size:25px!important;}
  .m-sc{font-size:11px!important;letter-spacing:.1em!important;}
  .m-btn-t{width:100%!important;}
  .m-btn-a{display:block!important;text-align:center!important;}
  .m-kv-l,.m-kv-v{display:block!important;width:auto!important;padding-left:0!important;}
  .m-kv-l{padding-bottom:0!important;}
  .m-kv-v{padding-top:2px!important;}
  .m-nowrap-s{font-size:15px!important;}
  .m-stack-s{display:block!important;}
  .m-stack-s .m-dot{display:none!important;}
}
@media (prefers-color-scheme:dark){
  .m-page{background:#0D0D0D!important;}
  .m-box{background:#262626!important;}
  .m-ink{color:#F2F2F2!important;}
  .m-muted{color:#A6A6A6!important;}
  .m-line{border-color:#333333!important;}
  .m-rule{border-color:#6F54DE!important;}
  .m-link,.m-ink a,.m-muted a{color:#A99ED6!important;}
  .m-btn,.m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;color:#FFFFFF!important;}
  .m-logo-l{display:none!important;}
  .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
}
[data-ogsc] .m-ink{color:#F2F2F2!important;}
[data-ogsc] .m-muted{color:#A6A6A6!important;}
[data-ogsc] .m-link,[data-ogsc] .m-ink a,[data-ogsc] .m-muted a{color:#A99ED6!important;}
[data-ogsc] .m-logo-l{display:none!important;}
[data-ogsc] .m-logo-d{display:block!important;max-height:none!important;overflow:visible!important;}
[data-ogsb] .m-page{background:#0D0D0D!important;}
[data-ogsb] .m-box{background:#262626!important;}
[data-ogsb] .m-btn,[data-ogsb] .m-btn-a{background:#6F54DE!important;border-color:#6F54DE!important;}
[data-ogsb] .m-rule{border-color:#6F54DE!important;}
[data-ogsb] .m-line{border-color:#333333!important;}
</style>
</head>
<body class="m-page" data-mims-layout="2" style="margin:0;padding:0;background:#FFFFFF;">
<div class="m-pre" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">Thank you and congratulations: {{report_title}} is now on the Minerva website.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-page" style="background:#FFFFFF;"><tr><td align="center" style="padding:0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="m-shell m-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;margin:0 auto;">
<tr><td class="m-pad" align="center" style="padding:34px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center"><img class="m-logo-l" src="https://minervaims.org/email/minerva-logo-light.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /><!--[if !mso]><!--><div class="m-logo-d" style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><img src="https://minervaims.org/email/minerva-logo-dark.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /></div><!--<![endif]--></td></tr></table><p class="m-ink m-sc" style="margin:12px 0 0;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:13px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;color:#1F0F4D;"><span class="m-ink" style="color:#1F0F4D;">Minerva Investment Management Society</span></p></td></tr>
<tr><td class="m-pad" style="padding:22px 40px 0;"><div class="m-rule" style="border-top:1px solid #1F0F4D;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="m-pad" style="padding:28px 40px 4px;"><h1 class="m-h1 m-ink" style="margin:0 0 18px;font-family:'Times New Roman',Times,Georgia,serif;font-size:28px;line-height:1.25;font-weight:400;color:#141414;">Congratulations, your report is live</h1></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Dear {{first_name}},</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Thank you for uploading <strong>{{report_title}}</strong>, and congratulations to you and to everyone who worked on it. It is now published on the Minerva website, on a page of its own.</p></td></tr>
<tr><td class="m-pad" style="padding:6px 40px 22px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" class="m-btn-t"><tr><td class="m-btn" bgcolor="#1F0F4D" style="background:#1F0F4D;"><a class="m-btn-a" href="{{report_url}}" style="display:inline-block;padding:13px 24px;border:1px solid #1F0F4D;background:#1F0F4D;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none;">Open the report page</a></td></tr></table></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Share the link with your team, so that everyone who worked on it can pass it on: <a class="m-link" href="{{report_url}}" style="color:#1F0F4D;text-decoration:underline;">{{report_url}}</a></p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-muted" style="margin:0 0 10px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#737373;">Media &amp; Communication will cover it on Instagram and LinkedIn in the next few days.</p></td></tr>
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Warm regards,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Board of Directors</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s119b1$, true, NULL, $s119t1$A report the member uploaded is published (Reports), ten minutes after. Only reports dated within sixty days of their publication.$s119t1$, $s119r1$The member who uploaded the report.$s119r1$, $s119w1$Once per report, at once.$s119w1$, 'immediate')
ON CONFLICT (key) DO NOTHING;

-- ── 2b. When each report was published ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.report_publications (
  report_id      uuid PRIMARY KEY REFERENCES public.archive_files(id) ON DELETE CASCADE,
  published_at   timestamptz NOT NULL,
  thanks_sent_at timestamptz,
  media_sent_at  timestamptz
);
ALTER TABLE public.report_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.report_publications FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.report_publications TO service_role;

-- Published now (created as published, or moved to published): the clock
-- starts. Published again before Media & Communication was asked, it
-- starts again; once they were asked, it is left as it is.
CREATE OR REPLACE FUNCTION public.report_mark_published()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NEW.status = 'published' AND NEW.deleted_at IS NULL
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
    INSERT INTO public.report_publications (report_id, published_at) VALUES (NEW.id, now())
    ON CONFLICT (report_id) DO UPDATE SET published_at = now()
      WHERE public.report_publications.media_sent_at IS NULL AND public.report_publications.thanks_sent_at IS NULL;
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.report_mark_published() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS report_mark_published ON public.archive_files;
CREATE TRIGGER report_mark_published
  AFTER INSERT OR UPDATE OF status ON public.archive_files
  FOR EACH ROW EXECUTE FUNCTION public.report_mark_published();

-- Every ten minutes: thank the uploader ten minutes after publication;
-- ask Media & Communication twelve hours after, in working hours only.
-- The once-only marker is written before the email is queued.
CREATE OR REPLACE FUNCTION public.process_report_emails()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE r record; m record; n int := 0; v_url text; v_email text; v_first text; v_cover date; i int;
BEGIN
  -- The member who uploaded it.
  FOR r IN SELECT rp.report_id, f.title, f.slug, f.created_by
             FROM public.report_publications rp JOIN public.archive_files f ON f.id = rp.report_id
            WHERE rp.thanks_sent_at IS NULL AND rp.published_at <= now() - interval '10 minutes'
              AND f.status = 'published' AND f.deleted_at IS NULL
              AND (f.date IS NULL OR f.date >= (rp.published_at AT TIME ZONE 'Europe/Rome')::date - 60)
            ORDER BY rp.published_at LIMIT 25 FOR UPDATE OF rp SKIP LOCKED LOOP
    UPDATE public.report_publications SET thanks_sent_at = now() WHERE report_id = r.report_id;
    SELECT u.email INTO v_email FROM auth.users u WHERE u.id = r.created_by;
    SELECT coalesce(nullif(btrim(mm.first_name), ''), nullif(split_part(btrim(coalesce(pf.full_name, '')), ' ', 1), ''), 'colleague')
      INTO v_first FROM (SELECT 1) x
      LEFT JOIN public.members mm ON mm.user_id = r.created_by
      LEFT JOIN public.profiles pf ON pf.id = r.created_by
      LIMIT 1;
    v_url := 'https://minervaims.org/archive' || CASE WHEN coalesce(r.slug, '') <> '' THEN '/' || r.slug ELSE '' END;
    IF v_email IS NOT NULL THEN
      PERFORM public.enqueue_app_email('ws_report_upload_thanks', v_email,
        jsonb_build_object('first_name', v_first, 'report_title', r.title, 'report_url', v_url));
      n := n + 1;
    END IF;
  END LOOP;

  -- Media & Communication, in working hours only.
  IF public.email_in_working_hours(now()) THEN
    -- Cover it by: two weekdays on, as nothing is posted at the weekend.
    v_cover := (now() AT TIME ZONE 'Europe/Rome')::date; i := 0;
    WHILE i < 2 LOOP
      v_cover := v_cover + 1;
      IF extract(isodow FROM v_cover) < 6 THEN i := i + 1; END IF;
    END LOOP;
    FOR r IN SELECT rp.report_id, f.title, f.slug, f.division
               FROM public.report_publications rp JOIN public.archive_files f ON f.id = rp.report_id
              WHERE rp.media_sent_at IS NULL AND rp.published_at <= now() - interval '12 hours'
                AND f.status = 'published' AND f.deleted_at IS NULL
                AND (f.date IS NULL OR f.date >= (rp.published_at AT TIME ZONE 'Europe/Rome')::date - 60)
              ORDER BY rp.published_at LIMIT 10 FOR UPDATE OF rp SKIP LOCKED LOOP
      UPDATE public.report_publications SET media_sent_at = now() WHERE report_id = r.report_id;
      v_url := 'https://minervaims.org/archive' || CASE WHEN coalesce(r.slug, '') <> '' THEN '/' || r.slug ELSE '' END;
      FOR m IN SELECT DISTINCT ON (lower(x.email)) x.email, x.first_name FROM (
                 SELECT coalesce(nullif(btrim(mm.email), ''), u.email) AS email, mm.first_name
                   FROM public.members mm LEFT JOIN auth.users u ON u.id = mm.user_id
                  WHERE mm.role IN ('head_of_media', 'media_analyst') AND mm.membership_status = 'active') x
               WHERE x.email IS NOT NULL ORDER BY lower(x.email) LOOP
        PERFORM public.enqueue_app_email('ws_report_media_coverage', m.email,
          jsonb_build_object('first_name', coalesce(nullif(btrim(m.first_name), ''), 'colleague'), 'report_title', r.title,
            'report_url', v_url,
            'division_name', CASE WHEN r.division IN ('equity', 'investment', 'macro', 'portfolio', 'quant')
                                  THEN public.division_label(r.division::org_division) ELSE initcap(coalesce(r.division, '')) END,
            'cover_by', to_char(v_cover, 'FMDay FMDD FMMonth')));
        n := n + 1;
      END LOOP;
    END LOOP;
  END IF;
  RETURN n;
END;
$fn$;
REVOKE ALL ON FUNCTION public.process_report_emails() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_report_emails() TO service_role;

-- ── 3. The two scheduled jobs ─────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN PERFORM cron.unschedule('release_held_emails'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule('release_held_emails', '*/5 * * * *', $cron$SELECT public.release_held_emails()$cron$);
    BEGIN PERFORM cron.unschedule('process_report_emails'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule('process_report_emails', '*/10 * * * *', $cron$SELECT public.process_report_emails()$cron$);
  END IF;
END $$;

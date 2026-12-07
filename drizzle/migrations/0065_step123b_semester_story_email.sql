-- =====================================================================
-- STEP 123b (2 of 2). The email that says a semester's story is open.
-- ---------------------------------------------------------------------
-- A semester's story opens in the Workspace at midnight in Rome on the
-- Saturday of the penultimate full weekend of January (Fall) or of June
-- (Spring), and stays until the next one opens (src/lib/semester-review.ts;
-- its twin here is semester_story_opens). When it opens, every member on
-- that semester's register receives one email that says so, with a button
-- to My Profile > Commitment, where the story opens at once (?story=1).
--
-- Once a member and a semester, through semester_story_notices, written
-- before the email is queued; in working hours (on the Saturday it opens,
-- from 09:00); only in the two weeks after the story opens; the first
-- story is Fall 2026. The job runs every hour and sends nothing else.
--
-- The email is optional, so it carries an unsubscribe link with a topic
-- of its own, 'stories' (email_optouts): stopping it stops nothing else,
-- and stopping the event emails does not stop it.
--
-- transactional-emails.ts is the source (AGENTS.md): the stored copy below
-- is its responsive output. A row already stored under this key is left as
-- it is, as it may have been edited in the workspace.
--
-- Idempotent: safe to run twice. Nothing existing is deleted or rewritten:
-- the opt-out topic check is widened to allow the new topic, and no row
-- changes.
-- =====================================================================

-- ── 1. The new opt-out topic ──────────────────────────────────────────
ALTER TABLE public.email_optouts DROP CONSTRAINT IF EXISTS email_optouts_topic_check;
ALTER TABLE public.email_optouts ADD CONSTRAINT email_optouts_topic_check CHECK (topic IN ('events', 'stories'));

-- ── 2. When a semester's story opens ──────────────────────────────────
-- Midnight in Rome at the start of the Saturday of the month's
-- penultimate full weekend (a Saturday whose Sunday is in the month too).
CREATE OR REPLACE FUNCTION public.semester_story_opens(p_semester text)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $fn$
DECLARE
  v_year int;
  v_month int;
  v_sat date;
BEGIN
  IF p_semester IS NULL OR p_semester !~ '^[0-9]{4}-(fall|spring)$' THEN RETURN NULL; END IF;
  v_year := split_part(p_semester, '-', 1)::int;
  IF split_part(p_semester, '-', 2) = 'fall' THEN
    v_year := v_year + 1;
    v_month := 1;
  ELSE
    v_month := 6;
  END IF;
  -- The last Saturday that leaves its Sunday in the month, then the one before.
  v_sat := (make_date(v_year, v_month, 1) + interval '1 month' - interval '2 days')::date;
  WHILE extract(isodow FROM v_sat) <> 6 LOOP v_sat := v_sat - 1; END LOOP;
  RETURN (v_sat - 7)::timestamp AT TIME ZONE 'Europe/Rome';
END;
$fn$;
REVOKE ALL ON FUNCTION public.semester_story_opens(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.semester_story_opens(text) TO service_role;

-- ── 3. Who has been told: once a member and a semester ────────────────
CREATE TABLE IF NOT EXISTS public.semester_story_notices (
  semester_key text NOT NULL,
  member_id    uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  sent_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (semester_key, member_id)
);
REVOKE ALL ON public.semester_story_notices FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.semester_story_notices TO service_role;
ALTER TABLE public.semester_story_notices ENABLE ROW LEVEL SECURITY;

-- ── 4. The job ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.process_semester_story_emails()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_key text := public.current_semester_key();
  v_next text;
  v_opens timestamptz;
  v_until text;
  r record;
  n int := 0;
BEGIN
  IF public.semester_ordinal(v_key) < public.semester_ordinal('2026-fall') THEN RETURN 0; END IF;
  v_opens := public.semester_story_opens(v_key);
  IF v_opens IS NULL OR now() < v_opens OR now() > v_opens + interval '14 days' THEN RETURN 0; END IF;
  v_next := CASE WHEN split_part(v_key, '-', 2) = 'fall'
                 THEN (split_part(v_key, '-', 1)::int + 1) || '-spring'
                 ELSE split_part(v_key, '-', 1) || '-fall' END;
  v_until := to_char(public.semester_story_opens(v_next) AT TIME ZONE 'Europe/Rome', 'FMDay FMDD FMMonth YYYY');
  -- Everyone on the semester's register (the live register: the story opens
  -- while its semester is the current one), once.
  FOR r IN SELECT DISTINCT ON (m.id) m.id, m.first_name,
                  coalesce(nullif(btrim(m.email), ''), u.email) AS email
             FROM public.roster_live() l
             JOIN public.members m ON m.id = l.member_id
             LEFT JOIN auth.users u ON u.id = m.user_id
            WHERE coalesce(nullif(btrim(m.email), ''), u.email) IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM public.semester_story_notices s
                               WHERE s.semester_key = v_key AND s.member_id = m.id)
            ORDER BY m.id
            LIMIT 200 LOOP
    INSERT INTO public.semester_story_notices (semester_key, member_id) VALUES (v_key, r.id)
    ON CONFLICT (semester_key, member_id) DO NOTHING;
    IF FOUND THEN
      PERFORM public.enqueue_app_email('ws_semester_story', r.email, jsonb_build_object(
        'first_name', coalesce(nullif(btrim(r.first_name), ''), 'colleague'),
        'semester_label', public.semester_label(v_key),
        'story_until', v_until));
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END;
$fn$;
REVOKE ALL ON FUNCTION public.process_semester_story_emails() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_semester_story_emails() TO service_role;

-- ── 5. The email, as transactional-emails.ts renders it ───────────────
INSERT INTO public.auto_email_templates (key, name, subject, body, connected, optout_topic, trigger_description, recipient_description, schedule_description, send_window)
VALUES ('ws_semester_story', $s123n$Workspace · your semester in review$s123n$, $s123s$Your {{semester_label}} at Minerva, in review | Minerva IMS$s123s$, $s123b$<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>Your {{semester_label}} at Minerva, in review | Minerva IMS</title>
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
<div class="m-pre" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">Your semester at Minerva, told in a short story on the night sky over Milan, is waiting for you in the Workspace.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="m-page" style="background:#FFFFFF;"><tr><td align="center" style="padding:0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="m-shell m-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;margin:0 auto;">
<tr><td class="m-pad" align="center" style="padding:34px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center"><img class="m-logo-l" src="https://minervaims.org/email/minerva-logo-light.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /><!--[if !mso]><!--><div class="m-logo-d" style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><img src="https://minervaims.org/email/minerva-logo-dark.png" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;" /></div><!--<![endif]--></td></tr></table><p class="m-ink m-sc" style="margin:12px 0 0;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:13px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;color:#1F0F4D;"><span class="m-ink" style="color:#1F0F4D;">Minerva Investment Management Society</span></p></td></tr>
<tr><td class="m-pad" style="padding:22px 40px 0;"><div class="m-rule" style="border-top:1px solid #1F0F4D;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="m-pad" style="padding:28px 40px 4px;"><h1 class="m-h1 m-ink" style="margin:0 0 18px;font-family:'Times New Roman',Times,Georgia,serif;font-size:28px;line-height:1.25;font-weight:400;color:#141414;">Your {{semester_label}}, in review</h1></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Dear {{first_name}},</p></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-ink" style="margin:0 0 16px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Your semester at Minerva is now a short story: the role you held, the events you were at, the reports with your name on the cover, and what the Society achieved together, on the night sky over Milan.</p></td></tr>
<tr><td class="m-pad" style="padding:6px 40px 22px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" class="m-btn-t"><tr><td class="m-btn" bgcolor="#1F0F4D" style="background:#1F0F4D;"><a class="m-btn-a" href="https://minervaims.org/workspace/my-profile/commitment?story=1" style="display:inline-block;padding:13px 24px;border:1px solid #1F0F4D;background:#1F0F4D;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none;">Open your story</a></td></tr></table></td></tr>
<tr><td class="m-pad" style="padding:0 40px;"><p class="m-muted" style="margin:0 0 10px;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#737373;">You can keep it as pictures, one for each part, from the story itself. It stays on My Profile, Commitment, in the Workspace until {{story_until}}.</p></td></tr>
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Thank you for your contributions,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Board of Directors</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:10px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">You receive this because you were a member this semester. <a class="m-link" href="{{unsubscribe_url}}&amp;topic=stories" style="color:#737373;text-decoration:underline;">Unsubscribe from these emails</a></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s123b$, true, 'stories', $s123t$A semester's story opens in the Workspace: midnight in Rome on the Saturday of the penultimate full weekend of January (Fall) or of June (Spring).$s123t$, $s123r$Every member on that semester's register.$s123r$, $s123w$Once a member and a semester, in working hours, in the two weeks after the story opens.$s123w$, 'working_hours')
ON CONFLICT (key) DO NOTHING;

-- ── 6. Every hour ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN PERFORM cron.unschedule('process_semester_story_emails'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule('process_semester_story_emails', '7 * * * *', $cron$SELECT public.process_semester_story_emails()$cron$);
  END IF;
END $$;

-- =====================================================================
-- STEP 120 (1 of 3). The two report emails are signed by the Operations
-- Team, as the President asked: the thank-you to the member who uploaded
-- a report (ws_report_upload_thanks) and the request to Media &
-- Communication to cover it (ws_report_media_coverage).
-- ---------------------------------------------------------------------
-- transactional-emails.ts is the source (AGENTS.md); the database sends
-- its stored copy, so the copy is brought in line here. Only the body of
-- these two rows changes, and only where it differs: the subject, the
-- window, the switch and every other template are left as they are.
--
-- BACKUP FIRST. A stored copy can be edited in the workspace, so each is
-- copied as it stands into auto_email_templates_backup (reason 'step120')
-- before it changes. A second run keeps that first copy and changes
-- nothing. To put one back:
--   UPDATE public.auto_email_templates t SET body = b.body
--     FROM public.auto_email_templates_backup b
--    WHERE b.reason = 'step120' AND b.key = t.key AND t.key = '<key>';
-- It sends no email.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.auto_email_templates_backup (
  key      text NOT NULL,
  name     text,
  subject  text,
  body     text,
  saved_at timestamptz NOT NULL DEFAULT now(),
  reason   text NOT NULL,
  PRIMARY KEY (key, reason)
);
ALTER TABLE public.auto_email_templates_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auto_email_templates_backup FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.auto_email_templates_backup TO service_role;

INSERT INTO public.auto_email_templates_backup (key, name, subject, body, reason)
SELECT key, name, subject, body, 'step120'
  FROM public.auto_email_templates
 WHERE key IN ('ws_report_media_coverage', 'ws_report_upload_thanks')
ON CONFLICT (key, reason) DO NOTHING;


-- The two bodies, as transactional-emails.ts renders them now.
UPDATE public.auto_email_templates t
   SET body = v.body, updated_at = now()
  FROM (VALUES
  ('ws_report_media_coverage', $s120b0$<!DOCTYPE html>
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
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Kind regards,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Operations Team</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s120b0$),
  ('ws_report_upload_thanks', $s120b1$<!DOCTYPE html>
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
<tr><td class="m-pad" style="padding:10px 40px 30px;"><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">Warm regards,</p><p class="m-ink" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#141414;">The Operations Team</p></td></tr>
<tr><td class="m-pad" align="center" style="padding:10px 40px 36px;"><p class="m-ink" style="margin:0 0 4px;font-family:'EB Garamond','Times New Roman',Georgia,serif;font-size:15px;line-height:1.4;letter-spacing:.04em;color:#141414;">Minerva Investment Management Society</p><p class="m-muted" style="margin:0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#737373;">Bocconi University, Milan <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="https://minervaims.org/privacy-policy" style="color:#737373;text-decoration:underline;">Privacy Policy</a></span> <span style="white-space:nowrap;"><span class="m-dot">&nbsp;&middot;&nbsp; </span><a class="m-link" href="mailto:as.minerva@unibocconi.it" style="color:#737373;text-decoration:underline;">Contact</a></span></p><p class="m-muted" style="margin:12px 0 0;font-family:Calibri,Carlito,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#737373;line-height:1.5;">Minerva Investment Management Society is a student association at Bocconi University. Its funds are virtual and maintained for educational purposes only; nothing in this communication constitutes investment advice or an offer of any financial product. MIMS operates independently of Bocconi University.</p></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>$s120b1$)
  ) AS v(key, body)
 WHERE t.key = v.key
   AND t.body IS DISTINCT FROM v.body;

-- =====================================================================
-- STEP 120 (2 of 3). The public Alumni page.
-- ---------------------------------------------------------------------
-- 1. THE DIRECTORY ON THE PAGE SHOWS THE 50 MOST RECENT ALUMNI, not 100,
--    as the President asked; the whole directory stays in the Workspace.
--    Nothing else in the function changes: the same fields, the same
--    order, the totals and the filter lists of the whole directory.
-- 2. THE GLOBE'S CITIES, AS FIGURES (public_alumni_city_stats): for each
--    city as typed, how many alumni work there, the classes they come
--    from, and how many work at each firm and in each career area. Never
--    a name, an address or a profile: these are the aggregate figures for
--    the whole directory the Privacy Policy already describes (section
--    10), and what the page's filters could already count one by one.
--    The page merges the spellings of a city and draws an arc to each
--    city with two alumni or more (src/lib/alumni-cities.ts).
--
-- Both are read without signing in, as the page is. Nothing is written,
-- and the migration is safe to run twice.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.public_alumni_directory()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM public.alumni),
    'rows', COALESCE((
      SELECT jsonb_agg(to_jsonb(t)) FROM (
        SELECT id, name, surname, graduation_year, company, city, job_area, career_area, linkedin_url
        FROM public.alumni
        ORDER BY graduation_year DESC, surname ASC, name ASC
        LIMIT 50
      ) t), '[]'::jsonb),
    'job_areas', COALESCE((SELECT jsonb_agg(DISTINCT job_area) FROM public.alumni WHERE job_area IS NOT NULL AND job_area <> ''), '[]'::jsonb),
    'career_areas', COALESCE((
      SELECT jsonb_agg(k ORDER BY i)
        FROM unnest(public.alumni_career_keys()) WITH ORDINALITY AS u(k, i)
       WHERE EXISTS (SELECT 1 FROM public.alumni WHERE career_area = u.k)), '[]'::jsonb),
    'companies', COALESCE((SELECT jsonb_agg(DISTINCT company)  FROM public.alumni WHERE company  IS NOT NULL AND company  <> ''), '[]'::jsonb),
    'cities',    COALESCE((SELECT jsonb_agg(DISTINCT city)     FROM public.alumni WHERE city     IS NOT NULL AND city     <> ''), '[]'::jsonb)
  );
$$;
REVOKE ALL ON FUNCTION public.public_alumni_directory() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_alumni_directory() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.public_alumni_city_stats()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH a AS (
    SELECT btrim(city) AS city,
           nullif(btrim(coalesce(company, '')), '') AS company,
           nullif(btrim(coalesce(career_area, '')), '') AS career_area,
           graduation_year
      FROM public.alumni
     WHERE btrim(coalesce(city, '')) <> ''
  ), cities AS (
    SELECT city, count(*)::int AS alumni, min(graduation_year) AS first_class, max(graduation_year) AS last_class
      FROM a
     GROUP BY city
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'city', c.city,
           'alumni', c.alumni,
           'first_class', c.first_class,
           'last_class', c.last_class,
           'companies', COALESCE((
             SELECT jsonb_agg(jsonb_build_object('name', x.company, 'alumni', x.n) ORDER BY x.n DESC, x.company)
               FROM (SELECT company, count(*)::int AS n FROM a
                      WHERE a.city = c.city AND company IS NOT NULL GROUP BY company) x), '[]'::jsonb),
           'areas', COALESCE((
             SELECT jsonb_agg(jsonb_build_object('key', y.career_area, 'alumni', y.n) ORDER BY y.n DESC, y.career_area)
               FROM (SELECT career_area, count(*)::int AS n FROM a
                      WHERE a.city = c.city AND career_area IS NOT NULL GROUP BY career_area) y), '[]'::jsonb)
         ) ORDER BY c.alumni DESC, c.city), '[]'::jsonb)
    FROM cities c;
$$;
REVOKE ALL ON FUNCTION public.public_alumni_city_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_alumni_city_stats() TO anon, authenticated;

-- =====================================================================
-- STEP 120 (3 of 3). Alumni with a Workspace account read the alumni
-- directory.
-- ---------------------------------------------------------------------
-- The public Alumni page says that members, and alumni on request, see
-- the whole directory once they sign in, and the President approved the
-- Privacy Policy sentence that says so (section 10). The access matrix
-- now opens People, Alumni to the Alumni role, read-only
-- (src/lib/access/matrix.ts, mirrored in _shared/access.ts).
--
-- 1. public.ws_view_roles: the database's copy of the matrix's "can
--    view", generated from it as in migration 20261116090000, with the
--    Alumni role added to 'people-alumni' and nothing else changed
--    (scripts/data-access.test.mjs recomputes every list from the matrix).
--    The directory itself (public.alumni) was already readable by every
--    Workspace account except members, candidates and pending accounts
--    (Step 12, public.is_staff), so its rows are not opened any wider.
-- 2. The two old alumni call tables (alumni_calls, alumni_call_participants,
--    read by no page since alumni calls became events in Step 91) follow
--    'people-alumni' for reading. So that the Alumni role gains the
--    directory and nothing else, their read policy now leaves the Alumni
--    role out; every other reader reads them as before.
--
-- No data is read, written or deleted: one function and two policies.
-- Safe to run twice.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.ws_view_roles(p_resource text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_resource
    WHEN 'ops-treasury' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_division', 'advisor', 'silent_advisor']
    WHEN 'ops-fee' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations', 'advisor', 'silent_advisor', 'operations_analyst']
    WHEN 'smm-ads' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations', 'head_of_media', 'media_analyst', 'advisor', 'silent_advisor', 'operations_analyst']
    WHEN 'people-invites' THEN ARRAY['admin', 'president', 'vice_president', 'advisor', 'silent_advisor']
    WHEN 'settings-activity' THEN ARRAY['admin', 'president', 'vice_president']
    WHEN 'ops-auto-emails' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_operations', 'advisor', 'silent_advisor']
    WHEN 'smm-editorial' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations', 'head_of_media', 'media_analyst', 'advisor', 'silent_advisor', 'operations_analyst']
    WHEN 'events-on-display' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'media_analyst', 'advisor', 'silent_advisor', 'senior_analyst', 'operations_analyst']
    WHEN 'applications-screening' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'advisor', 'silent_advisor']
    WHEN 'applications-interview-calendar' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'advisor', 'silent_advisor']
    WHEN 'settings-roles' THEN ARRAY['admin', 'president', 'vice_president']
    WHEN 'people-alumni' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'portfolio_manager', 'head_of_division', 'team_leader', 'analyst', 'media_analyst', 'advisor', 'silent_advisor', 'senior_analyst', 'operations_analyst', 'alumni']
    WHEN 'ops-external' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'head_of_division', 'advisor', 'silent_advisor']
    WHEN 'ops-docs' THEN ARRAY['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant', 'head_of_operations', 'head_of_media', 'head_of_division', 'advisor', 'silent_advisor']
    ELSE ARRAY[]::text[]
  END;
$$;

REVOKE ALL ON FUNCTION public.ws_view_roles(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ws_view_roles(text) TO authenticated, service_role;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['alumni_calls', 'alumni_call_participants'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'step106 read follows the matrix', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'step120 read follows the matrix, not alumni', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT public.ws_views(auth.uid(), %L)) AND NOT (SELECT public.has_role(auth.uid(), %L::public.app_role)))',
      'step120 read follows the matrix, not alumni', t, 'people-alumni', 'alumni');
  END LOOP;
END
$$;

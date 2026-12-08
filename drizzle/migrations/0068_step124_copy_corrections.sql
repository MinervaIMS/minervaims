-- Correct transcription differences from the supplied Step 124 migrations.
-- Keep the supplied defaults and email source authoritative; do not touch saved changes.
INSERT INTO public.data_backup (source, row_id, reason, row_data)
SELECT 'role_access_defaults', role || ':' || resource, 'step124_copy_correction', to_jsonb(d)
FROM public.role_access_defaults d
WHERE role IN ('senior_analyst', 'analyst') AND resource = 'events-archive'
ON CONFLICT DO NOTHING;
DELETE FROM public.role_access_defaults
WHERE role IN ('senior_analyst', 'analyst') AND resource = 'events-archive';
INSERT INTO public.auto_email_templates_backup (key, name, subject, body, reason)
SELECT key, name, subject, body, 'step124_copy_correction'
FROM public.auto_email_templates
WHERE key = 'ws_semester_story'
ON CONFLICT (key, reason) DO NOTHING;
UPDATE public.auto_email_templates
SET body = replace(body, 'padding:28px 40px 4;', 'padding:28px 40px 4px;'), updated_at = now()
WHERE key = 'ws_semester_story' AND body LIKE '%padding:28px 40px 4;%';

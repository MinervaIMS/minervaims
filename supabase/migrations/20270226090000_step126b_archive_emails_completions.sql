-- =====================================================================
-- Step 126b: the referral emails, the facts they complete, and the
-- documents attached to the wrong application.
-- ---------------------------------------------------------------------
-- 1. application_archive_files.kind takes 'email': the email a referred
--    applicant sent the Society, the application itself for a referral.
-- 2. application_archive_corrections.field takes the facts the package
--    may complete from those emails (address, Bocconi ID, year,
--    programme, referee, date, LinkedIn, a second referee), and
--    'document' for a document taken off the wrong application.
-- 3. application_archive_complete(rows): the import's one call to
--    complete those facts on applications already kept. A fact changes
--    only where the stored value is still the one the package knew
--    ('was'), so a value the check against the register or a person
--    wrote since is left alone; every change is kept beside the
--    application with its evidence. An address shown to be wrong (a
--    sheet once recorded the Society's own) may be cleared the same way.
-- 4. application_archive_detach(rows): the import's one call to take a
--    document off an application it was attached to by mistake: its row
--    saved first in data_backup, its key kept in
--    application_archive_removed_files so that no import of an older part
--    attaches it there again, the change recorded beside the application,
--    then its row removed. The storage paths are returned for the
--    function to remove the files.
-- No applicant data here: the values come from the private package,
-- through the import. Changes no existing row; safe to run twice.
-- =====================================================================

-- ── 1. The kinds of document ───────────────────────────────────────
DO $$
BEGIN
  ALTER TABLE public.application_archive_files DROP CONSTRAINT IF EXISTS application_archive_files_kind_check;
  ALTER TABLE public.application_archive_files ADD CONSTRAINT application_archive_files_kind_check
    CHECK (kind IN ('cv', 'cover_letter', 'answer', 'email'));
END $$;

-- ── 2. The facts a correction may concern ──────────────────────────
DO $$
BEGIN
  ALTER TABLE public.application_archive_corrections DROP CONSTRAINT IF EXISTS application_archive_corrections_field_check;
  ALTER TABLE public.application_archive_corrections ADD CONSTRAINT application_archive_corrections_field_check
    CHECK (field IN ('full_name', 'outcome', 'accepted_in', 'email', 'bocconi_id', 'study_year', 'programme',
                     'referred_by', 'submitted_at', 'linkedin_url', 'also_referred_by', 'document'));
END $$;

-- ── 3. Completing the facts of applications already kept ───────────
CREATE OR REPLACE FUNCTION public.application_archive_complete(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_n integer := 0;
  v_value text;
  v_done boolean;
BEGIN
  FOR r IN SELECT * FROM jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb))
             AS x(id uuid, field text, was text, value text, evidence text) LOOP
    CONTINUE WHEN r.id IS NULL OR coalesce(btrim(r.evidence), '') = '';
    v_value := CASE WHEN r.value IS NULL OR btrim(r.value) = '' THEN NULL
                    WHEN r.field = 'email' THEN lower(btrim(r.value)) ELSE btrim(r.value) END;
    -- A value cleared (shown to be wrong) only for an address, and only one recorded.
    CONTINUE WHEN v_value IS NULL AND (r.field <> 'email' OR r.was IS NULL);
    v_done := false;
    IF r.field = 'email' THEN
      UPDATE public.application_archive SET email = v_value
       WHERE id = r.id AND email IS NOT DISTINCT FROM r.was AND email IS DISTINCT FROM v_value;
      v_done := FOUND;
    ELSIF r.field = 'bocconi_id' THEN
      UPDATE public.application_archive SET bocconi_id = v_value
       WHERE id = r.id AND bocconi_id IS NOT DISTINCT FROM r.was AND bocconi_id IS DISTINCT FROM v_value;
      v_done := FOUND;
    ELSIF r.field = 'study_year' THEN
      UPDATE public.application_archive SET study_year = v_value
       WHERE id = r.id AND study_year IS NOT DISTINCT FROM r.was AND study_year IS DISTINCT FROM v_value;
      v_done := FOUND;
    ELSIF r.field = 'programme' THEN
      UPDATE public.application_archive SET programme = v_value
       WHERE id = r.id AND programme IS NOT DISTINCT FROM r.was AND programme IS DISTINCT FROM v_value;
      v_done := FOUND;
    ELSIF r.field = 'referred_by' THEN
      UPDATE public.application_archive SET referred_by = v_value
       WHERE id = r.id AND referred_by IS NOT DISTINCT FROM r.was AND referred_by IS DISTINCT FROM v_value;
      v_done := FOUND;
    ELSIF r.field = 'submitted_at' THEN
      UPDATE public.application_archive SET submitted_at = v_value::timestamptz
       WHERE id = r.id AND submitted_at IS NOT DISTINCT FROM r.was::timestamptz AND submitted_at IS DISTINCT FROM v_value::timestamptz;
      v_done := FOUND;
    ELSIF r.field = 'linkedin_url' THEN
      UPDATE public.application_archive SET linkedin_url = v_value
       WHERE id = r.id AND linkedin_url IS NOT DISTINCT FROM r.was AND linkedin_url IS DISTINCT FROM v_value;
      v_done := FOUND;
    ELSIF r.field = 'also_referred_by' THEN
      UPDATE public.application_archive
         SET details = coalesce(details, '{}'::jsonb) || jsonb_build_object('also_referred_by', v_value)
       WHERE id = r.id AND (details ->> 'also_referred_by') IS NOT DISTINCT FROM r.was
         AND (details ->> 'also_referred_by') IS DISTINCT FROM v_value;
      v_done := FOUND;
    END IF;
    IF v_done THEN
      INSERT INTO public.application_archive_corrections (archive_id, field, old_value, new_value, evidence, source)
      VALUES (r.id, r.field, r.was, v_value, left(btrim(r.evidence), 300), 'package');
      v_n := v_n + 1;
    END IF;
  END LOOP;
  RETURN v_n;
END;
$$;

-- ── 4. Taking a document off the wrong application ─────────────────
-- The key is kept for good whether or not the document is recorded there,
-- so that an import of an earlier part never attaches it there again; a
-- recorded one is saved first, its removal recorded beside the
-- application, then its row deleted (the function removes the object).
CREATE OR REPLACE FUNCTION public.application_archive_detach(p_rows jsonb, p_by uuid)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  f record;
  v_found boolean;
  v_n integer := 0;
  v_kept integer := 0;
  v_paths jsonb := '[]'::jsonb;
BEGIN
  FOR r IN SELECT * FROM jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb))
             AS x(archive_id uuid, file_key text, evidence text) LOOP
    CONTINUE WHEN r.file_key IS NULL OR coalesce(btrim(r.evidence), '') = '';
    CONTINUE WHEN r.file_key !~ '^[0-9]{4}-(spring|fall):(form|referral):[a-z0-9-]{4,40}:[0-9a-f]{64}$';
    v_found := false;
    IF r.archive_id IS NOT NULL THEN
      SELECT * INTO f FROM public.application_archive_files
       WHERE archive_id = r.archive_id AND file_key = r.file_key FOR UPDATE;
      v_found := FOUND;
    END IF;
    INSERT INTO public.application_archive_removed_files (file_key, removed_by)
    VALUES (r.file_key, p_by)
    ON CONFLICT (file_key) DO NOTHING;
    IF FOUND THEN v_kept := v_kept + 1; END IF;
    CONTINUE WHEN NOT v_found;
    INSERT INTO public.data_backup (source, row_id, reason, row_data)
    VALUES ('application_archive_files', f.id::text, 'Step 126b: a document attached to the wrong application', to_jsonb(f))
    ON CONFLICT (source, row_id, reason) DO NOTHING;
    INSERT INTO public.application_archive_corrections (archive_id, field, old_value, new_value, evidence, source)
    VALUES (f.archive_id, 'document', f.file_name, NULL, left(btrim(r.evidence), 300), 'package');
    DELETE FROM public.application_archive_files WHERE id = f.id;
    v_paths := v_paths || to_jsonb(f.storage_path);
    v_n := v_n + 1;
  END LOOP;
  RETURN jsonb_build_object('detached', v_n, 'kept_off', v_kept, 'paths', v_paths);
END;
$$;

REVOKE ALL ON FUNCTION public.application_archive_complete(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.application_archive_complete(jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.application_archive_detach(jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.application_archive_detach(jsonb, uuid) TO service_role;

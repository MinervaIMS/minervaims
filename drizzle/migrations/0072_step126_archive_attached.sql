-- =====================================================================
-- Step 126: what each past applicant attached, and the person file.
-- ---------------------------------------------------------------------
-- 1. application_archive.attached: the documents the applicant attached
--    to the round's form, by kind (cv, cover_letter, answer), each one
--    'kept' (in the archive), 'deleted' (no longer in the Society's
--    Google Drive when the package was prepared), 'empty' (the file
--    uploaded was empty) or 'pending' (still to be imported). Written
--    only by the import (application-archive), from the package; an
--    older edition of the package carries none and leaves it as it is.
--    Past Rounds shows a document attached but no longer available.
-- 2. application_archive_set_attached(rows): the import's one call for
--    a group of applications already kept, changing only what differs.
-- 3. An index on person_id, for the person file (application-archive,
--    action `person`).
-- No applicant data here: the values come from the private package,
-- through the import. Changes no existing value; safe to run twice.
-- =====================================================================

ALTER TABLE public.application_archive ADD COLUMN IF NOT EXISTS attached jsonb;

DO $$
BEGIN
  ALTER TABLE public.application_archive ADD CONSTRAINT application_archive_attached_shape
    CHECK (attached IS NULL OR jsonb_typeof(attached) = 'object');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMENT ON COLUMN public.application_archive.attached IS
  'Step 126: the documents attached to the round''s form, by kind (cv, cover_letter, answer): kept, deleted, empty or pending. Written by the import from the package.';

CREATE INDEX IF NOT EXISTS application_archive_person_idx ON public.application_archive (person_id);

CREATE OR REPLACE FUNCTION public.application_archive_set_attached(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n integer;
BEGIN
  UPDATE public.application_archive a
     SET attached = x.attached
    FROM jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) AS x(id uuid, attached jsonb)
   WHERE a.id = x.id
     AND jsonb_typeof(x.attached) = 'object'
     AND a.attached IS DISTINCT FROM x.attached;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.application_archive_set_attached(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.application_archive_set_attached(jsonb) TO service_role;

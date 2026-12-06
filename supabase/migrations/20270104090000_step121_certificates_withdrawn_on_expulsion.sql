-- =====================================================================
-- STEP 121. An expelled member's certificate is withdrawn.
-- ---------------------------------------------------------------------
-- Until now a certificate whose holder was expelled read "No longer
-- valid" only while the member record still said so: the register
-- worked it out each time ("Holder expelled"). Thirty days after an
-- expulsion the member record is deleted, and the certificate then read
-- as if its holder had simply left. The President asked that an expelled
-- member's certificate be withdrawn, as a fact kept with the certificate.
--
--   1. certificates_withdraw_on_expulsion(): when a member is set to
--      Expelled (members.membership_status), every certificate of theirs
--      still standing (by member record or by account) is withdrawn:
--      revoked_at now, the reason below, revoked_by the account that
--      expelled them (empty when the server did it). Also when the
--      President or the Vice-President mark a person expelled in People
--      (people.expelled_semester), for the certificates of that person's
--      member records.
--   2. Certificates already issued to members expelled before today are
--      withdrawn the same way, each row first copied whole into
--      certificate_expulsion_backup_step121.
--
-- A withdrawn certificate reads "No longer valid" on /verify and
-- "Withdrawn" in Settings > Certificates, with the reason. The
-- membership-certificate function refuses to restore it while its
-- holder is expelled. Nothing is deleted.
--
-- Idempotent: safe to run twice (a certificate already withdrawn is
-- never touched again, and the backup keeps the first copy).
-- =====================================================================

-- ── 0. The backup of the one-off withdrawal (part 2) ─────────────────
CREATE TABLE IF NOT EXISTS public.certificate_expulsion_backup_step121 (
  certificate_id uuid PRIMARY KEY,
  before         jsonb NOT NULL,
  backed_up_at   timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.certificate_expulsion_backup_step121 FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.certificate_expulsion_backup_step121 TO service_role;
ALTER TABLE public.certificate_expulsion_backup_step121 ENABLE ROW LEVEL SECURITY;

-- ── 1. The withdrawal, from now on ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.certificates_withdraw_on_expulsion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_reason constant text := 'Withdrawn automatically: the holder was expelled from the Society.';
BEGIN
  IF TG_TABLE_NAME = 'members' THEN
    IF NEW.membership_status = 'expelled'
       AND (TG_OP = 'INSERT' OR OLD.membership_status IS DISTINCT FROM 'expelled') THEN
      UPDATE public.membership_certificates c
         SET revoked_at = now(), revoked_reason = v_reason, revoked_by = auth.uid()
       WHERE c.revoked_at IS NULL
         AND (c.member_id = NEW.id OR (NEW.user_id IS NOT NULL AND c.user_id = NEW.user_id));
    END IF;
  ELSIF TG_TABLE_NAME = 'people' THEN
    IF NEW.expelled_semester IS NOT NULL AND OLD.expelled_semester IS NULL THEN
      UPDATE public.membership_certificates c
         SET revoked_at = now(), revoked_reason = v_reason, revoked_by = coalesce(NEW.expelled_by, auth.uid())
        FROM public.person_records pr
       WHERE c.revoked_at IS NULL
         AND pr.person_id = NEW.id AND pr.record_type = 'member'
         AND c.member_id = pr.record_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.certificates_withdraw_on_expulsion() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS members_withdraw_certificates_on_expulsion ON public.members;
CREATE TRIGGER members_withdraw_certificates_on_expulsion
  AFTER INSERT OR UPDATE OF membership_status ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.certificates_withdraw_on_expulsion();

DROP TRIGGER IF EXISTS people_withdraw_certificates_on_expulsion ON public.people;
CREATE TRIGGER people_withdraw_certificates_on_expulsion
  AFTER UPDATE OF expelled_semester ON public.people
  FOR EACH ROW EXECUTE FUNCTION public.certificates_withdraw_on_expulsion();

-- ── 2. Certificates already issued to expelled members ───────────────
DO $$
BEGIN
  WITH targets AS (
    SELECT c.*
      FROM public.membership_certificates c
     WHERE c.revoked_at IS NULL
       AND (
         EXISTS (SELECT 1 FROM public.members m
                  WHERE m.membership_status = 'expelled'
                    AND (m.id = c.member_id OR (m.user_id IS NOT NULL AND m.user_id = c.user_id)))
         OR EXISTS (SELECT 1 FROM public.person_records pr
                      JOIN public.people p ON p.id = pr.person_id
                     WHERE pr.record_type = 'member' AND pr.record_id = c.member_id
                       AND p.expelled_semester IS NOT NULL)
       )
  )
  INSERT INTO public.certificate_expulsion_backup_step121 (certificate_id, before)
  SELECT t.id, to_jsonb(t) FROM targets t
  ON CONFLICT (certificate_id) DO NOTHING;

  UPDATE public.membership_certificates c
     SET revoked_at = now(),
         revoked_reason = 'Withdrawn automatically: the holder was expelled from the Society.',
         revoked_by = NULL
    FROM public.certificate_expulsion_backup_step121 b
   WHERE b.certificate_id = c.id
     AND c.revoked_at IS NULL;
END $$;

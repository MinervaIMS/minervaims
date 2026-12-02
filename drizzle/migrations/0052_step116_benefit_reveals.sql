-- =====================================================================
-- STEP 116: A MEMBER CODE IS SCRATCHED TO BE REVEALED, ONCE PER MEMBER.
-- ---------------------------------------------------------------------
-- My Profile > Membership > Member exclusive benefits: each partner
-- company's code is covered like a scratch card, and the member scratches
-- it to read it. The page remembers, for each member and each code, that
-- it has been scratched, on every device they sign in from.
--
-- 1. member_benefit_reveals: one row per member and partner company, with
--    a fingerprint (md5) of the code as it was when scratched. A new code
--    from the same company is covered again; the same code stays
--    revealed. Closed to every browser.
-- 2. reveal_member_benefit(partner): the one way in. It answers only the
--    people member_benefits() answers (members on the register and the
--    association's own account), only for a company that has a code, and
--    writes only when something changes (the first scratch, or a new
--    code).
-- 3. member_benefits() also says, for each code, whether the caller has
--    scratched it ('revealed'); everything else it answers is as in
--    Step 114 (migration 20261210090000).
--
-- The member's own write is recorded in the Activity Log by the trigger
-- every direct workspace write uses (audit_client_write, Step 90), as
-- "Revealed the member code of <company>", under My Profile, Membership.
-- Deleting an account deletes its rows.
--
-- Adds one table, one function and one trigger, and replaces
-- member_benefits() with the same answer plus one key. Nothing existing
-- is changed or deleted, and it holds no data until a member scratches.
-- Safe to run twice.
-- =====================================================================

-- 1. WHAT EACH MEMBER HAS SCRATCHED ---------------------------------------
CREATE TABLE IF NOT EXISTS public.member_benefit_reveals (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_id   uuid NOT NULL REFERENCES public.partnerships(id) ON DELETE CASCADE,
  partner_name text,
  code_hash    text NOT NULL,
  revealed_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_benefit_reveals_one UNIQUE (user_id, partner_id)
);

ALTER TABLE public.member_benefit_reveals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_benefit_reveals FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.member_benefit_reveals TO service_role;

-- The member's own scratch, recorded like every direct workspace write.
DROP TRIGGER IF EXISTS audit_client_write ON public.member_benefit_reveals;
CREATE TRIGGER audit_client_write AFTER INSERT OR UPDATE ON public.member_benefit_reveals
  FOR EACH ROW EXECUTE FUNCTION public.audit_client_write('My Profile', 'Membership', 'member_benefit_reveals', 'partner_name');

-- 2. SCRATCHING A CODE ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reveal_member_benefit(p_partner_id uuid)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_code text;
  v_name text;
BEGIN
  IF v_uid IS NULL OR p_partner_id IS NULL THEN RETURN false; END IF;
  -- The same people member_benefits() answers.
  IF NOT (
    EXISTS (SELECT 1 FROM public.members m
             WHERE m.user_id = v_uid AND m.membership_status IN ('active', 'on_exchange', 'one_semester_pause'))
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = v_uid AND r.role = 'admin')
  ) THEN
    RETURN false;
  END IF;

  SELECT nullif(btrim(coalesce(b.code, '')), ''), p.name
    INTO v_code, v_name
    FROM public.partnerships p
    JOIN public.partnership_benefits b ON b.partner_id = p.id
   WHERE p.id = p_partner_id AND p.category = 'company';
  IF v_code IS NULL THEN RETURN false; END IF;

  -- Written only when something changes: the first scratch, or a new code.
  INSERT INTO public.member_benefit_reveals (user_id, partner_id, partner_name, code_hash)
  VALUES (v_uid, p_partner_id, left(v_name, 160), md5(v_code))
  ON CONFLICT (user_id, partner_id) DO UPDATE
     SET code_hash = EXCLUDED.code_hash, partner_name = EXCLUDED.partner_name, revealed_at = now()
   WHERE public.member_benefit_reveals.code_hash IS DISTINCT FROM EXCLUDED.code_hash;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.reveal_member_benefit(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reveal_member_benefit(uuid) TO authenticated, service_role;

-- 3. THE CODES, WITH WHETHER EACH IS SCRATCHED ------------------------------
-- As in Step 114, with 'revealed' added to each benefit.
CREATE OR REPLACE FUNCTION public.member_benefits()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RETURN '[]'::jsonb; END IF;
  IF NOT (
    EXISTS (SELECT 1 FROM public.members m
             WHERE m.user_id = v_uid AND m.membership_status IN ('active', 'on_exchange', 'one_semester_pause'))
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = v_uid AND r.role = 'admin')
  ) THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
             'id', p.id, 'name', p.name, 'summary', p.summary, 'url', p.url, 'logo_url', p.logo_url,
             'code', nullif(btrim(coalesce(b.code, '')), ''), 'details', nullif(btrim(coalesce(b.details, '')), ''),
             'revealed', EXISTS (
               SELECT 1 FROM public.member_benefit_reveals x
                WHERE x.user_id = v_uid AND x.partner_id = p.id
                  AND x.code_hash = md5(nullif(btrim(coalesce(b.code, '')), ''))))
           ORDER BY p.display_order, p.name)
      FROM public.partnerships p
      JOIN public.partnership_benefits b ON b.partner_id = p.id
     WHERE p.category = 'company'
       AND (nullif(btrim(coalesce(b.code, '')), '') IS NOT NULL OR nullif(btrim(coalesce(b.details, '')), '') IS NOT NULL)
  ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.member_benefits() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_benefits() TO authenticated, service_role;

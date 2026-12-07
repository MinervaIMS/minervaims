-- =====================================================================
-- STEP 122 (1 of 2). The moment a member sees their fee paid.
-- ---------------------------------------------------------------------
-- The first time a member opens My Profile > Membership after their fee
-- for a collection is recorded as paid, the fee card plays a short moment
-- of thanks, once for that collection, on whichever device they use, and
-- never again for it. Whether it has played is kept here, one row per
-- fee, written only by fee_paid_moment() for the caller's own paid fee
-- (nothing is written to the browser, so the Cookie Policy's list stays
-- true). It is a marker of what the member has seen, not an action, so it
-- is not in the Activity Log.
--
-- fee_paid_moment(p_fee) answers true exactly once per fee: the first
-- call for a fee that is the caller's and is paid records it and says
-- true; every later call, any other fee and any other caller says false.
--
-- Idempotent: safe to run twice. Nothing existing changes.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.fee_paid_moments (
  fee_id   uuid PRIMARY KEY REFERENCES public.membership_fees(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seen_at  timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.fee_paid_moments FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.fee_paid_moments TO service_role;
ALTER TABLE public.fee_paid_moments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.fee_paid_moment(p_fee uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_fee IS NULL THEN RETURN false; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.membership_fees f
      JOIN public.members m ON m.id = f.member_id
     WHERE f.id = p_fee AND m.user_id = v_uid AND f.paid IS TRUE
  ) THEN
    RETURN false;
  END IF;
  INSERT INTO public.fee_paid_moments (fee_id, user_id) VALUES (p_fee, v_uid)
  ON CONFLICT (fee_id) DO NOTHING;
  RETURN FOUND;
END;
$fn$;
REVOKE ALL ON FUNCTION public.fee_paid_moment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fee_paid_moment(uuid) TO authenticated, service_role;

-- =====================================================================
-- STEP 114: PARTNER COMPANIES AND STUDENT ASSOCIATIONS.
-- ---------------------------------------------------------------------
-- The Partnerships page (/partnerships, Website > Partnerships) lists
-- two different kinds of partner, now told apart:
--
--   company       a company whose services support the members' studies
--                 and careers (an application tracker, an assessment
--                 training centre). It may give members a discount code,
--                 which is NEVER on the website: only members read it,
--                 in My Profile > Membership ("Member exclusive
--                 benefits").
--   association   another student association the Society collaborates
--                 with, on joint reports and joint events, each linked
--                 from the page.
--
-- 1. partnerships.category, 'company' or 'association'. The rows already
--    there are companies (the President confirmed both are companies), so
--    the column starts at 'company'; nothing else in them changes.
-- 2. partnership_benefits: one code and its instructions per company.
--    Closed to every browser; read only through member_benefits(), which
--    answers a current member (or the association's own account) and
--    nobody else, applicants and alumni included.
-- 3. partnership_links: the reports and the events produced with an
--    association. Read only through public_partnerships(), which shows a
--    report only once published and an event only if the website shows
--    it.
--
-- Written only by admin-partnerships (service role), which checks the
-- access matrix and records every change. Nothing is deleted or
-- rewritten. Safe to run twice.
-- =====================================================================

-- 1. THE KIND OF PARTNER -----------------------------------------------
ALTER TABLE public.partnerships ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'company';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'partnerships_category_check') THEN
    ALTER TABLE public.partnerships ADD CONSTRAINT partnerships_category_check
      CHECK (category IN ('company', 'association'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS partnerships_category_order_idx ON public.partnerships (category, display_order);

-- 2. THE MEMBERS' BENEFIT ----------------------------------------------
CREATE TABLE IF NOT EXISTS public.partnership_benefits (
  partner_id  uuid PRIMARY KEY REFERENCES public.partnerships(id) ON DELETE CASCADE,
  code        text,
  details     text,
  updated_by  uuid,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'partnership_benefits_code_check') THEN
    ALTER TABLE public.partnership_benefits ADD CONSTRAINT partnership_benefits_code_check
      CHECK (code IS NULL OR char_length(code) <= 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'partnership_benefits_details_check') THEN
    ALTER TABLE public.partnership_benefits ADD CONSTRAINT partnership_benefits_details_check
      CHECK (details IS NULL OR char_length(details) <= 400);
  END IF;
END $$;

ALTER TABLE public.partnership_benefits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.partnership_benefits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.partnership_benefits TO service_role;

-- 3. WHAT AN ASSOCIATION PRODUCED WITH US ------------------------------
CREATE TABLE IF NOT EXISTS public.partnership_links (
  partner_id  uuid NOT NULL REFERENCES public.partnerships(id) ON DELETE CASCADE,
  kind        text NOT NULL,
  target_id   uuid NOT NULL,
  position    smallint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (partner_id, kind, target_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'partnership_links_kind_check') THEN
    ALTER TABLE public.partnership_links ADD CONSTRAINT partnership_links_kind_check
      CHECK (kind IN ('report', 'event'));
  END IF;
END $$;

ALTER TABLE public.partnership_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.partnership_links FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.partnership_links TO service_role;

-- 4. THE PAGE ----------------------------------------------------------
-- The published partners, in the Board's order, each with its kind and,
-- for an association, what we produced together that the website may
-- show. No code and no instructions: those are for members.
CREATE OR REPLACE FUNCTION public.public_partnerships()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(x.row ORDER BY x.display_order, x.name), '[]'::jsonb)
  FROM (
    SELECT p.display_order, p.name,
      jsonb_build_object(
        'id', p.id, 'name', p.name, 'category', p.category, 'summary', p.summary,
        'url', p.url, 'logo_url', p.logo_url, 'display_order', p.display_order,
        'reports', CASE WHEN p.category = 'association' THEN COALESCE((
          SELECT jsonb_agg(jsonb_build_object('title', f.title, 'slug', f.slug, 'date', f.date) ORDER BY l.position, f.date DESC)
            FROM public.partnership_links l
            JOIN public.archive_files f ON f.id = l.target_id
           WHERE l.partner_id = p.id AND l.kind = 'report'
             AND f.status = 'published' AND f.deleted_at IS NULL AND f.slug IS NOT NULL), '[]'::jsonb)
          ELSE '[]'::jsonb END,
        'events', CASE WHEN p.category = 'association' THEN COALESCE((
          SELECT jsonb_agg(jsonb_build_object('title', e.title, 'date', e.date) ORDER BY l.position, e.date DESC)
            FROM public.partnership_links l
            JOIN public.events e ON e.id = l.target_id
           WHERE l.partner_id = p.id AND l.kind = 'event'
             AND e.show_on_website AND e.event_type <> 'alumni_call' AND NOT e.date_tbc), '[]'::jsonb)
          ELSE '[]'::jsonb END
      ) AS row
    FROM public.partnerships p
    WHERE p.published
  ) x;
$$;
REVOKE ALL ON FUNCTION public.public_partnerships() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_partnerships() TO anon, authenticated, service_role;

-- 5. THE MEMBERS' BENEFITS ---------------------------------------------
-- For the reader alone: a current member (on the register: active, on
-- exchange or on a semester's pause) or the association's own account.
-- Every company with a code or instructions, shown on the website or not.
-- Anybody else, an applicant or an alumnus included, gets an empty list.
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
             'code', nullif(btrim(coalesce(b.code, '')), ''), 'details', nullif(btrim(coalesce(b.details, '')), ''))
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

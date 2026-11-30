-- =====================================================================
-- STEP 114: CONTACTS ENDS WITH ITS NUMBERS, AS THE OTHER PAGES DO.
-- ---------------------------------------------------------------------
-- The six key figures that stood under the Company relations and the
-- Partnerships paragraphs of /contacts move to the page's last section,
-- "Working with Minerva in numbers", the layout every other public page
-- closes with (NumbersSection). The section reads its figures from
-- key_number_pages under the page key 'contacts', in this order. The
-- figures themselves, and every other page's, are untouched.
--
-- Adds rows only, and only for figures the registry has. Safe to run
-- twice.
-- =====================================================================

INSERT INTO public.key_number_pages (page_key, slug, position)
SELECT 'contacts', v.slug, v.position
  FROM (VALUES
    ('speakers', 1), ('company_visits', 2), ('alumni_firms', 3),
    ('events_held', 4), ('registrations_12m', 5), ('active_members', 6)
  ) AS v(slug, position)
 WHERE EXISTS (SELECT 1 FROM public.key_numbers k WHERE k.slug = v.slug)
   AND NOT EXISTS (SELECT 1 FROM public.key_number_pages p WHERE p.page_key = 'contacts' AND p.position = v.position)
ON CONFLICT (page_key, slug) DO NOTHING;

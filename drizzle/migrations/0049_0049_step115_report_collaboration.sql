-- =====================================================================
-- STEP 115: REPORTS WRITTEN WITH ANOTHER SOCIETY, AND THEIR AUTHORS
-- FROM OUTSIDE MINERVA.
-- ---------------------------------------------------------------------
-- 1. archive_files.collaboration: the other society a report was written
--    with, typed in Reports > Upload Report (or Archive > Edit), for
--    example "Bocconi Students Finance Club". Empty for a report of the
--    Society alone, which is every report today. It is a name only: a
--    report is never tied to Website > Partnerships here.
--
-- 2. An author from another society is an entry of archive_files.authors
--    marked { "external": true, "affiliation": "<their society>" }, with
--    the usual name and role and never a member_id or alumni_id. Such an
--    author is NEVER matched to one of Minerva's people by their name,
--    so a member of the other society who shares a name with one of ours
--    can never be counted as our person's report (AGENTS.md: a report
--    author counts for a person only by the editor's pick or a name
--    exactly one person carries). The four functions that match authors
--    to people skip them, by one more condition and nothing else:
--      report_authorships()     People, the person record, the network
--      my_report_projects()     My Profile > Membership, Your projects
--      resolve_report_authors() the reference rule the tests compare
--      public_reports()         the report pages and the archive
--    public_reports() still lists them, in their place on the cover,
--    with their society, and links them to the archive filtered to their
--    reports, as it links every author without a public entry (Step 105).
--    Every other author is linked exactly as before, in one pass over the
--    people (migration 20261030090000).
--
-- 3. public_reports() adds "collaboration" to each report, and
--    "external" and "affiliation" to an outside author only. Every key it
--    gave before is unchanged.
--
-- Adds one column and replaces four functions with the same names,
-- arguments, rights and output keys. Nothing is deleted or rewritten, no
-- email is sent, and it holds no personal data. Safe to run twice.
-- =====================================================================

ALTER TABLE public.archive_files ADD COLUMN IF NOT EXISTS collaboration text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'archive_files_collaboration_check') THEN
    ALTER TABLE public.archive_files ADD CONSTRAINT archive_files_collaboration_check
      CHECK (collaboration IS NULL OR char_length(btrim(collaboration)) BETWEEN 1 AND 120);
  END IF;
END $$;

COMMENT ON COLUMN public.archive_files.collaboration IS
  'Step 115: the other society the report was written with, by name; NULL for a report of the Society alone.';

-- ---------------------------------------------------------------------
-- 1. report_authorships(): as migration 20261028090000, outside authors skipped.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.report_authorships()
 RETURNS TABLE(person_id uuid, report_id uuid, author_ord bigint, author_role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH ppl AS MATERIALIZED (
    SELECT p.id, public.person_tokens(p.first_name || ' ' || p.surname) AS tok FROM public.people p
  ), a AS MATERIALIZED (
    SELECT f.id AS report_id, t.ord, NULLIF(btrim(coalesce(t.e->>'role', '')), '') AS role, public.person_tokens(t.e->>'name') AS tok,
           CASE WHEN t.e->>'member_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (t.e->>'member_id')::uuid END AS member_id,
           CASE WHEN t.e->>'alumni_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (t.e->>'alumni_id')::uuid END AS alumni_id
    FROM public.archive_files f
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(f.authors) = 'array' THEN f.authors ELSE '[]'::jsonb END) WITH ORDINALITY AS t(e, ord)
    WHERE f.status = 'published' AND f.deleted_at IS NULL AND jsonb_typeof(t.e) = 'object' AND btrim(coalesce(t.e->>'name', '')) <> ''
      -- Step 115: an author from another society is never one of our people.
      AND coalesce(t.e->>'external', '') <> 'true'
  ), picked AS (
    SELECT x.report_id, x.ord, min(x.person_id::text)::uuid AS person_id FROM (
      SELECT a.report_id, a.ord, pr.person_id FROM a JOIN public.person_records pr ON pr.record_type = 'member' AND pr.record_id = a.member_id
      UNION ALL SELECT a.report_id, a.ord, pr.person_id FROM a JOIN public.person_records pr ON pr.record_type = 'alumni' AND pr.record_id = a.alumni_id
    ) x GROUP BY x.report_id, x.ord
  ), exact AS (
    SELECT a.report_id, a.ord, min(p.id::text)::uuid AS person_id, count(*) AS n FROM a JOIN ppl p ON p.tok = a.tok
    WHERE cardinality(a.tok) >= 2 GROUP BY a.report_id, a.ord
  ), near_pairs AS (
    SELECT a.report_id, a.ord, w.id FROM a JOIN (SELECT p.id, p.tok, x AS word FROM ppl p, unnest(p.tok) x) w ON w.word = a.tok[1]
    WHERE cardinality(a.tok) >= 2 AND cardinality(w.tok) >= 2 AND w.tok @> a.tok
    UNION SELECT a.report_id, a.ord, p.id FROM a CROSS JOIN LATERAL unnest(a.tok) aw(word) JOIN ppl p ON p.tok[1] = aw.word
    WHERE cardinality(a.tok) >= 2 AND cardinality(p.tok) >= 2 AND a.tok @> p.tok
  ), near AS (
    SELECT report_id, ord, min(id::text)::uuid AS person_id, count(DISTINCT id) AS n FROM near_pairs GROUP BY report_id, ord
  ), matched AS (
    SELECT a.report_id, a.ord, a.role, coalesce(pk.person_id, CASE WHEN ex.n = 1 THEN ex.person_id END, CASE WHEN ex.n IS NULL AND nr.n = 1 THEN nr.person_id END) AS person_id
    FROM a LEFT JOIN picked pk ON pk.report_id = a.report_id AND pk.ord = a.ord
    LEFT JOIN exact ex ON ex.report_id = a.report_id AND ex.ord = a.ord LEFT JOIN near nr ON nr.report_id = a.report_id AND nr.ord = a.ord
  ) SELECT person_id, report_id, ord, role FROM matched WHERE person_id IS NOT NULL
$function$;
REVOKE ALL ON FUNCTION public.report_authorships() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_authorships() TO service_role;

-- ---------------------------------------------------------------------
-- 2. resolve_report_authors(): as migration 20261023120000; an outside
--    author keeps no link and says where they come from.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_report_authors(p_authors jsonb, p_people jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH people AS (
    SELECT x->>'kind' AS kind, x->>'id' AS id,
           ARRAY(SELECT jsonb_array_elements_text(x->'tokens')) AS tokens
      FROM jsonb_array_elements(COALESCE(p_people, '[]'::jsonb)) x
  ), a AS (
    SELECT t.ord, t.e, btrim(t.e->>'name') AS name,
           NULLIF(btrim(COALESCE(t.e->>'role', '')), '') AS role,
           COALESCE(t.e->>'external', '') = 'true' AS external,
           NULLIF(btrim(COALESCE(t.e->>'affiliation', '')), '') AS affiliation,
           public.person_tokens(t.e->>'name') AS tok
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_authors) = 'array' THEN p_authors ELSE '[]'::jsonb END)
             WITH ORDINALITY AS t(e, ord)
     WHERE jsonb_typeof(t.e) = 'object' AND btrim(COALESCE(t.e->>'name', '')) <> ''
  ), linked AS (
    SELECT a.ord, a.name, a.role, a.external, a.affiliation, CASE WHEN a.external THEN NULL ELSE COALESCE(
      (SELECT '/people/members?person=' || p.id FROM people p WHERE p.kind = 'member' AND p.id = a.e->>'member_id' LIMIT 1),
      (SELECT '/people/alumni?person=' || p.id FROM people p WHERE p.kind = 'alumni' AND p.id = a.e->>'alumni_id' LIMIT 1),
      (SELECT CASE WHEN count(*) = 1 THEN '/people/members?person=' || min(p.id) END
         FROM people p
        WHERE p.kind = 'member' AND cardinality(a.tok) >= 1
          AND (p.tokens = a.tok OR (cardinality(a.tok) >= 2 AND cardinality(p.tokens) >= 2
                                    AND (p.tokens @> a.tok OR a.tok @> p.tokens)))),
      (SELECT CASE WHEN count(*) = 1 THEN '/people/alumni?person=' || min(p.id) END
         FROM people p
        WHERE p.kind = 'alumni' AND cardinality(a.tok) >= 1
          AND (p.tokens = a.tok OR (cardinality(a.tok) >= 2 AND cardinality(p.tokens) >= 2
                                    AND (p.tokens @> a.tok OR a.tok @> p.tokens))))
    ) END AS link
      FROM a
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'role', role, 'link', link)
           || CASE WHEN external THEN jsonb_build_object('external', true, 'affiliation', affiliation) ELSE '{}'::jsonb END
           ORDER BY ord), '[]'::jsonb)
    FROM linked;
$function$;

-- ---------------------------------------------------------------------
-- 3. my_report_projects(): as migration 20261030090000 (one pass over
--    the people), outside authors skipped.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_report_projects()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_links text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to read your projects.' USING ERRCODE = '42501';
  END IF;
  -- The reader's own entries: on the Members page, and in the alumni
  -- directory under their private address (as before).
  SELECT coalesce(array_agg('/people/members?person=' || t.id::text), '{}'::text[]) INTO v_links
    FROM public.team_members t
    JOIN public.members m ON m.id = t.member_id
   WHERE m.user_id = v_uid;
  SELECT lower(btrim(u.email)) INTO v_email FROM auth.users u WHERE u.id = v_uid;
  IF v_email IS NOT NULL AND v_email <> '' THEN
    v_links := v_links || coalesce((
      SELECT array_agg(DISTINCT '/people/alumni?person=' || c.alumni_id::text)
        FROM public.alumni_contacts c
       WHERE lower(btrim(c.email)) = v_email), '{}'::text[]);
  END IF;
  IF cardinality(v_links) = 0 THEN
    RETURN jsonb_build_object('linked', false, 'reports', '[]'::jsonb);
  END IF;

  RETURN jsonb_build_object('linked', true, 'reports', coalesce((
    WITH people AS MATERIALIZED (
      -- Everybody a report author can be linked to, read once.
      SELECT kind, id::text AS id, tokens FROM public.public_people_index()
    ), mine AS MATERIALIZED (
      -- The reader among them.
      SELECT p.kind, p.id, p.tokens
        FROM people p
       WHERE CASE p.kind WHEN 'member' THEN '/people/members?person=' ELSE '/people/alumni?person=' END || p.id = ANY (v_links)
    ), f AS MATERIALIZED (
      SELECT * FROM public.archive_files WHERE deleted_at IS NULL
    ), a AS MATERIALIZED (
      -- Every author with a name, as resolve_report_authors() reads them,
      -- but an author from another society (Step 115), who is never the reader.
      SELECT f.id AS fid, t.ord, t.e,
             NULLIF(btrim(COALESCE(t.e->>'role', '')), '') AS role,
             public.person_tokens(t.e->>'name') AS tok
        FROM f, jsonb_array_elements(CASE WHEN jsonb_typeof(f.authors) = 'array' THEN f.authors ELSE '[]'::jsonb END)
               WITH ORDINALITY AS t(e, ord)
       WHERE jsonb_typeof(t.e) = 'object' AND btrim(COALESCE(t.e->>'name', '')) <> ''
         AND COALESCE(t.e->>'external', '') <> 'true'
    ), cand AS (
      -- Only an author picked as the reader, or named with one of the
      -- reader's names, can resolve to the reader.
      SELECT a.* FROM a
       WHERE EXISTS (
         SELECT 1 FROM mine m
          WHERE (m.kind = 'member' AND a.e->>'member_id' = m.id)
             OR (m.kind = 'alumni' AND a.e->>'alumni_id' = m.id)
             OR (cardinality(a.tok) >= 1
                 AND (m.tokens = a.tok OR (cardinality(a.tok) >= 2 AND cardinality(m.tokens) >= 2
                                           AND (m.tokens @> a.tok OR a.tok @> m.tokens)))))
    ), linked AS (
      -- Resolved exactly as resolve_report_authors() resolves an author.
      SELECT c.fid, c.ord, c.role, COALESCE(
        (SELECT '/people/members?person=' || p.id FROM people p WHERE p.kind = 'member' AND p.id = c.e->>'member_id' LIMIT 1),
        (SELECT '/people/alumni?person=' || p.id FROM people p WHERE p.kind = 'alumni' AND p.id = c.e->>'alumni_id' LIMIT 1),
        (SELECT CASE WHEN count(*) = 1 THEN '/people/members?person=' || min(p.id) END
           FROM people p
          WHERE p.kind = 'member' AND cardinality(c.tok) >= 1
            AND (p.tokens = c.tok OR (cardinality(c.tok) >= 2 AND cardinality(p.tokens) >= 2
                                      AND (p.tokens @> c.tok OR c.tok @> p.tokens)))),
        (SELECT CASE WHEN count(*) = 1 THEN '/people/alumni?person=' || min(p.id) END
           FROM people p
          WHERE p.kind = 'alumni' AND cardinality(c.tok) >= 1
            AND (p.tokens = c.tok OR (cardinality(c.tok) >= 2 AND cardinality(p.tokens) >= 2
                                      AND (p.tokens @> c.tok OR c.tok @> p.tokens))))
      ) AS link
        FROM cand c
    ), hit AS (
      -- The first author on the cover who is the reader gives the role.
      SELECT DISTINCT ON (l.fid) l.fid, l.role
        FROM linked l
       WHERE l.link = ANY (v_links)
       ORDER BY l.fid, l.ord
    )
    SELECT jsonb_agg(jsonb_build_object(
             'id', f.id, 'title', f.title,
             'slug', CASE WHEN f.status = 'published' THEN f.slug END,
             'date', f.date, 'division', f.division,
             'report_type', coalesce(f.report_type, public.archive_default_type(f.division::text)),
             'status', f.status, 'role', hit.role)
           ORDER BY f.date DESC NULLS LAST, f.created_at DESC)
      FROM f JOIN hit ON hit.fid = f.id), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.my_report_projects() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_report_projects() TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4. public_reports(): as migration 20261109090300, with the society a
--    report was written with and each outside author's own society.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.public_reports(p_slug text DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH people AS MATERIALIZED (
    SELECT kind, id::text AS id, tokens FROM public.public_people_index()
  ), f AS MATERIALIZED (
    SELECT * FROM public.archive_files
     WHERE status = 'published' AND deleted_at IS NULL AND slug IS NOT NULL
       AND (p_slug IS NULL OR slug = p_slug)
  ), a AS MATERIALIZED (
    SELECT f.id AS fid, t.ord, t.e, btrim(t.e->>'name') AS name,
           NULLIF(btrim(COALESCE(t.e->>'role', '')), '') AS role,
           COALESCE(t.e->>'external', '') = 'true' AS external,
           NULLIF(btrim(COALESCE(t.e->>'affiliation', '')), '') AS affiliation,
           public.person_tokens(t.e->>'name') AS tok
      FROM f, jsonb_array_elements(CASE WHEN jsonb_typeof(f.authors) = 'array' THEN f.authors ELSE '[]'::jsonb END)
             WITH ORDINALITY AS t(e, ord)
     WHERE jsonb_typeof(t.e) = 'object' AND btrim(COALESCE(t.e->>'name', '')) <> ''
  ), linked AS (
    SELECT a.fid, a.ord, a.name, a.role, a.external, a.affiliation, CASE WHEN a.external
      -- Step 115: an author from another society, to their reports here.
      THEN '/archive?author=' || public.url_query_value(a.name)
      ELSE COALESCE(
      (SELECT '/people/members?person=' || p.id FROM people p WHERE p.kind = 'member' AND p.id = a.e->>'member_id' LIMIT 1),
      (SELECT '/people/alumni?person=' || p.id FROM people p WHERE p.kind = 'alumni' AND p.id = a.e->>'alumni_id' LIMIT 1),
      (SELECT CASE WHEN count(*) = 1 THEN '/people/members?person=' || min(p.id) END
         FROM people p
        WHERE p.kind = 'member' AND cardinality(a.tok) >= 1
          AND (p.tokens = a.tok OR (cardinality(a.tok) >= 2 AND cardinality(p.tokens) >= 2
                                    AND (p.tokens @> a.tok OR a.tok @> p.tokens)))),
      (SELECT CASE WHEN count(*) = 1 THEN '/people/alumni?person=' || min(p.id) END
         FROM people p
        WHERE p.kind = 'alumni' AND cardinality(a.tok) >= 1
          AND (p.tokens = a.tok OR (cardinality(a.tok) >= 2 AND cardinality(p.tokens) >= 2
                                    AND (p.tokens @> a.tok OR a.tok @> p.tokens)))),
      -- Step 105: everybody else, to their reports.
      '/archive?author=' || public.url_query_value(a.name)
    ) END AS link
      FROM a
  ), auth AS (
    SELECT fid, jsonb_agg(jsonb_build_object('name', name, 'role', role, 'link', link)
             || CASE WHEN external THEN jsonb_build_object('external', true, 'affiliation', affiliation) ELSE '{}'::jsonb END
             ORDER BY ord) AS j
      FROM linked GROUP BY fid
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', f.id, 'slug', f.slug, 'title', f.title, 'description', f.description,
           'date', f.date, 'division', f.division, 'fund', f.fund,
           'report_type', COALESCE(f.report_type, public.archive_default_type(f.division::text)),
           'tags', to_jsonb(f.tags), 'page_count', f.page_count, 'file_url', f.file_url,
           'updated_at', f.updated_at,
           'collaboration', NULLIF(btrim(COALESCE(f.collaboration, '')), ''),
           'authors', COALESCE(auth.j, '[]'::jsonb))
         ORDER BY f.date DESC NULLS LAST, f.created_at DESC), '[]'::jsonb)
    FROM f LEFT JOIN auth ON auth.fid = f.id;
$$;
-- Read by every visitor, as before: taken from everybody, then given back
-- to the website's two kinds of reader and the build.
REVOKE ALL ON FUNCTION public.public_reports(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_reports(text) TO anon, authenticated, service_role;

-- =====================================================================
-- Step 125b: ONE CODE PER APPLICANT, and the past rounds checked
-- against the register.
-- ---------------------------------------------------------------------
-- 1. APPLICANT CODES. Every member, past member and alumnus already has
--    one code that never changes and means nothing ('P-7K3Q9X',
--    public.people, Step 94). Applicants now carry a code of the same
--    system: an application of the website keeps it in
--    public.applicant_codes (apart from the application row, which the
--    candidate may read), an application of the past rounds in
--    application_archive.applicant_code. The applications of one person
--    (the same email address, Bocconi ID or account, never a name) share
--    one code: the code of the person of the register who has that email
--    address, when there is one, otherwise a new code no person or
--    applicant has. When an applicant joins, the person created for the
--    new member keeps the applicant's code (person_for_member), so a
--    person carries one code from their first application on. Codes stay
--    internal: shown only to the President, the Vice President, the Head
--    of Operations and the association account, never exported, printed
--    or published.
--
--    Applicants are NOT added to public.people: report authors, the
--    alumni and member links and the network all read that table by
--    name, and an applicant who never joined must change none of them.
--
-- 2. THE PAST ROUNDS CHECKED AGAINST THE REGISTER
--    (application_archive_reconcile). Each application of the past
--    rounds is matched to a person of the register: by email address (a
--    member, their account, a frozen fee register), or by name only when
--    exactly one person with that name, in any order of its words, is on
--    the roster of that very semester and joined in it (for a referral
--    known by surname alone, exactly one such person with that surname
--    in the division referred to). A name alone, without the semester,
--    never matches. Then:
--      * on the register from that semester: the outcome is Accepted
--        (from the register), in the division of the roster, and the
--        name is written as on the register;
--      * on the register from a later semester: joined later;
--      * accepted by the round's sheet but found on no register: said.
--    Every value changed is copied first into
--    application_archive_corrections (old value, new value, evidence),
--    which the application's window shows, so nothing is lost. "Not the
--    same person" (application_archive_unlink) puts every such value
--    back and keeps the two apart for good.
--
-- 3. Past Rounds is the President's and the Vice President's page (the
--    access matrix); the rows here stay closed to the browser and are
--    read only through the application-archive function.
--
-- No personal data in this file. Safe to run twice. Deletes nothing.
-- =====================================================================

-- ── 1. Columns and tables ───────────────────────────────────────────
ALTER TABLE public.application_archive ADD COLUMN IF NOT EXISTS applicant_code text;
ALTER TABLE public.application_archive ADD COLUMN IF NOT EXISTS person_id uuid;
ALTER TABLE public.application_archive ADD COLUMN IF NOT EXISTS register_check text;
ALTER TABLE public.application_archive ADD COLUMN IF NOT EXISTS register_semester text;
-- The person the President said this applicant is not ("Not the same
-- person"): the check never links the two again.
ALTER TABLE public.application_archive ADD COLUMN IF NOT EXISTS register_unlinked uuid;

DO $$ BEGIN
  ALTER TABLE public.application_archive ADD CONSTRAINT application_archive_code_format
    CHECK (applicant_code IS NULL OR applicant_code ~ '^P-[0-9A-HJKMNP-TV-Z]{6}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.application_archive ADD CONSTRAINT application_archive_register_check
    CHECK (register_check IS NULL OR register_check IN ('joined', 'joined_later', 'already_member', 'not_found'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.application_archive ADD CONSTRAINT application_archive_person_fk
    FOREIGN KEY (person_id) REFERENCES public.people (id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS application_archive_code_idx ON public.application_archive (applicant_code);

CREATE TABLE IF NOT EXISTS public.applicant_codes (
  application_id uuid PRIMARY KEY REFERENCES public.applications (id) ON DELETE CASCADE,
  code           text NOT NULL CHECK (code ~ '^P-[0-9A-HJKMNP-TV-Z]{6}$'),
  assigned_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS applicant_codes_code_idx ON public.applicant_codes (code);
ALTER TABLE public.applicant_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.applicant_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.applicant_codes TO service_role;

CREATE TABLE IF NOT EXISTS public.application_archive_corrections (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  archive_id    uuid NOT NULL REFERENCES public.application_archive (id) ON DELETE CASCADE,
  field         text NOT NULL CHECK (field IN ('full_name', 'outcome', 'accepted_in')),
  old_value     text,
  new_value     text,
  evidence      text NOT NULL,
  -- 'register': the check against the register; 'package': the package
  -- prepared from the round sheets (the applicant's own email address).
  source        text NOT NULL DEFAULT 'register' CHECK (source IN ('register', 'package')),
  corrected_at  timestamptz NOT NULL DEFAULT now(),
  -- Put back by "Not the same person": kept, never deleted.
  undone_at     timestamptz,
  undone_by     uuid
);
CREATE INDEX IF NOT EXISTS application_archive_corrections_entry_idx ON public.application_archive_corrections (archive_id);
ALTER TABLE public.application_archive_corrections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.application_archive_corrections FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.application_archive_corrections TO service_role;

-- ── 2. Codes ────────────────────────────────────────────────────────
-- A new code that no person and no applicant has.
CREATE OR REPLACE FUNCTION public.applicant_new_code()
RETURNS text
LANGUAGE plpgsql VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v text;
BEGIN
  LOOP
    v := public.person_new_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.applicant_codes WHERE code = v)
          AND NOT EXISTS (SELECT 1 FROM public.application_archive WHERE applicant_code = v);
  END LOOP;
  RETURN v;
END;
$$;

-- The person of the register who has this email address: a member's
-- record or account, or a frozen fee register. An address two people
-- share counts for neither.
CREATE OR REPLACE FUNCTION public.person_by_email(p_email text)
RETURNS uuid
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH e AS (SELECT lower(btrim(coalesce(p_email, ''))) AS v),
  hits AS (
    SELECT pr.person_id FROM e, public.members m
      JOIN public.person_records pr ON pr.record_type = 'member' AND pr.record_id = m.id
     WHERE e.v LIKE '%_@_%' AND lower(btrim(m.email)) = e.v
    UNION
    SELECT pr.person_id FROM e, public.members m
      JOIN auth.users u ON u.id = m.user_id
      JOIN public.person_records pr ON pr.record_type = 'member' AND pr.record_id = m.id
     WHERE e.v LIKE '%_@_%' AND lower(u.email) = e.v
    UNION
    SELECT pr.person_id FROM e, public.semester_members s
      JOIN public.person_records pr ON pr.record_type = 'member' AND pr.record_id = s.member_id
     WHERE e.v LIKE '%_@_%' AND lower(btrim(s.email)) = e.v
  )
  SELECT CASE WHEN count(DISTINCT person_id) = 1 THEN (array_agg(person_id))[1] END FROM hits
$$;

-- When a code was first given: its earliest application.
CREATE OR REPLACE FUNCTION public.applicant_code_first_seen(p_code text)
RETURNS timestamptz
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT least(
    (SELECT min(coalesce(x.submitted_at,
              make_date(split_part(x.round_key, '-', 1)::int, CASE WHEN x.round_key LIKE '%fall' THEN 8 ELSE 1 END, 15)::timestamptz))
       FROM public.application_archive x WHERE x.applicant_code = p_code),
    (SELECT min(a.created_at) FROM public.applicant_codes c JOIN public.applications a ON a.id = c.application_id WHERE c.code = p_code))
$$;

-- The code for one application: the person of the register with that
-- email address, else another application of the same applicant, else
-- a new code.
CREATE OR REPLACE FUNCTION public.applicant_code_for(p_email text, p_bocconi text, p_user uuid)
RETURNS text
LANGUAGE plpgsql VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id text := regexp_replace(coalesce(p_bocconi, ''), '\D', '', 'g');
  v_person uuid;
  v_code text;
BEGIN
  IF v_email NOT LIKE '%_@_%' THEN v_email := NULL; END IF;
  IF length(v_id) < 5 THEN v_id := NULL; END IF;
  IF v_email IS NOT NULL THEN
    v_person := public.person_by_email(v_email);
    IF v_person IS NOT NULL THEN
      SELECT code INTO v_code FROM public.people WHERE id = v_person;
      IF v_code IS NOT NULL THEN RETURN v_code; END IF;
    END IF;
  END IF;
  SELECT c.code INTO v_code
    FROM public.applicant_codes c JOIN public.applications a ON a.id = c.application_id
   WHERE (v_email IS NOT NULL AND lower(btrim(a.email)) = v_email)
      OR (v_id IS NOT NULL AND regexp_replace(coalesce(a.bocconi_id, ''), '\D', '', 'g') = v_id)
      OR (p_user IS NOT NULL AND a.user_id = p_user)
   ORDER BY c.assigned_at
   LIMIT 1;
  IF v_code IS NOT NULL THEN RETURN v_code; END IF;
  SELECT x.applicant_code INTO v_code
    FROM public.application_archive x
   WHERE x.applicant_code IS NOT NULL
     AND ((v_email IS NOT NULL AND lower(x.email) = v_email) OR (v_id IS NOT NULL AND x.bocconi_id = v_id))
   ORDER BY public.semester_ordinal(x.round_key), x.imported_at
   LIMIT 1;
  IF v_code IS NOT NULL THEN RETURN v_code; END IF;
  RETURN public.applicant_new_code();
END;
$$;

-- Every application without a code takes one, and two codes found to be
-- one person's become one: the code of the person of the register, else
-- the one given first. Returns how many were given and merged.
CREATE OR REPLACE FUNCTION public.applicant_codes_assign()
RETURNS jsonb
LANGUAGE plpgsql VOLATILE
SECURITY DEFINER
SET search_path = public
SET client_min_messages = warning
AS $$
DECLARE
  r record;
  v_given int := 0;
  v_merged int := 0;
  v_a text;
  v_b text;
  v_win text;
  v_lose text;
  v_guard int := 0;
  v_skip text[] := '{}';
BEGIN
  FOR r IN SELECT id, email, bocconi_id FROM public.application_archive WHERE applicant_code IS NULL
            ORDER BY public.semester_ordinal(round_key), submitted_at NULLS LAST, imported_at LOOP
    UPDATE public.application_archive SET applicant_code = public.applicant_code_for(r.email, r.bocconi_id, NULL) WHERE id = r.id;
    v_given := v_given + 1;
  END LOOP;
  FOR r IN SELECT a.id, a.email, a.bocconi_id, a.user_id FROM public.applications a
            WHERE NOT EXISTS (SELECT 1 FROM public.applicant_codes c WHERE c.application_id = a.id)
            ORDER BY a.created_at LOOP
    INSERT INTO public.applicant_codes (application_id, code)
    VALUES (r.id, public.applicant_code_for(r.email, r.bocconi_id, r.user_id))
    ON CONFLICT (application_id) DO NOTHING;
    v_given := v_given + 1;
  END LOOP;
  -- The persons of the register behind the addresses, read once.
  CREATE TEMP TABLE IF NOT EXISTS applicant_person_keys (code text, key text) ON COMMIT DROP;
  TRUNCATE applicant_person_keys;
  INSERT INTO applicant_person_keys (code, key)
  SELECT p.code, 'e:' || x.em
    FROM (SELECT DISTINCT lower(email) AS em FROM public.application_archive WHERE email LIKE '%_@_%'
          UNION SELECT DISTINCT lower(btrim(email)) FROM public.applications WHERE email LIKE '%_@_%') x
    JOIN public.people p ON p.id = public.person_by_email(x.em);
  LOOP
    v_guard := v_guard + 1;
    EXIT WHEN v_guard > 5000;
    v_a := NULL;
    WITH k AS (
      SELECT x.applicant_code AS code, 'e:' || lower(x.email) AS key FROM public.application_archive x
       WHERE x.applicant_code IS NOT NULL AND x.email LIKE '%_@_%'
      UNION SELECT x.applicant_code, 'b:' || x.bocconi_id FROM public.application_archive x
       WHERE x.applicant_code IS NOT NULL AND length(coalesce(x.bocconi_id, '')) >= 5
      UNION SELECT c.code, 'e:' || lower(btrim(a.email)) FROM public.applicant_codes c JOIN public.applications a ON a.id = c.application_id
       WHERE a.email LIKE '%_@_%'
      UNION SELECT c.code, 'b:' || regexp_replace(a.bocconi_id, '\D', '', 'g') FROM public.applicant_codes c JOIN public.applications a ON a.id = c.application_id
       WHERE length(regexp_replace(coalesce(a.bocconi_id, ''), '\D', '', 'g')) >= 5
      UNION SELECT c.code, 'u:' || a.user_id::text FROM public.applicant_codes c JOIN public.applications a ON a.id = c.application_id
       WHERE a.user_id IS NOT NULL
      UNION SELECT code, key FROM applicant_person_keys
    )
    SELECT k1.code, k2.code INTO v_a, v_b
      FROM k k1 JOIN k k2 ON k1.key = k2.key AND k1.code < k2.code
     WHERE NOT ((k1.code || '|' || k2.code) = ANY (v_skip))
     LIMIT 1;
    EXIT WHEN v_a IS NULL;
    -- A person's code wins; between two applicant codes, the one given first.
    IF EXISTS (SELECT 1 FROM public.people WHERE code = v_a) AND EXISTS (SELECT 1 FROM public.people WHERE code = v_b) THEN
      -- Two persons of the register linked by an application: left as
      -- they are, for the President to look at (never merged here).
      v_skip := v_skip || (v_a || '|' || v_b);
      CONTINUE;
    ELSIF EXISTS (SELECT 1 FROM public.people WHERE code = v_a) THEN
      v_win := v_a; v_lose := v_b;
    ELSIF EXISTS (SELECT 1 FROM public.people WHERE code = v_b) THEN
      v_win := v_b; v_lose := v_a;
    ELSIF coalesce(public.applicant_code_first_seen(v_a), 'infinity') <= coalesce(public.applicant_code_first_seen(v_b), 'infinity') THEN
      v_win := v_a; v_lose := v_b;
    ELSE
      v_win := v_b; v_lose := v_a;
    END IF;
    UPDATE public.application_archive SET applicant_code = v_win WHERE applicant_code = v_lose;
    UPDATE public.applicant_codes SET code = v_win WHERE code = v_lose;
    UPDATE applicant_person_keys SET code = v_win WHERE code = v_lose;
    v_merged := v_merged + 1;
  END LOOP;
  RETURN jsonb_build_object('given', v_given, 'merged', v_merged);
END;
$$;

-- A new application of the website takes its code as it arrives. A
-- failure here never stops the application: it is saved, and coded later.
CREATE OR REPLACE FUNCTION public.applicant_code_new_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    INSERT INTO public.applicant_codes (application_id, code)
    VALUES (NEW.id, public.applicant_code_for(NEW.email, NEW.bocconi_id, NEW.user_id))
    ON CONFLICT (application_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'applicant_code_new_application: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS applicant_code_new_application ON public.applications;
CREATE TRIGGER applicant_code_new_application AFTER INSERT ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.applicant_code_new_application();

-- The applicant code a new member's person keeps: one carried by the
-- applications of that email address that no person has yet. Any doubt
-- or failure gives none, and the person takes a new code as before.
CREATE OR REPLACE FUNCTION public.applicant_code_to_adopt(p_email text)
RETURNS text
LANGUAGE plpgsql STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_codes text[];
BEGIN
  IF v_email NOT LIKE '%_@_%' THEN RETURN NULL; END IF;
  SELECT array_agg(DISTINCT code) INTO v_codes FROM (
    SELECT c.code FROM public.applicant_codes c JOIN public.applications a ON a.id = c.application_id WHERE lower(btrim(a.email)) = v_email
    UNION SELECT x.applicant_code FROM public.application_archive x WHERE x.applicant_code IS NOT NULL AND lower(x.email) = v_email
  ) t;
  IF coalesce(array_length(v_codes, 1), 0) <> 1 THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.people WHERE code = v_codes[1]) THEN RETURN NULL; END IF;
  RETURN v_codes[1];
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

-- The person of a member, created when there is none yet (Step 94),
-- now keeping the member's applicant code when they had one.
CREATE OR REPLACE FUNCTION public.person_for_member(p_member uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_person uuid;
  v_code text;
  m record;
BEGIN
  SELECT person_id INTO v_person FROM public.person_records WHERE record_type = 'member' AND record_id = p_member;
  IF v_person IS NOT NULL THEN RETURN v_person; END IF;
  SELECT id, first_name, surname, email INTO m FROM public.members WHERE id = p_member;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_person := public.person_match(m.first_name, m.surname, 'member');
  IF v_person IS NULL THEN
    v_code := public.applicant_code_to_adopt(m.email);
    IF v_code IS NOT NULL THEN
      INSERT INTO public.people (code, first_name, surname, name_key)
      VALUES (v_code, m.first_name, m.surname, '')
      RETURNING id INTO v_person;
    ELSE
      v_person := public.person_create(m.first_name, m.surname);
    END IF;
  END IF;
  INSERT INTO public.person_records (person_id, record_type, record_id) VALUES (v_person, 'member', p_member)
  ON CONFLICT (record_type, record_id) DO NOTHING;
  RETURN v_person;
END;
$$;

-- ── 3. The past rounds checked against the register ─────────────────
-- Every order of the words of a name ("Biavardi Massimo" is also
-- "Massimo Biavardi"), as name keys.
CREATE OR REPLACE FUNCTION public.name_key_orders(p_name text)
RETURNS text[]
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  WITH w AS (SELECT regexp_split_to_array(public.person_name_key(p_name, ''), ' ') AS t)
  SELECT array_agg(DISTINCT array_to_string(t[k + 1:] || t[1:k], ' '))
    FROM w, generate_series(0, greatest(coalesce(array_length(t, 1), 1) - 1, 0)) AS k
   WHERE coalesce(array_length(t, 1), 0) BETWEEN 1 AND 5
$$;

CREATE OR REPLACE FUNCTION public.application_archive_reconcile()
RETURNS jsonb
LANGUAGE plpgsql VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  p record;
  v_person uuid;
  v_how text;
  v_round int;
  v_first int;
  v_check text;
  v_semester text;
  v_div text;
  v_name text;
  v_research text[] := ARRAY['equity', 'investment', 'macro', 'portfolio', 'quant'];
  n_matched int := 0;
  n_outcomes int := 0;
  n_divisions int := 0;
  n_names int := 0;
  n_joined int := 0;
  n_not_found int := 0;
  n_linked int := 0;
  v_rows int;
  v_codes jsonb;
BEGIN
  FOR r IN SELECT * FROM public.application_archive ORDER BY public.semester_ordinal(round_key), full_name LOOP
    v_person := NULL;
    v_how := NULL;
    v_round := public.semester_ordinal(r.round_key);
    -- 1. By email address.
    IF r.email IS NOT NULL THEN
      v_person := public.person_by_email(r.email);
      IF v_person IS NOT NULL THEN v_how := 'their email address'; END IF;
    END IF;
    IF v_person IS NOT NULL AND v_person = r.register_unlinked THEN v_person := NULL; v_how := NULL; END IF;
    -- 2. By name, only on that semester's roster, only if exactly one
    --    person, and only one who joined in that very round (a member
    --    already there may share a name with an applicant).
    IF v_person IS NULL AND btrim(r.full_name) ~ '\s' THEN
      SELECT CASE WHEN count(DISTINCT pp.id) = 1 THEN (array_agg(pp.id))[1] END INTO v_person
        FROM public.people pp
        JOIN public.roster_entries e ON e.person_id = pp.id AND e.semester_key = r.round_key
       WHERE pp.name_key = ANY (public.name_key_orders(r.full_name))
         AND pp.id IS DISTINCT FROM r.register_unlinked
         AND NOT EXISTS (SELECT 1 FROM public.roster_entries e0
                          WHERE e0.person_id = pp.id AND public.semester_ordinal(e0.semester_key) < v_round);
      IF v_person IS NOT NULL THEN v_how := 'their name on the roster of ' || r.round_label; END IF;
    END IF;
    -- 3. A surname alone (a referral): one person with that surname who
    --    joined in that round, in the division referred to.
    IF v_person IS NULL AND btrim(r.full_name) !~ '\s' AND length(btrim(r.full_name)) >= 3 THEN
      SELECT CASE WHEN count(DISTINCT pp.id) = 1 THEN (array_agg(pp.id))[1] END INTO v_person
        FROM public.people pp
        JOIN public.roster_entries e ON e.person_id = pp.id AND e.semester_key = r.round_key
       WHERE public.person_name_key(pp.surname, '') = public.person_name_key(r.full_name, '')
         AND (coalesce(array_length(r.preferences, 1), 0) = 0 OR e.division_key = r.preferences[1])
         AND pp.id IS DISTINCT FROM r.register_unlinked
         AND NOT EXISTS (SELECT 1 FROM public.roster_entries e0
                          WHERE e0.person_id = pp.id AND public.semester_ordinal(e0.semester_key) < v_round);
      IF v_person IS NOT NULL THEN v_how := 'their surname on the roster of ' || r.round_label; END IF;
    END IF;

    IF v_person IS NULL THEN
      v_check := CASE WHEN r.outcome = 'accepted' THEN 'not_found' END;
      IF r.register_check IS DISTINCT FROM v_check OR r.person_id IS NOT NULL THEN
        UPDATE public.application_archive SET register_check = v_check, register_semester = NULL, person_id = NULL WHERE id = r.id;
        n_linked := n_linked + 1;
      END IF;
      IF v_check = 'not_found' THEN n_not_found := n_not_found + 1; END IF;
      CONTINUE;
    END IF;
    n_matched := n_matched + 1;

    SELECT * INTO p FROM public.people WHERE id = v_person;
    SELECT min(public.semester_ordinal(e.semester_key)) INTO v_first FROM public.roster_entries e WHERE e.person_id = v_person;
    IF v_first IS NULL AND EXISTS (SELECT 1 FROM public.person_records pr WHERE pr.person_id = v_person AND pr.record_type = 'member') THEN
      v_first := public.semester_ordinal(public.current_semester_key());
    END IF;
    v_semester := CASE WHEN v_first IS NULL THEN NULL
                       ELSE (v_first / 2)::text || CASE WHEN v_first % 2 = 1 THEN '-fall' ELSE '-spring' END END;
    v_check := CASE WHEN v_first IS NULL THEN NULL
                    WHEN v_first = v_round THEN 'joined'
                    WHEN v_first < v_round THEN 'already_member'
                    ELSE 'joined_later' END;

    IF v_check = 'joined' THEN
      n_joined := n_joined + 1;
      IF r.outcome IS DISTINCT FROM 'accepted' THEN
        INSERT INTO public.application_archive_corrections (archive_id, field, old_value, new_value, evidence, source)
        VALUES (r.id, 'outcome', r.outcome, 'accepted', 'On the register of ' || r.round_label || ', found by ' || v_how, 'register');
        UPDATE public.application_archive SET outcome = 'accepted', outcome_source = 'register' WHERE id = r.id;
        n_outcomes := n_outcomes + 1;
      END IF;
      SELECT e.division_key INTO v_div FROM public.roster_entries e
       WHERE e.person_id = v_person AND e.semester_key = r.round_key AND e.division_key = ANY (v_research)
       ORDER BY e.created_at LIMIT 1;
      IF v_div IS NOT NULL AND r.accepted_in IS DISTINCT FROM v_div THEN
        INSERT INTO public.application_archive_corrections (archive_id, field, old_value, new_value, evidence, source)
        VALUES (r.id, 'accepted_in', r.accepted_in, v_div, 'The division on the register of ' || r.round_label, 'register');
        UPDATE public.application_archive SET accepted_in = v_div WHERE id = r.id;
        n_divisions := n_divisions + 1;
      END IF;
    END IF;

    v_name := btrim(btrim(p.first_name) || ' ' || btrim(p.surname));
    IF v_name <> '' AND v_name <> r.full_name THEN
      INSERT INTO public.application_archive_corrections (archive_id, field, old_value, new_value, evidence, source)
      VALUES (r.id, 'full_name', r.full_name, v_name, 'The name on the register, found by ' || v_how, 'register');
      UPDATE public.application_archive SET full_name = v_name WHERE id = r.id;
      n_names := n_names + 1;
    END IF;

    UPDATE public.application_archive
       SET person_id = v_person, register_check = v_check, register_semester = v_semester, applicant_code = p.code
     WHERE id = r.id
       AND (person_id IS DISTINCT FROM v_person OR register_check IS DISTINCT FROM v_check
            OR register_semester IS DISTINCT FROM v_semester OR applicant_code IS DISTINCT FROM p.code);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    n_linked := n_linked + v_rows;
  END LOOP;

  v_codes := public.applicant_codes_assign();
  RETURN jsonb_build_object(
    'matched', n_matched, 'joined', n_joined, 'outcomes', n_outcomes, 'divisions', n_divisions,
    'names', n_names, 'not_found', n_not_found, 'linked', n_linked, 'codes', v_codes);
END;
$$;

-- "Not the same person" (Past Rounds, the President, the Vice President
-- and the association account): every value the check against the
-- register changed on this application is put back where it still stands
-- as the check wrote it, the corrections are kept and marked as undone,
-- and the check never links this application to that person again.
CREATE OR REPLACE FUNCTION public.application_archive_unlink(p_id uuid, p_by uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  c record;
  v_restored int := 0;
BEGIN
  SELECT * INTO r FROM public.application_archive WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.person_id IS NULL THEN RETURN jsonb_build_object('unlinked', false, 'restored', 0); END IF;
  FOR c IN SELECT * FROM public.application_archive_corrections
            WHERE archive_id = p_id AND source = 'register' AND undone_at IS NULL
            ORDER BY corrected_at DESC, id LOOP
    IF c.field = 'full_name' THEN
      UPDATE public.application_archive SET full_name = c.old_value
       WHERE id = p_id AND full_name = c.new_value AND coalesce(c.old_value, '') <> '';
    ELSIF c.field = 'outcome' THEN
      UPDATE public.application_archive
         SET outcome = c.old_value, outcome_source = CASE WHEN c.old_value IS NULL THEN NULL ELSE 'sheet' END
       WHERE id = p_id AND outcome IS NOT DISTINCT FROM c.new_value;
    ELSIF c.field = 'accepted_in' THEN
      UPDATE public.application_archive SET accepted_in = c.old_value
       WHERE id = p_id AND accepted_in IS NOT DISTINCT FROM c.new_value;
    END IF;
    IF FOUND THEN v_restored := v_restored + 1; END IF;
    UPDATE public.application_archive_corrections SET undone_at = now(), undone_by = p_by WHERE id = c.id;
  END LOOP;
  UPDATE public.application_archive
     SET register_unlinked = r.person_id, person_id = NULL, register_check = NULL, register_semester = NULL,
         applicant_code = NULL
   WHERE id = p_id;
  PERFORM public.applicant_codes_assign();
  RETURN jsonb_build_object('unlinked', true, 'restored', v_restored, 'person', r.person_id);
END;
$$;

-- ── 4. The server's alone ───────────────────────────────────────────
REVOKE ALL ON FUNCTION public.applicant_new_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.person_by_email(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.applicant_code_first_seen(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.applicant_code_for(text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.applicant_codes_assign() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.applicant_code_new_application() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.applicant_code_to_adopt(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.person_for_member(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.name_key_orders(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.application_archive_reconcile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.application_archive_unlink(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.applicant_new_code() TO service_role;
GRANT EXECUTE ON FUNCTION public.person_by_email(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.applicant_code_first_seen(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.applicant_code_for(text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.applicant_codes_assign() TO service_role;
GRANT EXECUTE ON FUNCTION public.applicant_code_to_adopt(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.person_for_member(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.name_key_orders(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.application_archive_reconcile() TO service_role;
GRANT EXECUTE ON FUNCTION public.application_archive_unlink(uuid, uuid) TO service_role;

-- ── 5. Codes for what is already there ──────────────────────────────
-- Every application kept takes its code now. This adds codes and changes
-- no other value; the check against the register runs from Past Rounds.
SELECT public.applicant_codes_assign();

-- =====================================================================
-- Step 125c: THE PAST ROUNDS IMPORTED BY PARTS, NOTHING TWICE, NOTHING
-- BACK THAT WAS TAKEN OUT.
-- ---------------------------------------------------------------------
-- 1. An application of the past rounds deleted on request, and a
--    document removed by hand (attached to the wrong person), are
--    remembered here by their keys alone (no name, no address, no
--    document), so that no later import of the package ever adds them
--    again: application_archive_deleted (import key) and
--    application_archive_removed_files (file key). The application-archive
--    function writes the key before it deletes, and its import reads them
--    (supabase/functions/_shared/application-archive.ts, planImportChunk).
--
-- 2. The check against the register, the codes and "Not the same
--    person" run one at a time: each takes the same transaction lock
--    first, so two runs at once (an import's check and the button, or two
--    windows) can never write a correction or a code twice. The three
--    functions are those of migration 20270205090000, with that one line
--    added at their start; nothing else in them changes.
--
-- No personal data in this file. Safe to run twice. Deletes nothing.
-- =====================================================================

-- ── 1. What was taken out for good ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.application_archive_deleted (
  import_key  text PRIMARY KEY CHECK (import_key ~ '^[0-9]{4}-(spring|fall):(form|referral):[a-z0-9-]{4,40}$'),
  deleted_at  timestamptz NOT NULL DEFAULT now(),
  deleted_by  uuid
);
ALTER TABLE public.application_archive_deleted ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.application_archive_deleted FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.application_archive_deleted TO service_role;

CREATE TABLE IF NOT EXISTS public.application_archive_removed_files (
  file_key    text PRIMARY KEY CHECK (file_key ~ '^[0-9]{4}-(spring|fall):(form|referral):[a-z0-9-]{4,40}:[0-9a-f]{64}$'),
  removed_at  timestamptz NOT NULL DEFAULT now(),
  removed_by  uuid
);
ALTER TABLE public.application_archive_removed_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.application_archive_removed_files FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.application_archive_removed_files TO service_role;

-- ── 2. One run at a time ────────────────────────────────────────────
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
  -- One run at a time (Step 125c): two runs at once could write a correction twice.
  PERFORM pg_advisory_xact_lock(hashtext('mims:application_archive'));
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
  -- One run at a time (Step 125c): two runs at once could write a correction twice.
  PERFORM pg_advisory_xact_lock(hashtext('mims:application_archive'));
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
  -- One run at a time (Step 125c): two runs at once could write a correction twice.
  PERFORM pg_advisory_xact_lock(hashtext('mims:application_archive'));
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

REVOKE ALL ON FUNCTION public.applicant_codes_assign() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.application_archive_reconcile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.application_archive_unlink(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.applicant_codes_assign() TO service_role;
GRANT EXECUTE ON FUNCTION public.application_archive_reconcile() TO service_role;
GRANT EXECUTE ON FUNCTION public.application_archive_unlink(uuid, uuid) TO service_role;
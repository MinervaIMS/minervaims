CREATE OR REPLACE FUNCTION public.network_store(p jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind text := p ->> 'kind';
  v_id uuid;
BEGIN
  IF v_kind NOT IN ('weekly', 'update', 'semester') THEN
    RAISE EXCEPTION 'Unknown kind of run: %', v_kind;
  END IF;
  IF v_kind = 'semester' THEN
    DELETE FROM public.network_runs WHERE kind = 'semester' AND semester_key = p ->> 'semester';
  ELSIF v_kind = 'weekly' THEN
    DELETE FROM public.network_runs WHERE kind = 'weekly' AND week = p ->> 'week';
  ELSE
    DELETE FROM public.network_runs WHERE kind = 'update';
  END IF;

  INSERT INTO public.network_runs (kind, semester_key, week, fingerprint, summary, requested_by)
  VALUES (v_kind, p ->> 'semester', NULLIF(p ->> 'week', ''), p ->> 'fingerprint', coalesce(p -> 'summary', '{}'::jsonb),
          NULLIF(p ->> 'requested_by', '')::uuid)
  RETURNING id INTO v_id;

  INSERT INTO public.network_scores (run_id, node, name, first_semester, last_semester, is_current, degree, strength,
    status, mediation, coalition, cohesion, ego, reach, community, overall,
    rank_status, rank_mediation, rank_coalition, rank_overall, x, y, groups, division)
  SELECT v_id, s.node, s.name, s.first_semester, s.last_semester, coalesce(s.is_current, false), s.degree, s.strength,
         s.status, s.mediation, s.coalition, s.cohesion, s.ego, s.reach, s.community, s.overall,
         s.rank_status, s.rank_mediation, s.rank_coalition, s.rank_overall, s.x, s.y, coalesce(s.groups, '{}'::jsonb), s.division
    FROM jsonb_to_recordset(coalesce(p -> 'scores', '[]'::jsonb)) AS s(
      node text, name text, first_semester text, last_semester text, is_current boolean, degree integer, strength double precision,
      status double precision, mediation double precision, coalition double precision, cohesion double precision,
      ego double precision, reach double precision, community integer, overall double precision,
      rank_status integer, rank_mediation integer, rank_coalition integer, rank_overall integer, x real, y real, groups jsonb,
      division text);

  IF v_kind <> 'semester' THEN
    INSERT INTO public.network_ties (run_id, a, b, weight, report, board, division, interview, officer, referral)
    SELECT v_id, t.a, t.b, t.weight, t.report, t.board, t.division, t.interview, coalesce(t.officer, 0), coalesce(t.referral, 0)
      FROM jsonb_to_recordset(coalesce(p -> 'ties', '[]'::jsonb)) AS t(
        a text, b text, weight double precision, report integer, board integer, division integer, interview integer,
        officer integer, referral integer);
    DELETE FROM public.network_ties WHERE run_id <> v_id;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.network_store(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.network_store(jsonb) TO service_role;
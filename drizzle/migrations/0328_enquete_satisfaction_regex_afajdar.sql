CREATE OR REPLACE FUNCTION public.enquete_satisfaction_est_afajdar(_texte text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT lower(coalesce(_texte,'')) ~ 'af+a?(dj|jd|j|d)h?a+r';
$$;
DO $$
DECLARE v_src text;
BEGIN
  SELECT pg_get_functiondef('public.enquete_satisfaction_motif_refus(uuid)'::regprocedure) INTO v_src;
  v_src := replace(v_src, $r$IF v_ident ~ 'af+a?d?j?d?ar' OR v_ident ~ 'afa[dj]{1,2}a?r' THEN$r$, $r$IF public.enquete_satisfaction_est_afajdar(v_ident) THEN$r$);
  IF position('enquete_satisfaction_est_afajdar' in v_src) = 0 THEN RAISE EXCEPTION 'remplacement non appliqué'; END IF;
  EXECUTE v_src;
END $$;
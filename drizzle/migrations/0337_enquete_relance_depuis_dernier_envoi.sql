CREATE OR REPLACE FUNCTION public.enquete_satisfaction_envoi_initial(_apprenant_id uuid)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT max(e.sent_at) FROM public.emails e, public.apprenants a
   WHERE a.id = _apprenant_id AND e.type = 'sent' AND e.subject ILIKE 'Questionnaire de satisfaction%'
     AND e.subject NOT ILIKE '%deuxième message%'
     AND (e.apprenant_id = a.id OR lower(btrim(coalesce(a.email,''))) = ANY (SELECT lower(btrim(r)) FROM unnest(e.recipients) r))
$$;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_envoi_initial(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_envoi_initial(uuid) TO service_role;
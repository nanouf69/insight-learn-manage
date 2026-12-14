-- Libération explicite : originaux dans le journal, signature/inscription jamais modifiées.
ALTER TABLE public.reservations_pratique ADD COLUMN liberee_le timestamptz;
ALTER TABLE public.pratique_deplacements ADD COLUMN reservations_originales jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX reservations_pratique_actives_jour ON public.reservations_pratique(date_choisie,type_formation) WHERE liberee_le IS NULL;
CREATE VIEW public.reservations_pratique_actives WITH (security_invoker = true) AS
 SELECT * FROM public.reservations_pratique WHERE liberee_le IS NULL;
GRANT SELECT ON public.reservations_pratique_actives TO authenticated, service_role;

CREATE FUNCTION public.garder_reservation_pratique_liberee() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.liberee_le IS NOT NULL THEN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Réservation libérée conservée dans l’historique' USING ERRCODE='P0587'; END IF;
  IF NEW.liberee_le IS NOT NULL OR NEW.id IS DISTINCT FROM OLD.id OR NEW.apprenant_id IS DISTINCT FROM OLD.apprenant_id THEN
   RAISE EXCEPTION 'Nouvelle réservation explicite obligatoire ; historique conservé' USING ERRCODE='P0587';
  END IF;
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER trg_garder_reservation_pratique_liberee BEFORE UPDATE OR DELETE ON public.reservations_pratique
 FOR EACH ROW EXECUTE FUNCTION public.garder_reservation_pratique_liberee();

CREATE FUNCTION public.deplacer_candidats_pratique_v2(
 p_operation_id uuid, p_apprenant_ids uuid[], p_source_examen text, p_source_periode text,
 p_cible_examen text, p_reservations jsonb DEFAULT '[]'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
 v_ids uuid[]; v_id uuid; v_config public.planning_pratique_config%ROWTYPE;
 v_r public.reservations_pratique%ROWTYPE; v_list text[]; v_journal jsonb; v_attendu jsonb;
 v_existing_ids uuid[]; v_suivante text; v_nb integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin'::public.app_role) THEN
  RAISE EXCEPTION 'REPORT_REFUSE: action réservée à un administrateur.' USING ERRCODE='42501';
 END IF;
 IF p_operation_id IS NULL OR coalesce(cardinality(p_apprenant_ids),0)=0 OR jsonb_typeof(p_reservations) IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'REPORT_REFUSE: demande incomplète.' USING ERRCODE='P0586';
 END IF;
 -- Sérialise le rejeu même si deux appels arrivent ensemble.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_operation_id::text,0));
 SELECT array_agg(x ORDER BY x) INTO v_ids FROM (SELECT DISTINCT unnest(p_apprenant_ids) x) q;
 IF array_position(v_ids,NULL) IS NOT NULL OR cardinality(v_ids)<>cardinality(p_apprenant_ids) OR cardinality(v_ids)>100 THEN
  RAISE EXCEPTION 'REPORT_REFUSE: liste dupliquée ou invalide.' USING ERRCODE='P0586';
 END IF;
 SELECT array_agg(apprenant_id ORDER BY apprenant_id) INTO v_existing_ids FROM public.pratique_deplacements WHERE operation_id=p_operation_id;
 IF v_existing_ids IS NOT NULL THEN
  IF v_existing_ids IS DISTINCT FROM v_ids OR EXISTS(SELECT 1 FROM public.pratique_deplacements WHERE operation_id=p_operation_id
    AND (source_examen,source_periode,cible_examen) IS DISTINCT FROM (p_source_examen,p_source_periode,p_cible_examen)) THEN
   RAISE EXCEPTION 'REPORT_REFUSE: opération déjà utilisée pour un autre report.' USING ERRCODE='P0586';
  END IF;
  RETURN jsonb_build_object('deplaces',cardinality(v_ids),'ids',to_jsonb(v_ids),'rejeu',true);
 END IF;
 -- Calendrier officiel de l’application : aucune destination libre ni rétrograde.
 SELECT suivante INTO v_suivante FROM (VALUES
 ('27 janvier 2026','31 mars 2026'),('31 mars 2026','26 mai 2026'),('26 mai 2026','21 juillet 2026'),
 ('21 juillet 2026','29 septembre 2026'),('29 septembre 2026','17 novembre 2026'),('17 novembre 2026','26 janvier 2027'),
 ('26 janvier 2027','30 mars 2027'),('30 mars 2027','25 mai 2027'),('25 mai 2027','20 juillet 2027'),
 ('20 juillet 2027','28 septembre 2027'),('28 septembre 2027','7 décembre 2027')
 ) c(source,suivante) WHERE source=p_source_examen;
 IF v_suivante IS NULL OR p_cible_examen IS DISTINCT FROM v_suivante THEN
  RAISE EXCEPTION 'REPORT_REFUSE: session suivante inconnue ou incorrecte.' USING ERRCODE='P0586';
 END IF;
 SELECT * INTO v_config FROM public.planning_pratique_config WHERE exam_date=p_source_examen AND date_pratique=p_source_periode FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'REPORT_REFUSE: planning source introuvable.' USING ERRCODE='P0586'; END IF;
 -- Verrouille tous les dossiers/réservations avant les contrôles, dans un ordre constant.
 PERFORM id FROM public.apprenants WHERE id=ANY(v_ids) ORDER BY id FOR UPDATE;
 SELECT count(*) INTO v_nb FROM public.apprenants WHERE id=ANY(v_ids) AND deleted_at IS NULL;
 IF v_nb<>cardinality(v_ids) THEN RAISE EXCEPTION 'REPORT_REFUSE: fiche inactive ou introuvable.' USING ERRCODE='P0586'; END IF;
 PERFORM id FROM public.reservations_pratique WHERE apprenant_id=ANY(v_ids) ORDER BY id FOR UPDATE;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'apprenant_id',r.apprenant_id,'date_choisie',r.date_choisie,
    'type_formation',r.type_formation,'creneau',r.creneau) ORDER BY r.id),'[]'::jsonb) INTO v_attendu
 FROM public.reservations_pratique_actives r WHERE r.apprenant_id=ANY(v_ids);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_attendu) x WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_reservations) y WHERE x=y))
 OR jsonb_array_length(v_attendu)<>jsonb_array_length(p_reservations) THEN
  RAISE EXCEPTION 'REPORT_REFUSE: réservation modifiée depuis l’aperçu, rechargez.' USING ERRCODE='P0586';
 END IF;
 IF EXISTS(SELECT 1 FROM public.reservations_pratique_actives r WHERE r.apprenant_id=ANY(v_ids)
   AND NOT (r.date_choisie BETWEEN v_config.planning_start_date AND v_config.planning_end_date OR r.date_choisie::text=ANY(coalesce(v_config.extra_days,'{}')))) THEN
  RAISE EXCEPTION 'REPORT_REFUSE: réservation hors de la période sélectionnée.' USING ERRCODE='P0586';
 END IF;
 v_list:=coalesce(v_config.extra_candidats,'{}');
 FOREACH v_id IN ARRAY v_ids LOOP
  SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) INTO v_journal FROM public.reservations_pratique_actives r WHERE apprenant_id=v_id;
  INSERT INTO public.pratique_deplacements(operation_id,apprenant_id,source_examen,source_periode,cible_examen,auteur,reservations_originales)
   VALUES(p_operation_id,v_id,p_source_examen,p_source_periode,p_cible_examen,auth.uid(),v_journal);
  UPDATE public.reservations_pratique SET liberee_le=now() WHERE apprenant_id=v_id AND liberee_le IS NULL;
  -- Ne touche ni dates d’examen de la fiche, ni présence des inscriptions, ni signatures.
  v_list:=array_remove(array_remove(v_list,v_id::text),'cma-extra:'||v_id);
  IF NOT ('removed:'||v_id)=ANY(v_list) THEN v_list:=v_list||('removed:'||v_id); END IF;
  IF NOT ('cma-removed:'||v_id)=ANY(v_list) THEN v_list:=v_list||('cma-removed:'||v_id); END IF;
 END LOOP;
 UPDATE public.planning_pratique_config SET extra_candidats=v_list,updated_at=now() WHERE id=v_config.id;
 IF EXISTS(SELECT 1 FROM public.reservations_pratique_actives WHERE apprenant_id=ANY(v_ids)) THEN
  RAISE EXCEPTION 'REPORT_REFUSE: libération non confirmée.' USING ERRCODE='P0586';
 END IF;
 RETURN jsonb_build_object('deplaces',cardinality(v_ids),'ids',to_jsonb(v_ids),'rejeu',false);
END $$;
REVOKE ALL ON FUNCTION public.deplacer_candidats_pratique_v2(uuid,uuid[],text,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.deplacer_candidats_pratique_v2(uuid,uuid[],text,text,text,jsonb) TO authenticated,service_role;
COMMENT ON COLUMN public.reservations_pratique.liberee_le IS 'Place libérée explicitement ; réservation originale archivée dans pratique_deplacements, signatures inchangées.';
-- Change only the operational reservation source in the installed functions.
DO $migration$
DECLARE n text; definition text;
BEGIN
 FOREACH n IN ARRAY ARRAY['enforce_reservations_pratique_capacity','reconcilier_inscriptions_pratique'] LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT definition FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='public' AND p.proname=n;
  IF position('FROM public.reservations_pratique ' IN definition)=0 THEN RAISE EXCEPTION 'Source opérationnelle inattendue : %',n; END IF;
  EXECUTE replace(definition,'FROM public.reservations_pratique ','FROM public.reservations_pratique_actives ');
 END LOOP;
END $migration$;

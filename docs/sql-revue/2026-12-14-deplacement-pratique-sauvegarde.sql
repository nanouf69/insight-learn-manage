-- A delayed broad planning save must never undo a confirmed source removal.
CREATE FUNCTION public.garder_retraits_reports_pratique() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.pratique_deplacements d WHERE d.source_examen=NEW.exam_date AND d.source_periode=NEW.date_pratique
  AND (NOT ('removed:'||d.apprenant_id)=ANY(coalesce(NEW.extra_candidats,'{}'))
       OR NOT ('cma-removed:'||d.apprenant_id)=ANY(coalesce(NEW.extra_candidats,'{}')))) THEN
  RAISE EXCEPTION 'Report confirmé : sauvegarde périmée refusée, rechargez la période.' USING ERRCODE='P0586';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_garder_retraits_reports_pratique BEFORE UPDATE OF extra_candidats ON public.planning_pratique_config
 FOR EACH ROW EXECUTE FUNCTION public.garder_retraits_reports_pratique();

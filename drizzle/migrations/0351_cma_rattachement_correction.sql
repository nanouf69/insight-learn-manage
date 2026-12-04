CREATE TABLE public.cma_rattachement_corrections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ligne_id uuid NOT NULL REFERENCES public.cma_planning_lignes(id), revision integer NOT NULL CHECK (revision > 0), ancien_apprenant_id uuid NOT NULL REFERENCES public.apprenants(id), apprenant_id uuid NOT NULL REFERENCES public.apprenants(id), operation_id uuid NOT NULL UNIQUE, created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(ligne_id,revision), CHECK (ancien_apprenant_id <> apprenant_id)
);
GRANT SELECT ON public.cma_rattachement_corrections TO authenticated,service_role;
ALTER TABLE public.cma_rattachement_corrections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin lit corrections cma" ON public.cma_rattachement_corrections FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(),'admin')));
CREATE FUNCTION public.cma_correction_immuable() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Historique CMA conservé : aucune modification ni suppression' USING ERRCODE='42501'; END $$;
CREATE TRIGGER cma_correction_immuable BEFORE UPDATE OR DELETE ON public.cma_rattachement_corrections FOR EACH ROW EXECUTE FUNCTION public.cma_correction_immuable();
CREATE VIEW public.cma_planning_effectif WITH (security_invoker=true) AS SELECT l.id,coalesce(c.apprenant_id,l.apprenant_id) AS apprenant_id,l.date_examen,l.heure,l.filiere,l.jury,l.numero,l.prenom_pdf,l.nom_pdf,l.raison_rapprochement,l.source_fichier,l.created_by,l.created_at,l.apprenant_id AS apprenant_originel_id,coalesce(c.revision,0) AS revision FROM public.cma_planning_lignes l LEFT JOIN LATERAL (SELECT x.apprenant_id,x.revision FROM public.cma_rattachement_corrections x WHERE x.ligne_id=l.id ORDER BY x.revision DESC LIMIT 1) c ON true;
GRANT SELECT ON public.cma_planning_effectif TO authenticated,service_role;
COMMENT ON VIEW public.cma_planning_effectif IS 'Lien actuel administrateur ; originaux CMA immuables et corrections append-only, sans mutation des dossiers.';
CREATE FUNCTION public.cma_corriger_rattachement(p_ligne uuid,p_ancien uuid,p_revision integer,p_apprenant uuid,p_operation uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.cma_planning_lignes; v_ancien uuid; v_revision integer; v_id uuid; e public.cma_rattachement_corrections;
BEGIN
 IF NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE='42501'; END IF;
 IF p_operation IS NULL THEN RAISE EXCEPTION 'Identité opération obligatoire'; END IF;
 SELECT * INTO l FROM public.cma_planning_lignes WHERE id=p_ligne FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ligne CMA introuvable'; END IF;
 SELECT * INTO e FROM public.cma_rattachement_corrections WHERE operation_id=p_operation;
 IF FOUND THEN
 IF e.ligne_id=p_ligne AND e.apprenant_id=p_apprenant AND e.ancien_apprenant_id=p_ancien AND e.revision=p_revision+1 AND e.created_by=auth.uid() THEN RETURN e.id; END IF;
 RAISE EXCEPTION 'Identité opération déjà utilisée' USING ERRCODE='23505'; END IF;
 SELECT apprenant_id,revision INTO v_ancien,v_revision FROM public.cma_rattachement_corrections WHERE ligne_id=p_ligne ORDER BY revision DESC LIMIT 1;
 v_ancien:=coalesce(v_ancien,l.apprenant_id); v_revision:=coalesce(v_revision,0);
 IF p_ancien IS DISTINCT FROM v_ancien OR p_revision IS DISTINCT FROM v_revision THEN RAISE EXCEPTION 'Rattachement modifié depuis votre lecture ; réouvrez pour vérifier' USING ERRCODE='40001'; END IF;
 IF p_apprenant=v_ancien THEN RAISE EXCEPTION 'Cette fiche est déjà rattachée'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.apprenants WHERE id=p_apprenant AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Fiche destination introuvable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_apprenant::text||l.date_examen::text||l.heure||l.filiere,0));
 IF EXISTS(SELECT 1 FROM public.cma_planning_effectif WHERE id<>p_ligne AND apprenant_id=p_apprenant AND date_examen=l.date_examen AND heure=l.heure AND filiere=l.filiere) THEN RAISE EXCEPTION 'Cette fiche possède déjà une autre ligne CMA à ce créneau ; vérifier les deux sources' USING ERRCODE='23505'; END IF;
 INSERT INTO public.cma_rattachement_corrections(ligne_id,revision,ancien_apprenant_id,apprenant_id,operation_id) VALUES(p_ligne,v_revision+1,v_ancien,p_apprenant,p_operation) RETURNING id INTO v_id;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.cma_corriger_rattachement(uuid,uuid,integer,uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.cma_corriger_rattachement(uuid,uuid,integer,uuid,uuid) TO authenticated;
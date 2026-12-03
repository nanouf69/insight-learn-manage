CREATE TABLE public.enquete_satisfaction_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  delai_relance_jours int NOT NULL DEFAULT 7 CHECK (delai_relance_jours BETWEEN 1 AND 90),
  relance_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.enquete_satisfaction_config (id) VALUES (1);
GRANT SELECT, UPDATE ON public.enquete_satisfaction_config TO authenticated;
GRANT ALL ON public.enquete_satisfaction_config TO service_role;
ALTER TABLE public.enquete_satisfaction_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent config enquête" ON public.enquete_satisfaction_config FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins modifient config enquête" ON public.enquete_satisfaction_config FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.enquete_satisfaction_relances (
  apprenant_id uuid PRIMARY KEY,
  envoi_initial_le timestamptz NOT NULL,
  statut text NOT NULL DEFAULT 'a_envoyer' CHECK (statut IN ('a_envoyer','en_cours','envoye','echec','indetermine','exclu','a_verifier')),
  motif text,
  destinataire text,
  declenche_le timestamptz NOT NULL DEFAULT now(),
  traite_le timestamptz,
  accuse_id uuid
);
GRANT SELECT ON public.enquete_satisfaction_relances TO authenticated;
GRANT ALL ON public.enquete_satisfaction_relances TO service_role;
ALTER TABLE public.enquete_satisfaction_relances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent relances enquête" ON public.enquete_satisfaction_relances FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_envoi_initial(_apprenant_id uuid)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT min(e.sent_at) FROM public.emails e, public.apprenants a
   WHERE a.id = _apprenant_id AND e.type = 'sent' AND e.subject ILIKE 'Questionnaire de satisfaction%'
     AND e.subject NOT ILIKE '%deuxième message%'
     AND (e.apprenant_id = a.id OR lower(btrim(coalesce(a.email,''))) = ANY (SELECT lower(btrim(r)) FROM unnest(e.recipients) r))
$$;

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_relance_motif(_apprenant_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.apprenants%ROWTYPE; v_ident text; v_email text; v_type text; v_th text; v_pr text;
BEGIN
  SELECT * INTO a FROM public.apprenants WHERE id = _apprenant_id;
  IF NOT FOUND THEN RETURN 'a_verifier:dossier_introuvable'; END IF;
  v_ident := lower(coalesce(a.nom,'') || ' ' || coalesce(a.prenom,'') || ' ' || coalesce(a.email,''));
  IF v_ident ~ 'af+a?d?j?d?ar' OR v_ident ~ 'afa[dj]{1,2}a?r' THEN RETURN 'exclu:afajdar'; END IF;
  IF a.deleted_at IS NOT NULL THEN RETURN 'exclu:dossier_supprime'; END IF;
  IF a.abandonnee IS TRUE OR a.date_abandon IS NOT NULL THEN RETURN 'exclu:abandon'; END IF;
  IF a.emails_bloques IS TRUE THEN RETURN 'exclu:emails_bloques'; END IF;
  IF lower(coalesce(a.statut,'')) NOT IN ('inscrit','particulier') THEN RETURN 'a_verifier:statut_' || coalesce(a.statut,'vide'); END IF;
  v_email := lower(btrim(coalesce(a.email,'')));
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN 'a_verifier:email_invalide'; END IF;
  IF EXISTS (SELECT 1 FROM public.apprenant_documents_completes d WHERE d.apprenant_id = a.id AND d.type_document ILIKE '%satisfaction%'
             AND d.donnees->>'_status' = 'completed') THEN RETURN 'exclu:reponse_finalisee'; END IF;
  IF EXISTS (SELECT 1 FROM public.emails e WHERE e.type = 'sent' AND e.subject ILIKE '%satisfaction%'
             AND (e.subject ILIKE '%rappel%' OR e.subject ILIKE '%relance%' OR e.subject ILIKE '%deuxième message%')
             AND (e.apprenant_id = a.id OR v_email = ANY (SELECT lower(btrim(r)) FROM unnest(e.recipients) r))) THEN
    RETURN 'exclu:deja_relance'; END IF;
  v_pr := lower(btrim(coalesce(a.resultat_examen_pratique,'')));
  v_th := lower(btrim(coalesce(a.resultat_examen,'')));
  v_type := lower(btrim(coalesce(a.type_apprenant,'')));
  IF v_pr NOT IN ('','oui') THEN RETURN 'exclu:pratique_non_reussie'; END IF;
  IF v_th NOT IN ('','oui') THEN RETURN 'exclu:theorique_non_reussi'; END IF;
  IF v_th = '' AND v_type !~ '^(pa|rp)-' THEN RETURN 'a_verifier:theorique_inconnu'; END IF;
  IF v_pr = '' THEN RETURN 'a_verifier:pratique_inconnu'; END IF;
  IF (SELECT count(*) FROM public.apprenants x WHERE x.deleted_at IS NULL AND lower(btrim(x.email)) = v_email) > 1 THEN
    RETURN 'a_verifier:plusieurs_dossiers_meme_email'; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_relances_enfiler()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.enquete_satisfaction_config%ROWTYPE; n int := 0; r record; v_motif text; v_init timestamptz;
BEGIN
  SELECT * INTO c FROM public.enquete_satisfaction_config WHERE id = 1;
  IF NOT c.relance_active THEN RETURN 0; END IF;
  FOR r IN
    SELECT DISTINCT a.id FROM public.apprenants a
     JOIN public.emails e ON e.type = 'sent' AND e.subject ILIKE 'Questionnaire de satisfaction%'
      AND (e.apprenant_id = a.id OR lower(btrim(coalesce(a.email,''))) = ANY (SELECT lower(btrim(x)) FROM unnest(e.recipients) x))
     WHERE NOT EXISTS (SELECT 1 FROM public.enquete_satisfaction_relances z WHERE z.apprenant_id = a.id)
  LOOP
    v_init := public.enquete_satisfaction_envoi_initial(r.id);
    CONTINUE WHEN v_init IS NULL OR v_init > now() - make_interval(days => c.delai_relance_jours);
    v_motif := public.enquete_satisfaction_relance_motif(r.id);
    INSERT INTO public.enquete_satisfaction_relances (apprenant_id, envoi_initial_le, statut, motif, traite_le)
      VALUES (r.id, v_init,
              CASE WHEN v_motif IS NULL THEN 'a_envoyer' ELSE split_part(v_motif, ':', 1) END,
              CASE WHEN v_motif IS NULL THEN NULL ELSE split_part(v_motif, ':', 2) END,
              CASE WHEN v_motif IS NULL THEN NULL ELSE now() END)
      ON CONFLICT (apprenant_id) DO NOTHING;
    INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement, detail)
      VALUES (r.id, CASE WHEN v_motif IS NULL THEN 'relance_en_file' ELSE 'relance_non_envoyee' END, v_motif);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_relance_reclamer(_apprenant_id uuid)
RETURNS TABLE (destinataire text, prenom text, nom text, formation text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ok boolean; v_motif text;
BEGIN
  UPDATE public.enquete_satisfaction_relances SET statut = 'en_cours', traite_le = now()
   WHERE apprenant_id = _apprenant_id AND statut = 'a_envoyer' RETURNING true INTO v_ok;
  IF v_ok IS NULL THEN RETURN; END IF;
  v_motif := public.enquete_satisfaction_relance_motif(_apprenant_id);
  IF v_motif IS NOT NULL THEN
    UPDATE public.enquete_satisfaction_relances SET statut = split_part(v_motif, ':', 1), motif = split_part(v_motif, ':', 2) WHERE apprenant_id = _apprenant_id;
    INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement, detail) VALUES (_apprenant_id, 'relance_non_envoyee', v_motif);
    RETURN;
  END IF;
  INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement) VALUES (_apprenant_id, 'relance_reservee');
  RETURN QUERY SELECT btrim(a.email), a.prenom, a.nom, a.type_apprenant FROM public.apprenants a WHERE a.id = _apprenant_id;
END $$;

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_relance_conclure(_apprenant_id uuid, _statut text, _detail text, _accuse uuid, _destinataire text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _statut NOT IN ('envoye','echec','indetermine','exclu') THEN RAISE EXCEPTION 'statut invalide'; END IF;
  UPDATE public.enquete_satisfaction_relances SET statut = _statut, motif = _detail, accuse_id = _accuse, destinataire = _destinataire, traite_le = now()
   WHERE apprenant_id = _apprenant_id AND statut = 'en_cours';
  INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement, detail) VALUES (_apprenant_id, 'relance_' || _statut, _detail);
END $$;

REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_envoi_initial(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_relance_motif(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_relances_enfiler() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_relance_reclamer(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_relance_conclure(uuid, text, text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_envoi_initial(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_relance_motif(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_relances_enfiler() TO service_role;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_relance_reclamer(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_relance_conclure(uuid, text, text, uuid, text) TO service_role;

INSERT INTO public.qualiopi_collecte_regles (code, libelle, indicateurs, source_table, sensible, description)
VALUES ('satisfaction_relances', 'Relances des enquêtes de satisfaction', '{30}', 'enquete_satisfaction_relances', false, 'Relance unique réellement confirmée par le serveur.')
ON CONFLICT (code) DO NOTHING;
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE OF statut ON public.enquete_satisfaction_relances
  FOR EACH ROW WHEN (NEW.statut = 'envoye') EXECUTE FUNCTION public.qualiopi_collecte_enfiler('satisfaction_relances');
CREATE TABLE public.enquete_satisfaction_envois (
  apprenant_id uuid PRIMARY KEY,
  statut text NOT NULL DEFAULT 'a_envoyer' CHECK (statut IN ('a_envoyer','en_cours','envoye','echec','indetermine','exclu','a_verifier')),
  motif text,
  destinataire text,
  declenche_le timestamptz NOT NULL DEFAULT now(),
  traite_le timestamptz,
  accuse_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.enquete_satisfaction_envois TO authenticated;
GRANT ALL ON public.enquete_satisfaction_envois TO service_role;
ALTER TABLE public.enquete_satisfaction_envois ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les envois d'enquête" ON public.enquete_satisfaction_envois
  FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.enquete_satisfaction_journal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL,
  evenement text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.enquete_satisfaction_journal TO authenticated;
GRANT SELECT, INSERT ON public.enquete_satisfaction_journal TO service_role;
ALTER TABLE public.enquete_satisfaction_journal ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent le journal d'enquête" ON public.enquete_satisfaction_journal
  FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE INDEX enquete_satisfaction_journal_apprenant_idx ON public.enquete_satisfaction_journal (apprenant_id);

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_journal_immuable()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Journal des enquêtes en ajout seul' USING ERRCODE = '42501'; END $$;
CREATE TRIGGER trg_enquete_satisfaction_journal_immuable BEFORE UPDATE OR DELETE ON public.enquete_satisfaction_journal
  FOR EACH ROW EXECUTE FUNCTION public.enquete_satisfaction_journal_immuable();

-- Éligibilité : NULL = éligible ; sinon 'exclu:<motif>' ou 'a_verifier:<motif>'.
CREATE OR REPLACE FUNCTION public.enquete_satisfaction_motif_refus(_apprenant_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a public.apprenants%ROWTYPE;
  v_type text; v_th text; v_pr text; v_email text; v_fin date; v_ident text;
BEGIN
  SELECT * INTO a FROM public.apprenants WHERE id = _apprenant_id;
  IF NOT FOUND THEN RETURN 'a_verifier:dossier_introuvable'; END IF;
  v_ident := lower(coalesce(a.nom,'') || ' ' || coalesce(a.prenom,'') || ' ' || coalesce(a.email,''));
  IF v_ident ~ 'af+a?d?j?d?ar' OR v_ident ~ 'afa[dj]{1,2}a?r' THEN RETURN 'exclu:afajdar'; END IF;
  IF a.deleted_at IS NOT NULL THEN RETURN 'exclu:dossier_supprime'; END IF;
  IF a.abandonnee IS TRUE THEN RETURN 'exclu:abandon'; END IF;
  IF a.emails_bloques IS TRUE THEN RETURN 'exclu:emails_bloques'; END IF;
  v_email := lower(btrim(coalesce(a.email,'')));
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN 'a_verifier:email_invalide'; END IF;
  v_pr := lower(btrim(coalesce(a.resultat_examen_pratique,'')));
  IF v_pr <> 'oui' THEN RETURN 'exclu:pratique_non_reussie'; END IF;
  v_type := lower(btrim(coalesce(a.type_apprenant,'')));
  v_th := lower(btrim(coalesce(a.resultat_examen,'')));
  IF v_type ~ '^(pa|rp)-' THEN
    -- Pratique seule / repassage : la théorie n'est pas une épreuve de ce dossier, mais un échec connu exclut.
    IF v_th NOT IN ('', 'oui') THEN RETURN 'a_verifier:theorique_' || v_th || '_parcours_pratique_seul'; END IF;
  ELSIF v_type = '' THEN
    RETURN 'a_verifier:parcours_inconnu';
  ELSE
    IF v_th = '' THEN RETURN 'a_verifier:theorique_inconnu'; END IF;
    IF v_th <> 'oui' THEN RETURN 'exclu:theorique_non_reussi'; END IF;
  END IF;
  IF coalesce(a.date_fin_formation,'') !~ '^\d{4}-\d{2}-\d{2}' THEN RETURN 'a_verifier:fin_formation_inconnue'; END IF;
  v_fin := substring(a.date_fin_formation from 1 for 10)::date;
  IF v_fin > (now() AT TIME ZONE 'Europe/Paris')::date THEN RETURN 'a_verifier:formation_non_terminee'; END IF;
  IF (SELECT count(*) FROM public.apprenants x WHERE x.deleted_at IS NULL AND lower(btrim(x.email)) = v_email) > 1 THEN
    RETURN 'a_verifier:plusieurs_dossiers_meme_email';
  END IF;
  IF EXISTS (SELECT 1 FROM public.emails e WHERE e.type = 'sent' AND e.subject ILIKE '%satisfaction%'
             AND (e.apprenant_id = a.id OR v_email = ANY (SELECT lower(btrim(r)) FROM unnest(e.recipients) r))) THEN
    RETURN 'exclu:deja_envoyee';
  END IF;
  IF EXISTS (SELECT 1 FROM public.apprenant_documents_completes d WHERE d.apprenant_id = a.id AND d.type_document ILIKE '%satisfaction%') THEN
    RETURN 'exclu:reponse_ou_brouillon_existant';
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_motif_refus(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_motif_refus(uuid) TO service_role;

-- Réservation atomique : une seule exécution gagne ; contrôle d'éligibilité relu à ce moment.
CREATE OR REPLACE FUNCTION public.enquete_satisfaction_reclamer(_apprenant_id uuid)
RETURNS TABLE (destinataire text, prenom text, nom text, formation text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_motif text; v_ok boolean;
BEGIN
  UPDATE public.enquete_satisfaction_envois SET statut = 'en_cours', traite_le = now()
   WHERE apprenant_id = _apprenant_id AND statut = 'a_envoyer' RETURNING true INTO v_ok;
  IF v_ok IS NULL THEN RETURN; END IF;
  v_motif := public.enquete_satisfaction_motif_refus(_apprenant_id);
  IF v_motif IS NOT NULL THEN
    UPDATE public.enquete_satisfaction_envois SET statut = split_part(v_motif, ':', 1), motif = split_part(v_motif, ':', 2)
     WHERE apprenant_id = _apprenant_id;
    INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement, detail) VALUES (_apprenant_id, 'non_envoye', v_motif);
    RETURN;
  END IF;
  INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement) VALUES (_apprenant_id, 'reserve');
  RETURN QUERY SELECT btrim(a.email), a.prenom, a.nom, a.type_apprenant FROM public.apprenants a WHERE a.id = _apprenant_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_reclamer(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_reclamer(uuid) TO service_role;

-- Déclencheur : tout chemin qui enregistre « réussi » au pratique (écrans, imports, SQL).
CREATE OR REPLACE FUNCTION public.enquete_satisfaction_sur_reussite_pratique()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_new boolean;
BEGIN
  IF lower(btrim(coalesce(NEW.resultat_examen_pratique,''))) <> 'oui' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND lower(btrim(coalesce(OLD.resultat_examen_pratique,''))) = 'oui' THEN RETURN NEW; END IF;
  INSERT INTO public.enquete_satisfaction_envois (apprenant_id) VALUES (NEW.id)
    ON CONFLICT (apprenant_id) DO NOTHING RETURNING true INTO v_new;
  IF v_new THEN
    INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement) VALUES (NEW.id, 'declenche');
    BEGIN
      PERFORM net.http_post(
        url := 'https://qywdsohyuigjmclemqgm.supabase.co/functions/v1/enquete-satisfaction-auto',
        headers := '{"Content-Type": "application/json"}'::jsonb,
        body := jsonb_build_object('apprenant_id', NEW.id));
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement, detail) VALUES (NEW.id, 'appel_differe', left(SQLERRM, 200));
    END;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_zz_enquete_satisfaction_pratique
  AFTER INSERT OR UPDATE OF resultat_examen_pratique ON public.apprenants
  FOR EACH ROW EXECUTE FUNCTION public.enquete_satisfaction_sur_reussite_pratique();

CREATE OR REPLACE FUNCTION public.enquete_satisfaction_conclure(_apprenant_id uuid, _statut text, _detail text, _accuse uuid, _destinataire text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _statut NOT IN ('envoye','echec','indetermine','exclu') THEN RAISE EXCEPTION 'statut invalide'; END IF;
  UPDATE public.enquete_satisfaction_envois SET statut = _statut, motif = _detail, accuse_id = _accuse,
         destinataire = _destinataire, traite_le = now()
   WHERE apprenant_id = _apprenant_id AND statut = 'en_cours';
  INSERT INTO public.enquete_satisfaction_journal (apprenant_id, evenement, detail) VALUES (_apprenant_id, _statut, _detail);
END $$;
REVOKE EXECUTE ON FUNCTION public.enquete_satisfaction_conclure(uuid, text, text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enquete_satisfaction_conclure(uuid, text, text, uuid, text) TO service_role;
CREATE TABLE public.qualiopi_renouvellements_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  delai_competences_mois int NOT NULL DEFAULT 12 CHECK (delai_competences_mois BETWEEN 1 AND 60),
  delai_satisfaction_mois int NOT NULL DEFAULT 12 CHECK (delai_satisfaction_mois BETWEEN 1 AND 60),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.qualiopi_renouvellements_config (id) VALUES (1);
GRANT SELECT, UPDATE ON public.qualiopi_renouvellements_config TO authenticated;
GRANT ALL ON public.qualiopi_renouvellements_config TO service_role;
ALTER TABLE public.qualiopi_renouvellements_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent config renouvellements" ON public.qualiopi_renouvellements_config FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins modifient config renouvellements" ON public.qualiopi_renouvellements_config FOR UPDATE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.qualiopi_renouvellements_suivi (
  cle text PRIMARY KEY,
  formateur_id uuid,
  personne text NOT NULL,
  categorie text NOT NULL,
  type_doc text NOT NULL CHECK (type_doc IN ('competences','satisfaction','contrat')),
  indicateurs int[] NOT NULL,
  source_table text,
  source_id uuid,
  dernier_titre text,
  date_signature date,
  echeance date,
  statut text NOT NULL CHECK (statut IN ('a_renouveler','a_signer','a_jour','a_verifier')),
  motif text,
  brouillon_id uuid,
  brouillon_prepare_le timestamptz,
  rappel_j30_le timestamptz,
  rappel_j7_le timestamptz,
  detecte_le timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.qualiopi_renouvellements_suivi TO authenticated;
GRANT ALL ON public.qualiopi_renouvellements_suivi TO service_role;
ALTER TABLE public.qualiopi_renouvellements_suivi ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent renouvellements" ON public.qualiopi_renouvellements_suivi FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Brouillon non signé copié du dernier document du même modèle ; jamais de modification de l'original.
CREATE OR REPLACE FUNCTION public.qualiopi_renouvellement_brouillon(_cle text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.qualiopi_renouvellements_suivi%ROWTYPE; s public.documents_a_signer%ROWTYPE; v_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'réservé aux administrateurs' USING ERRCODE = '42501'; END IF;
  SELECT * INTO r FROM public.qualiopi_renouvellements_suivi WHERE cle = _cle FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ligne introuvable'; END IF;
  IF r.brouillon_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.documents_a_signer d WHERE d.id = r.brouillon_id AND d.signed_at IS NULL) THEN RETURN r.brouillon_id; END IF;
  IF r.source_table IS DISTINCT FROM 'documents_a_signer' OR r.source_id IS NULL THEN RAISE EXCEPTION 'aucun ancien modèle réutilisable : à vérifier'; END IF;
  SELECT * INTO s FROM public.documents_a_signer WHERE id = r.source_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ancien document introuvable'; END IF;
  INSERT INTO public.documents_a_signer (nom, file_path, champs, destinataire_nom, destinataire_email, token, statut, reponses,
      modele_code, modele_version, texte_fige, texte_empreinte, identite_figee, cle_envoi, apprenant_id)
  VALUES ('RENOUVELLEMENT ' || to_char(now() AT TIME ZONE 'Europe/Paris', 'YYYY') || ' — ' || s.nom || ' (brouillon à vérifier)', '', coalesce(s.champs, '[]'::jsonb),
      s.destinataire_nom, s.destinataire_email, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'brouillon', '{}'::jsonb,
      s.modele_code, s.modele_version, s.texte_fige, s.texte_empreinte,
      coalesce(s.identite_figee, '{}'::jsonb) || jsonb_build_object('renouvellement_de', s.id, 'champs_a_verifier', true),
      'renouvellement:' || _cle || ':' || to_char(now(), 'YYYY'), NULL)
  RETURNING id INTO v_id;
  UPDATE public.qualiopi_renouvellements_suivi SET brouillon_id = v_id, brouillon_prepare_le = now() WHERE cle = _cle;
  INSERT INTO public.alertes_systeme (type, titre, message, details)
    VALUES ('qualiopi_renouvellement', 'Brouillon de renouvellement préparé', r.personne || ' — ' || r.type_doc, 'Non signé, non envoyé ; champs à vérifier avant toute validation.');
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.qualiopi_renouvellements_detecter()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.qualiopi_renouvellements_config%ROWTYPE; f record; t record; d record; n int := 0;
  v_statut text; v_ech date; v_motif text; v_cle text; v_today date := (now() AT TIME ZONE 'Europe/Paris')::date; r record;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'réservé aux administrateurs' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.qualiopi_renouvellements_config WHERE id = 1;
  FOR f IN SELECT id, btrim(coalesce(prenom,'') || ' ' || coalesce(nom,'')) personne, lower(coalesce(type,'')) typ FROM public.formateurs LOOP
    FOR t IN SELECT * FROM (VALUES
        ('competences', 'justification_competences_intervenant', ARRAY[21,22], c.delai_competences_mois),
        ('satisfaction', 'enquete_satisfaction_formateur', ARRAY[30], c.delai_satisfaction_mois),
        ('contrat', 'contrat_cadre_prestation_intervenant', ARRAY[27], NULL::int)) x(type_doc, modele, ind, delai) LOOP
      CONTINUE WHEN t.type_doc = 'contrat' AND f.typ <> 'externe';
      v_cle := f.id::text || ':' || t.type_doc;
      SELECT id, nom, signed_at, statut INTO d FROM public.documents_a_signer
        WHERE modele_code = t.modele AND identite_figee->>'formateur_id' = f.id::text AND signed_at IS NOT NULL
        ORDER BY signed_at DESC LIMIT 1;
      IF d.id IS NULL THEN
        SELECT id, nom, signed_at, statut INTO d FROM public.documents_a_signer
          WHERE modele_code = t.modele AND identite_figee->>'formateur_id' = f.id::text ORDER BY created_at DESC LIMIT 1;
      END IF;
      v_ech := NULL;
      IF d.id IS NULL THEN v_statut := 'a_verifier'; v_motif := 'Aucun document structuré trouvé dans le CRM pour ce modèle';
      ELSIF d.signed_at IS NULL THEN v_statut := 'a_signer'; v_motif := 'Document préparé non signé';
      ELSIF t.delai IS NULL THEN v_statut := 'a_jour'; v_motif := 'Contrat signé ; clause : durée indéterminée, préavis 30 jours — aucune échéance contractuelle';
      ELSE
        v_ech := ((d.signed_at AT TIME ZONE 'Europe/Paris')::date + make_interval(months => t.delai))::date;
        v_statut := CASE WHEN v_ech <= v_today + 30 THEN 'a_renouveler' ELSE 'a_jour' END;
        v_motif := 'Revue périodique paramétrée (' || t.delai || ' mois) — choix interne, pas une obligation réglementaire';
      END IF;
      INSERT INTO public.qualiopi_renouvellements_suivi AS s (cle, formateur_id, personne, categorie, type_doc, indicateurs, source_table, source_id, dernier_titre, date_signature, echeance, statut, motif, detecte_le)
      VALUES (v_cle, f.id, f.personne, CASE f.typ WHEN 'externe' THEN 'prestataire_externe' WHEN 'interne' THEN 'interne' ELSE 'a_verifier' END,
              t.type_doc, t.ind, CASE WHEN d.id IS NULL THEN NULL ELSE 'documents_a_signer' END, d.id, d.nom,
              (d.signed_at AT TIME ZONE 'Europe/Paris')::date, v_ech, v_statut, v_motif, now())
      ON CONFLICT (cle) DO UPDATE SET personne = EXCLUDED.personne, categorie = EXCLUDED.categorie, source_table = EXCLUDED.source_table,
        source_id = EXCLUDED.source_id, dernier_titre = EXCLUDED.dernier_titre, date_signature = EXCLUDED.date_signature,
        echeance = EXCLUDED.echeance, statut = EXCLUDED.statut, motif = EXCLUDED.motif, detecte_le = now(),
        -- un nouveau document signé clôt le cycle : rappels et brouillon repartent à zéro
        rappel_j30_le = CASE WHEN s.date_signature IS DISTINCT FROM EXCLUDED.date_signature THEN NULL ELSE s.rappel_j30_le END,
        rappel_j7_le = CASE WHEN s.date_signature IS DISTINCT FROM EXCLUDED.date_signature THEN NULL ELSE s.rappel_j7_le END,
        brouillon_id = CASE WHEN s.date_signature IS DISTINCT FROM EXCLUDED.date_signature AND EXCLUDED.date_signature IS NOT NULL
                             AND EXISTS (SELECT 1 FROM public.documents_a_signer z WHERE z.id = s.brouillon_id AND z.signed_at IS NOT NULL) THEN NULL ELSE s.brouillon_id END;
      n := n + 1;
    END LOOP;
  END LOOP;

  -- Contrats fournisseurs (franchise, etc.) : sans clause d'échéance structurée = à vérifier.
  FOR d IN SELECT DISTINCT ON (cf.fournisseur_id) cf.id, cf.titre, cf.type, cf.signed_at, cf.fournisseur_id, fo.nom
      FROM public.contrats_fournisseurs cf JOIN public.fournisseurs fo ON fo.id = cf.fournisseur_id
      WHERE cf.titre NOT ILIKE 'TEST%' ORDER BY cf.fournisseur_id, (cf.signed_at IS NOT NULL) DESC, cf.signed_at DESC NULLS LAST, cf.created_at DESC LOOP
    INSERT INTO public.qualiopi_renouvellements_suivi AS s (cle, personne, categorie, type_doc, indicateurs, source_table, source_id, dernier_titre, date_signature, echeance, statut, motif)
    VALUES ('fournisseur:' || d.fournisseur_id || ':contrat', d.nom, 'fournisseur', 'contrat', ARRAY[27], 'contrats_fournisseurs', d.id, d.titre,
            (d.signed_at AT TIME ZONE 'Europe/Paris')::date, NULL, CASE WHEN d.signed_at IS NULL THEN 'a_signer' ELSE 'a_verifier' END,
            'Contrat de type « ' || coalesce(d.type,'?') || ' » : échéance et clauses à lire sur l''original ; aucun renouvellement automatique')
    ON CONFLICT (cle) DO UPDATE SET personne = EXCLUDED.personne, source_id = EXCLUDED.source_id, dernier_titre = EXCLUDED.dernier_titre,
      date_signature = EXCLUDED.date_signature, statut = EXCLUDED.statut, motif = EXCLUDED.motif, detecte_le = now();
    n := n + 1;
  END LOOP;

  -- Brouillons automatiques (non signés, non envoyés) pour les revues arrivant à échéance.
  FOR r IN SELECT cle FROM public.qualiopi_renouvellements_suivi WHERE statut = 'a_renouveler' AND brouillon_id IS NULL AND source_table = 'documents_a_signer' LOOP
    PERFORM public.qualiopi_renouvellement_brouillon(r.cle);
  END LOOP;

  -- Rappels internes J-30 / J-7, une seule fois chacun.
  FOR r IN SELECT * FROM public.qualiopi_renouvellements_suivi WHERE echeance IS NOT NULL AND echeance <= v_today + 30 AND rappel_j30_le IS NULL LOOP
    INSERT INTO public.alertes_systeme (type, titre, message, details) VALUES ('qualiopi_renouvellement', 'Renouvellement à J-30', r.personne || ' — ' || r.type_doc || ' — échéance ' || to_char(r.echeance, 'DD/MM/YYYY'), 'Rappel interne ; aucun envoi automatique.');
    UPDATE public.qualiopi_renouvellements_suivi SET rappel_j30_le = now() WHERE cle = r.cle;
  END LOOP;
  FOR r IN SELECT * FROM public.qualiopi_renouvellements_suivi WHERE echeance IS NOT NULL AND echeance <= v_today + 7 AND rappel_j7_le IS NULL LOOP
    INSERT INTO public.alertes_systeme (type, titre, message, details) VALUES ('qualiopi_renouvellement', 'Renouvellement à J-7', r.personne || ' — ' || r.type_doc || ' — échéance ' || to_char(r.echeance, 'DD/MM/YYYY'), 'Rappel interne ; aucun envoi automatique.');
    UPDATE public.qualiopi_renouvellements_suivi SET rappel_j7_le = now() WHERE cle = r.cle;
  END LOOP;
  RETURN n;
END $$;

REVOKE EXECUTE ON FUNCTION public.qualiopi_renouvellement_brouillon(text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.qualiopi_renouvellements_detecter() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.qualiopi_renouvellement_brouillon(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.qualiopi_renouvellements_detecter() TO authenticated, service_role;

SELECT public.qualiopi_renouvellements_detecter();
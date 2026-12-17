-- Capture de justificatifs, complément du 17/12/2026 : catégorie appliquée lors d'un rapprochement fiable
-- et recherche automatique à chaque arrivée de transactions bancaires (import, synchronisation horaire).
-- Ajouts et remplacement de fonctions de la capture uniquement. Aucune donnée existante n'est modifiée ici.

-- Catégories existantes du rapprochement bancaire (mêmes valeurs que l'écran, vérifié par test).
CREATE FUNCTION public.capture_justificatif_categorie_valide(p text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p = ANY (ARRAY['recette_formation','cpf','frais_examen_cma','carburant','repas','materiel','fournitures','telephonie','abonnement_logiciel','attente_facture_prestataire','prestations_service','loyer','assurance','salaires_formateurs','salaire','transport','honoraires','publicite','banque','impots','virement_interne','dividendes','electricite','entretien_locaux','entretien_vehicule','compte_courant_associe','frais_postaux','urssaf','retraite','inconnu','autre'])
$$;


CREATE OR REPLACE FUNCTION public.capture_justificatif_associer_interne(p_capture_id uuid, p_transaction_id uuid, p_mode text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; t public.transactions_bancaires; v_liee uuid; v_cat text; v_appliquee text;
BEGIN
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  IF c.justificatif_id IS NULL THEN
    RAISE EXCEPTION 'La fiche justificatif de cette capture n''existe plus.' USING ERRCODE = 'P0593'; END IF;
  SELECT * INTO t FROM public.transactions_bancaires WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable.' USING ERRCODE = 'P0002'; END IF;
  v_liee := public.capture_justificatif_transaction_liee(c.justificatif_id);
  IF v_liee = p_transaction_id THEN
    RETURN jsonb_build_object('associe', true, 'rejoue', true, 'transaction_id', p_transaction_id); END IF;
  IF v_liee IS NOT NULL THEN
    RAISE EXCEPTION 'Ce justificatif est déjà associé à une autre transaction.' USING ERRCODE = 'P0593'; END IF;
  IF t.justificatif_id IS NOT NULL THEN
    RAISE EXCEPTION 'Cette transaction a déjà un justificatif : il n''est pas remplacé.' USING ERRCODE = 'P0593'; END IF;

  -- Catégorie du ticket (confirmée, sinon suggérée) : appliquée seulement si elle existe et si la transaction
  -- n'en a aucune. Une catégorie déjà renseignée n'est jamais remplacée ; HT et TVA ne sont jamais écrits.
  v_cat := coalesce(c.categorie, c.categorie_suggeree);
  v_appliquee := CASE WHEN public.capture_justificatif_categorie_valide(v_cat)
                       AND nullif(trim(coalesce(t.categorie, '')), '') IS NULL THEN v_cat END;
  UPDATE public.transactions_bancaires
  SET justificatif_id = c.justificatif_id, statut = 'justifie', categorie = coalesce(v_appliquee, categorie)
  WHERE id = p_transaction_id;
  UPDATE public.justificatifs SET statut = 'traite' WHERE id = c.justificatif_id;
  UPDATE public.justificatif_captures
  SET derniere_association = jsonb_build_object('transaction_id', p_transaction_id, 'mode', p_mode, 'statut_precedent', t.statut, 'le', now(),
                                                  'categorie_appliquee', v_appliquee, 'categorie_transaction_avant', t.categorie),
      updated_at = now()
  WHERE id = p_capture_id;
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'association_' || p_mode,
    jsonb_build_object('transaction_id', p_transaction_id, 'statut_precedent', t.statut, 'date_operation', t.date_operation,
                       'montant', t.montant, 'libelle', t.libelle, 'banque', t.banque,
                       'categorie_ticket', v_cat, 'categorie_appliquee', v_appliquee, 'categorie_transaction_avant', t.categorie));
  RETURN jsonb_build_object('associe', true, 'rejoue', false, 'transaction_id', p_transaction_id, 'mode', p_mode, 'categorie_appliquee', v_appliquee);
END $$;

CREATE OR REPLACE FUNCTION public.capture_justificatif_annuler_association(p_capture_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; t public.transactions_bancaires; v_tx uuid; v_statut text; v_retirer boolean;
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  v_tx := public.capture_justificatif_transaction_liee(c.justificatif_id);
  IF v_tx IS NULL THEN RETURN jsonb_build_object('annulee', false, 'raison', 'aucune_association'); END IF;
  SELECT * INTO t FROM public.transactions_bancaires WHERE id = v_tx FOR UPDATE;
  IF t.justificatif_id IS DISTINCT FROM c.justificatif_id THEN
    RETURN jsonb_build_object('annulee', false, 'raison', 'aucune_association'); END IF;
  v_statut := CASE
    WHEN t.statut <> 'justifie' THEN t.statut
    WHEN c.derniere_association ->> 'transaction_id' = v_tx::text THEN coalesce(c.derniere_association ->> 'statut_precedent', 'non_justifie')
    ELSE 'non_justifie' END;
  -- La catégorie posée par cette association est retirée seulement si elle n'a pas été changée depuis.
  v_retirer := c.derniere_association ->> 'transaction_id' = v_tx::text
    AND c.derniere_association ->> 'categorie_appliquee' IS NOT NULL
    AND t.categorie = c.derniere_association ->> 'categorie_appliquee';
  UPDATE public.transactions_bancaires
  SET justificatif_id = NULL, statut = v_statut,
      categorie = CASE WHEN v_retirer THEN c.derniere_association ->> 'categorie_transaction_avant' ELSE categorie END
  WHERE id = v_tx;
  UPDATE public.justificatifs SET statut = 'a_traiter' WHERE id = c.justificatif_id;
  UPDATE public.justificatif_captures
  SET transactions_ecartees = array_append(array_remove(transactions_ecartees, v_tx), v_tx), derniere_association = NULL, updated_at = now()
  WHERE id = p_capture_id;
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'association_annulee',
    jsonb_build_object('transaction_id', v_tx, 'statut_retabli', v_statut, 'categorie_retiree', coalesce(v_retirer, false), 'association', c.derniere_association));
  RETURN jsonb_build_object('annulee', true, 'transaction_id', v_tx, 'statut_retabli', v_statut);
END $$;

CREATE OR REPLACE FUNCTION public.capture_justificatifs_liste(p_limite integer DEFAULT 30, p_avant timestamptz DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  RETURN coalesce((
    SELECT jsonb_agg(x.ligne ORDER BY x.created_at DESC, x.id DESC) FROM (
      SELECT c.created_at, c.id,
        (to_jsonb(c) - 'ocr_brut' - 'operation_id')
        || jsonb_build_object(
          'transaction', (SELECT jsonb_build_object('id', t.id, 'date_operation', t.date_operation, 'libelle', t.libelle,
                                 'montant', t.montant, 'banque', t.banque, 'statut', t.statut, 'categorie', t.categorie)
                          FROM public.transactions_bancaires t WHERE t.id = public.capture_justificatif_transaction_liee(c.justificatif_id)),
          'nb_candidats', (SELECT count(*) FROM public.capture_justificatif_candidats_interne(c.id))) AS ligne
      FROM public.justificatif_captures c
      WHERE p_avant IS NULL OR c.created_at < p_avant
      ORDER BY c.created_at DESC, c.id DESC
      LIMIT least(greatest(coalesce(p_limite, 30), 1), 100)
    ) x), '[]'::jsonb);
END $$;

CREATE FUNCTION public.capture_justificatifs_relancer_interne() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v jsonb; v_examines int := 0; v_associes int := 0;
BEGIN
  FOR r IN
    SELECT c.id FROM public.justificatif_captures c
    WHERE c.analyse_statut = 'reussie' AND c.justificatif_id IS NOT NULL
      AND public.capture_justificatif_transaction_liee(c.justificatif_id) IS NULL
    ORDER BY c.created_at, c.id LIMIT 300
  LOOP
    v := public.capture_justificatif_rapprocher_interne(r.id);
    v_examines := v_examines + 1;
    IF v ->> 'resultat' = 'associe' THEN v_associes := v_associes + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('examines', v_examines, 'associes', v_associes);
END $$;

CREATE OR REPLACE FUNCTION public.capture_justificatifs_relancer() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  RETURN public.capture_justificatifs_relancer_interne();
END $$;

-- À chaque arrivée de transactions (import CSV/PDF, synchronisation manuelle ou horaire) : les tickets en attente
-- sont recherchés. Une erreur de cette recherche n'empêche jamais l'enregistrement des transactions.
CREATE FUNCTION public.capture_justificatifs_apres_import() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM public.justificatif_captures WHERE analyse_statut = 'reussie' AND justificatif_id IS NOT NULL) THEN
      PERFORM public.capture_justificatifs_relancer_interne();
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Recherche des justificatifs en attente ignorée : %', SQLERRM;
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_zz_capture_justificatifs_apres_import
  AFTER INSERT ON public.transactions_bancaires
  FOR EACH STATEMENT EXECUTE FUNCTION public.capture_justificatifs_apres_import();

REVOKE ALL ON FUNCTION public.capture_justificatif_categorie_valide(text), public.capture_justificatifs_relancer_interne(),
  public.capture_justificatifs_apres_import() FROM PUBLIC, anon, authenticated;

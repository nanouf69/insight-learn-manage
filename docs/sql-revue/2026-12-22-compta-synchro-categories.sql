-- Synchronisation des catégories entre le rapprochement bancaire et « Compte de résultat et bilan ».
-- Source unique : la catégorie portée par l'opération bancaire (transactions_bancaires.categorie). Un classement comptable
-- qui porte une catégorie l'écrit sur l'opération ; l'annuler rend la catégorie précédente ; changer la catégorie dans le
-- rapprochement remplace (annulation datée, jamais de suppression) le classement qui portait l'ancienne catégorie.
-- Additif et rejouable : aucune transaction, facture, justificatif ni lien de rapprochement n'est supprimé.

ALTER TABLE public.compta_classements
  ADD COLUMN IF NOT EXISTS categorie text,
  ADD COLUMN IF NOT EXISTS categorie_avant text,
  ADD COLUMN IF NOT EXISTS categorie_synchronisee boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS annulation_motif text;
COMMENT ON COLUMN public.compta_classements.categorie IS 'Catégorie du rapprochement choisie avec ce classement (écrite sur l''opération bancaire).';
COMMENT ON COLUMN public.compta_classements.categorie_avant IS 'Catégorie de l''opération avant ce classement : rendue à l''annulation si elle n''a pas changé depuis.';

-- Trois catégories du classement comptable rejoignent la liste unique du rapprochement (mêmes valeurs que l'écran, vérifié par test).
CREATE OR REPLACE FUNCTION public.capture_justificatif_categorie_valide(p text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p = ANY (ARRAY['recette_formation','cpf','remboursement_client','frais_examen_cma','carburant','repas','materiel','fournitures','telephonie','abonnement_logiciel','attente_facture_prestataire','prestations_service','dons','loyer','assurance','salaires_formateurs','salaire','transport','honoraires','expert_comptable','publicite','banque','impots','amendes_penalites','virement_interne','dividendes','electricite','entretien_locaux','entretien_vehicule','compte_courant_associe','frais_postaux','urssaf','retraite','inconnu','autre'])
$$;

-- Classement avec catégorie : même contrôle et même journal que compta_classer, puis la catégorie est posée sur l'opération.
-- Rejouable : un second envoi du même identifiant de décision ne réécrit rien.
CREATE OR REPLACE FUNCTION public.compta_classer_categorie(
  p_operation_id uuid, p_transaction_id uuid, p_lignes jsonb, p_date_rattachement date DEFAULT NULL,
  p_justificatif_id uuid DEFAULT NULL, p_note text DEFAULT NULL, p_regle_cle text DEFAULT NULL, p_categorie text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user uuid := public.compta_exiger_admin();
  v_id uuid; v_c public.compta_classements%ROWTYPE; v_avant text; v_cat text := nullif(btrim(p_categorie), '');
BEGIN
  IF v_cat IS NOT NULL AND NOT public.capture_justificatif_categorie_valide(v_cat) THEN
    RAISE EXCEPTION 'Catégorie inconnue du rapprochement bancaire : %.', v_cat USING ERRCODE = 'P0622';
  END IF;
  IF v_cat IS NOT NULL AND jsonb_typeof(p_lignes) = 'array' AND jsonb_array_length(p_lignes) <> 1 THEN
    RAISE EXCEPTION 'Une catégorie ne s''applique qu''à un classement sur un seul compte.' USING ERRCODE = 'P0622';
  END IF;
  v_id := public.compta_classer(p_operation_id, p_transaction_id, p_lignes, p_date_rattachement, p_justificatif_id, p_note, p_regle_cle);
  IF v_cat IS NULL THEN RETURN v_id; END IF;
  SELECT * INTO v_c FROM public.compta_classements WHERE id = v_id FOR UPDATE;
  IF v_c.annule_le IS NOT NULL OR v_c.categorie_synchronisee THEN RETURN v_id; END IF;
  SELECT categorie INTO v_avant FROM public.transactions_bancaires WHERE id = p_transaction_id FOR UPDATE;
  PERFORM set_config('compta.synchro_categorie', '1', true);
  UPDATE public.compta_classements SET categorie = v_cat, categorie_avant = v_avant, categorie_synchronisee = true WHERE id = v_id;
  UPDATE public.transactions_bancaires SET categorie = v_cat WHERE id = p_transaction_id AND categorie IS DISTINCT FROM v_cat;
  PERFORM set_config('compta.synchro_categorie', '', true);
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.compta_classer_categorie(uuid, uuid, jsonb, date, uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compta_classer_categorie(uuid, uuid, jsonb, date, uuid, text, text, text) TO authenticated, service_role;

-- Annulation d'un classement : l'opération retrouve sa catégorie précédente, seulement si elle n'a pas été changée depuis.
CREATE OR REPLACE FUNCTION public.compta_classement_apres_annulation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.annule_le IS NULL AND NEW.annule_le IS NOT NULL AND NEW.categorie_synchronisee
     AND coalesce(current_setting('compta.synchro_categorie', true), '') <> '1' THEN
    PERFORM set_config('compta.synchro_categorie', '1', true);
    UPDATE public.transactions_bancaires SET categorie = NEW.categorie_avant
      WHERE id = NEW.transaction_id AND categorie IS NOT DISTINCT FROM NEW.categorie AND categorie IS DISTINCT FROM NEW.categorie_avant;
    PERFORM set_config('compta.synchro_categorie', '', true);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_compta_classement_annulation_categorie ON public.compta_classements;
CREATE TRIGGER trg_compta_classement_annulation_categorie AFTER UPDATE OF annule_le ON public.compta_classements
  FOR EACH ROW EXECUTE FUNCTION public.compta_classement_apres_annulation();

-- Catégorie changée ou retirée dans le rapprochement par un administrateur : le classement qui portait l'ancienne catégorie
-- est annulé (daté, signé, motif), l'état suit alors la nouvelle catégorie. Un classement sans catégorie (compte choisi à la
-- main, règlement d'une facture fournisseur) n'est jamais touché : l'écart est signalé à l'écran. Sans administrateur
-- identifié (portail comptable, synchronisation), rien n'est annulé.
CREATE OR REPLACE FUNCTION public.compta_categorie_apres_rapprochement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF NEW.categorie IS NOT DISTINCT FROM OLD.categorie OR coalesce(current_setting('compta.synchro_categorie', true), '') = '1' THEN RETURN NULL; END IF;
  IF v_user IS NULL OR NOT public.has_role(v_user, 'admin'::public.app_role) THEN RETURN NULL; END IF;
  PERFORM set_config('compta.synchro_categorie', '1', true);
  UPDATE public.compta_classements
    SET annule_par = v_user, annule_le = now(),
        annulation_motif = format('Catégorie modifiée dans le rapprochement bancaire : « %s » → « %s »', coalesce(OLD.categorie, 'aucune'), coalesce(NEW.categorie, 'aucune'))
    WHERE transaction_id = NEW.id AND annule_le IS NULL AND categorie_synchronisee AND categorie IS DISTINCT FROM NEW.categorie;
  PERFORM set_config('compta.synchro_categorie', '', true);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_zz_compta_categorie_rapprochement ON public.transactions_bancaires;
CREATE TRIGGER trg_zz_compta_categorie_rapprochement AFTER UPDATE OF categorie ON public.transactions_bancaires
  FOR EACH ROW EXECUTE FUNCTION public.compta_categorie_apres_rapprochement();
REVOKE ALL ON FUNCTION public.compta_classement_apres_annulation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.compta_categorie_apres_rapprochement() FROM PUBLIC, anon, authenticated;

-- Reprise des classements déjà validés : la catégorie écrite dans leur note (« catégorie « x » ») devient la catégorie de
-- l'opération ; l'ancienne valeur est gardée dans categorie_avant. Rejouable : un classement déjà repris est ignoré.
DO $$
BEGIN
  PERFORM set_config('compta.synchro_categorie', '1', true);
  WITH cible AS (
    SELECT c.id, c.transaction_id, substring(c.note from 'catégorie « ([a-z_]+) »') AS cat, t.categorie AS avant
    FROM public.compta_classements c JOIN public.transactions_bancaires t ON t.id = c.transaction_id
    WHERE c.annule_le IS NULL AND NOT c.categorie_synchronisee AND jsonb_array_length(c.lignes) = 1
  ), repris AS (
    UPDATE public.compta_classements c SET categorie = x.cat, categorie_avant = x.avant, categorie_synchronisee = true
    FROM cible x WHERE c.id = x.id AND x.cat IS NOT NULL AND public.capture_justificatif_categorie_valide(x.cat)
    RETURNING c.transaction_id, c.categorie
  )
  UPDATE public.transactions_bancaires t SET categorie = r.categorie FROM repris r WHERE t.id = r.transaction_id AND t.categorie IS DISTINCT FROM r.categorie;
  PERFORM set_config('compta.synchro_categorie', '', true);
END $$;

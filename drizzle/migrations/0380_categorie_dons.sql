-- Catégorie « Dons » du rapprochement bancaire : ajoutée aux catégories reconnues par la capture des justificatifs
-- (mêmes valeurs que l'écran, vérifié par test). Aucune transaction ni catégorie existante n'est modifiée.
CREATE OR REPLACE FUNCTION public.capture_justificatif_categorie_valide(p text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p = ANY (ARRAY['recette_formation','cpf','frais_examen_cma','carburant','repas','materiel','fournitures','telephonie','abonnement_logiciel','attente_facture_prestataire','prestations_service','dons','loyer','assurance','salaires_formateurs','salaire','transport','honoraires','publicite','banque','impots','virement_interne','dividendes','electricite','entretien_locaux','entretien_vehicule','compte_courant_associe','frais_postaux','urssaf','retraite','inconnu','autre'])
$$;

-- Rapprochement manuel virement reçu → facture (Vue d'ensemble, « Virements reçus sans facture associée »).
-- Additif uniquement : aucune facture, transaction, justificatif ni paiement n'est modifié.
CREATE TABLE public.virements_factures_rapprochements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  transaction_id uuid NOT NULL,
  facture_id uuid NOT NULL,
  facture_numero text,
  note text,
  cree_par uuid NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  annule_par uuid,
  annule_le timestamptz,
  CONSTRAINT virements_factures_annulation_complete CHECK ((annule_le IS NULL) = (annule_par IS NULL))
);
CREATE UNIQUE INDEX virements_factures_un_actif_par_virement ON public.virements_factures_rapprochements (transaction_id) WHERE annule_le IS NULL;
CREATE INDEX virements_factures_facture_idx ON public.virements_factures_rapprochements (facture_id);
GRANT SELECT ON public.virements_factures_rapprochements TO authenticated;
GRANT ALL ON public.virements_factures_rapprochements TO service_role;
ALTER TABLE public.virements_factures_rapprochements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les rapprochements manuels de virements" ON public.virements_factures_rapprochements
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE FUNCTION public.virement_facture_rapprocher(p_transaction_id uuid, p_facture_id uuid, p_operation_id uuid, p_note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_id uuid;
  v_t public.transactions_bancaires%ROWTYPE;
  v_f public.factures%ROWTYPE;
  v_existant public.virements_factures_rapprochements%ROWTYPE;
BEGIN
  IF v_user IS NULL OR NOT public.has_role(v_user, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Rapprochement réservé aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  IF p_transaction_id IS NULL OR p_facture_id IS NULL OR p_operation_id IS NULL THEN
    RAISE EXCEPTION 'Virement, facture et identifiant d''opération obligatoires.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_existant FROM public.virements_factures_rapprochements WHERE operation_id = p_operation_id;
  IF FOUND THEN
    IF v_existant.transaction_id = p_transaction_id AND v_existant.facture_id = p_facture_id THEN RETURN v_existant.id; END IF;
    RAISE EXCEPTION 'Identifiant d''opération déjà utilisé pour un autre rapprochement.' USING ERRCODE = 'P0612';
  END IF;
  SELECT * INTO v_t FROM public.transactions_bancaires WHERE id = p_transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Virement introuvable.' USING ERRCODE = 'P0612'; END IF;
  IF v_t.montant IS NULL OR v_t.montant <= 0 THEN RAISE EXCEPTION 'Seul un virement reçu peut être rapproché.' USING ERRCODE = 'P0612'; END IF;
  SELECT * INTO v_f FROM public.factures WHERE id = p_facture_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Facture introuvable.' USING ERRCODE = 'P0612'; END IF;
  IF v_f.statut IN ('brouillon', 'annulee') THEN RAISE EXCEPTION 'Une facture brouillon ou annulée ne peut pas être rapprochée.' USING ERRCODE = 'P0612'; END IF;
  -- Un même virement importé plusieurs fois (même banque, date, montant et libellé) ne se rapproche qu'une fois.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'virement_facture|' || coalesce(v_t.banque, '') || '|' || v_t.date_operation || '|' || v_t.montant || '|' || coalesce(v_t.libelle, ''), 0));
  IF EXISTS (
    SELECT 1 FROM public.virements_factures_rapprochements r JOIN public.transactions_bancaires t ON t.id = r.transaction_id
    WHERE r.annule_le IS NULL AND t.date_operation = v_t.date_operation AND t.montant = v_t.montant
      AND coalesce(t.banque, '') = coalesce(v_t.banque, '') AND coalesce(t.libelle, '') = coalesce(v_t.libelle, '')
  ) THEN
    RAISE EXCEPTION 'Ce virement est déjà rapproché à une facture.' USING ERRCODE = 'P0612';
  END IF;
  IF EXISTS (SELECT 1 FROM public.justificatifs j WHERE j.id = v_t.justificatif_id AND j.facture_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Ce virement est déjà rattaché à une facture par un justificatif.' USING ERRCODE = 'P0612';
  END IF;
  INSERT INTO public.virements_factures_rapprochements (operation_id, transaction_id, facture_id, facture_numero, note, cree_par)
  VALUES (p_operation_id, p_transaction_id, p_facture_id, v_f.numero, nullif(btrim(left(coalesce(p_note, ''), 500)), ''), v_user)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE FUNCTION public.virement_facture_annuler(p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid(); v_n integer;
BEGIN
  IF v_user IS NULL OR NOT public.has_role(v_user, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Rapprochement réservé aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.virements_factures_rapprochements SET annule_le = now(), annule_par = v_user WHERE id = p_id AND annule_le IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n = 1;
END $$;

REVOKE ALL ON FUNCTION public.virement_facture_rapprocher(uuid, uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.virement_facture_annuler(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.virement_facture_rapprocher(uuid, uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.virement_facture_annuler(uuid) TO authenticated, service_role;

-- Désacquitter une facture : retire ses paiements enregistrés et la remet « non payée ».
-- Les paiements retirés sont d'abord copiés dans le journal d'audit (rien ne disparaît sans trace).
CREATE OR REPLACE FUNCTION public.desacquitter_facture(p_facture_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_f record; v_paiements jsonb; v_n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  SELECT id, apprenant_id, numero, statut, date_paiement INTO v_f FROM public.factures WHERE id = p_facture_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0640', MESSAGE = 'Facture introuvable.';
  END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.date_paiement, p.id), '[]'::jsonb), count(*)
    INTO v_paiements, v_n FROM public.facture_paiements p WHERE p.facture_id = p_facture_id;
  IF v_n = 0 AND v_f.statut IS DISTINCT FROM 'payee' THEN
    RETURN jsonb_build_object('etat', 'deja_non_payee', 'paiements_retires', 0);
  END IF;
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('facture.desacquittement', 'factures', p_facture_id::text, v_f.apprenant_id, auth.uid(),
          jsonb_build_object('numero', v_f.numero, 'statut', v_f.statut, 'date_paiement', v_f.date_paiement, 'paiements', v_paiements),
          jsonb_build_object('statut', 'en_attente', 'paiements', '[]'::jsonb), 'desacquitter_facture');
  DELETE FROM public.facture_paiements WHERE facture_id = p_facture_id;
  UPDATE public.factures SET statut = 'en_attente', date_paiement = NULL WHERE id = p_facture_id;
  RETURN jsonb_build_object('etat', 'desacquittee', 'paiements_retires', v_n);
END $$;
REVOKE ALL ON FUNCTION public.desacquitter_facture(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.desacquitter_facture(uuid) TO authenticated, service_role;
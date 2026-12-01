CREATE TABLE public.emargement_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emargement_id uuid NOT NULL REFERENCES public.emargements_fc(id),
  apprenant_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('refus','annulation_refus')),
  raison text NOT NULL CHECK (length(trim(raison)) >= 3),
  admin_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.emargement_decisions TO authenticated;
GRANT ALL ON public.emargement_decisions TO service_role;
ALTER TABLE public.emargement_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent decisions emargement" ON public.emargement_decisions FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX emargement_decisions_emarg_idx ON public.emargement_decisions(emargement_id, created_at);

CREATE OR REPLACE FUNCTION public.emargement_decisions_append_only() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Journal des décisions de signature : modification interdite' USING ERRCODE='P0542'; END $$;
CREATE TRIGGER trg_emargement_decisions_append_only BEFORE UPDATE OR DELETE ON public.emargement_decisions FOR EACH ROW EXECUTE FUNCTION public.emargement_decisions_append_only();

CREATE OR REPLACE FUNCTION public.emargement_refuser(p_emargement_id uuid, p_raison text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.emargements_fc; r text := trim(coalesce(p_raison,''));
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE='42501'; END IF;
  IF length(r) < 3 THEN RAISE EXCEPTION 'Raison du refus obligatoire' USING ERRCODE='P0543'; END IF;
  SELECT * INTO e FROM public.emargements_fc WHERE id=p_emargement_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Signature introuvable' USING ERRCODE='P0544'; END IF;
  IF coalesce(e.masque,false) THEN RAISE EXCEPTION 'Signature déjà refusée ou masquée' USING ERRCODE='P0545'; END IF;
  INSERT INTO public.emargement_decisions(emargement_id,apprenant_id,decision,raison,admin_id) VALUES (e.id,e.apprenant_id,'refus',r,auth.uid());
  UPDATE public.emargements_fc SET masque=true, masque_motif='Refusée : '||r, masque_at=now() WHERE id=e.id;
  RETURN jsonb_build_object('ok',true,'emargement_id',e.id);
END $$;

CREATE OR REPLACE FUNCTION public.emargement_annuler_refus(p_emargement_id uuid, p_raison text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.emargements_fc; d text; r text := trim(coalesce(p_raison,''));
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE='42501'; END IF;
  IF length(r) < 3 THEN RAISE EXCEPTION 'Raison de l''annulation obligatoire' USING ERRCODE='P0543'; END IF;
  SELECT * INTO e FROM public.emargements_fc WHERE id=p_emargement_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Signature introuvable' USING ERRCODE='P0544'; END IF;
  SELECT decision INTO d FROM public.emargement_decisions WHERE emargement_id=e.id ORDER BY created_at DESC, id DESC LIMIT 1;
  IF d IS DISTINCT FROM 'refus' OR NOT coalesce(e.masque,false) THEN RAISE EXCEPTION 'Cette signature n''est pas refusée par un administrateur' USING ERRCODE='P0546'; END IF;
  INSERT INTO public.emargement_decisions(emargement_id,apprenant_id,decision,raison,admin_id) VALUES (e.id,e.apprenant_id,'annulation_refus',r,auth.uid());
  UPDATE public.emargements_fc SET masque=false, masque_motif=NULL, masque_at=NULL WHERE id=e.id;
  RETURN jsonb_build_object('ok',true,'emargement_id',e.id);
END $$;
REVOKE EXECUTE ON FUNCTION public.emargement_refuser(uuid,text), public.emargement_annuler_refus(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.emargement_refuser(uuid,text), public.emargement_annuler_refus(uuid,text) TO authenticated;
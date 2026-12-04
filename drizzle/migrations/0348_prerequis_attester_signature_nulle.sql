CREATE OR REPLACE FUNCTION public.prerequis_attester_signature(p_doc uuid, p_signature text, p_largeur int, p_hauteur int)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record;
BEGIN
  IF p_signature IS NULL THEN RETURN false; END IF;
  SELECT * INTO d FROM public.apprenant_documents_completes WHERE id = p_doc;
  IF d.id IS NULL OR public.signature_document_extraite(d.donnees) IS DISTINCT FROM p_signature THEN RETURN false; END IF;
  INSERT INTO public.prerequis_signatures_verifiees(document_id, apprenant_id, type_document, empreinte, largeur, hauteur)
  VALUES (p_doc, d.apprenant_id, d.type_document, public.signature_empreinte(p_signature), p_largeur, p_hauteur)
  ON CONFLICT (document_id, empreinte) DO NOTHING;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_attester_signature(uuid, text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prerequis_attester_signature(uuid, text, int, int) TO service_role;
-- Additive guard, rental documents only. No row changes, no policy changes, no bucket changes.
CREATE FUNCTION public.location_document_pdf_immuable()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.modele_code = 'contrat_location' AND OLD.texte_fige IS NOT NULL
    AND (NEW.file_path IS DISTINCT FROM OLD.file_path OR NEW.champs IS DISTINCT FROM OLD.champs) THEN
    RAISE EXCEPTION 'PDF du contrat de location figé : modification interdite' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_location_document_pdf_immuable
BEFORE UPDATE ON public.documents_a_signer
FOR EACH ROW EXECUTE FUNCTION public.location_document_pdf_immuable();
COMMENT ON FUNCTION public.location_document_pdf_immuable() IS 'Additive rental-only PDF path/zone guard, no changes to historical documents or other models';

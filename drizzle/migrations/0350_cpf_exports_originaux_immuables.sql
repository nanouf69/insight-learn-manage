CREATE FUNCTION public.cpf_exports_originaux_immuables() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 RAISE EXCEPTION USING ERRCODE = 'P0577', MESSAGE = 'Les exports CPF originaux sont conservés : modification et suppression refusées.';
END;
$$;
REVOKE ALL ON FUNCTION public.cpf_exports_originaux_immuables() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_cpf_exports_originaux_immuables BEFORE UPDATE OR DELETE ON public.cpf_exports FOR EACH ROW EXECUTE FUNCTION public.cpf_exports_originaux_immuables();
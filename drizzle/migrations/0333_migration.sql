ALTER TABLE public.qualiopi_notes_audit DROP CONSTRAINT IF EXISTS qualiopi_notes_audit_indicateur_check;
ALTER TABLE public.qualiopi_notes_audit ADD CONSTRAINT qualiopi_notes_audit_indicateur_check CHECK (indicateur >= 0 AND indicateur <= 32);
COMMENT ON COLUMN public.qualiopi_notes_audit.indicateur IS '0 = notes générales du prochain audit, 1-32 = indicateur';
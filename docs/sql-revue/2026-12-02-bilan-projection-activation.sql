
INSERT INTO public.quiz_instantane_exercices(module_id, exercice_id, actif, motif)
SELECT c.module_bilan, c.exercice_id, true, 'Bilan projeté serveur : parité exacte IDs/ordre/corrigés avec l''écran et les remises depuis le 06/11 (02/12/2026)'
  FROM public.bilan_projection_sources c
 WHERE NOT EXISTS (SELECT 1 FROM public.quiz_instantane_exercices qe WHERE qe.module_id = c.module_bilan AND qe.exercice_id = c.exercice_id);

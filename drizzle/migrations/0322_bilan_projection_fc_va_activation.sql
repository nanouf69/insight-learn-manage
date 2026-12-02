INSERT INTO public.quiz_instantane_exercices(module_id, exercice_id, actif, motif)
SELECT c.module_bilan, c.exercice_id, true, 'Bilan VA/FC : historique du Bilan affiché (parent 4/9 pour FC), parité exacte IDs/ordre/corrigés avec l''écran et les remises depuis le 09/11 (02/12/2026)'
  FROM public.bilan_projection_sources c
 WHERE c.historique_module IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.quiz_instantane_exercices qe WHERE qe.module_id = c.module_bilan AND qe.exercice_id = c.exercice_id);
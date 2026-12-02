INSERT INTO public.quiz_instantane_exercices(module_id, exercice_id, actif, motif)
SELECT 82, 104, true, 'Bilan FC TAXI Développement commercial : référence versionnée du code (66 questions), parité exacte IDs/ordre/énoncés/choix/corrigés avec l''écran (02/12/2026)'
 WHERE (SELECT count(*) FROM public.bilan_code_reference_questions WHERE module_id = 82 AND exercice_id = 104) = 66
   AND NOT EXISTS (SELECT 1 FROM public.quiz_instantane_exercices WHERE module_id = 82 AND exercice_id = 104);
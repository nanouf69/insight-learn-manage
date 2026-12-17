-- Accès aux notifications de modules et aux fichiers de cours : même garde serveur que la lecture des cours
-- (module_editor_state) : administrateur, ou compte relié à un dossier apprenant non supprimé.
-- Aucune donnée, aucun fichier, aucune règle d'écriture n'est modifié ; seules trois règles de lecture sont resserrées.
ALTER POLICY "Authenticated can view module_change_notifications" ON public.module_change_notifications
  TO authenticated
  USING ((SELECT public.prerequis_cours_autorise_utilisateur()));
ALTER POLICY "Authenticated can view module_change_notifications" ON public.module_change_notifications
  RENAME TO "Admins et élèves inscrits lisent les notifications de modules";

-- storage.objects : remplacement dans la même transaction (les règles de stockage ne se modifient pas en place).
DROP POLICY IF EXISTS "Utilisateurs connectés peuvent lire les fichiers de cours" ON storage.objects;
CREATE POLICY "Admins et élèves inscrits lisent les fichiers de cours" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'cours-fichiers'
    AND (storage.foldername(name))[1] = ANY (ARRAY['cours-images'::text, 'cours-pdfs'::text, 'vtc'::text])
    AND (SELECT public.prerequis_cours_autorise_utilisateur())
  );

DROP POLICY IF EXISTS "Authenticated peuvent voir images questions" ON storage.objects;
CREATE POLICY "Admins et élèves inscrits voient les images de questions" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'cours-fichiers'
    AND (storage.foldername(name))[1] = 'question-images'::text
    AND (SELECT public.prerequis_cours_autorise_utilisateur())
  );

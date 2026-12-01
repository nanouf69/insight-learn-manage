CREATE POLICY "Eleve lit sa propre photo identite"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'documents-inscription'
  AND EXISTS (
    SELECT 1 FROM public.documents_inscription d
    JOIN public.apprenants a ON a.id = d.apprenant_id
    WHERE a.auth_user_id = auth.uid()
      AND d.type_document = 'photo_identite'
      AND (d.url = storage.objects.name OR d.url LIKE '%/documents-inscription/' || storage.objects.name || '%')
  )
);
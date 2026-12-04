import { useRef, useState } from 'react';
import { Upload, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { erreurVideoMp4 } from './courseVideo';

export default function CourseVideoUpload({ courseId, onUploaded }: {
  courseId: number; onUploaded: (id: number, fichier: { nom: string; url: string }) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const verrou = useRef(false);
  const [envoi, setEnvoi] = useState(false);
  const importer = async (file?: File) => {
    if (!file || verrou.current) return;
    verrou.current = true; setEnvoi(true);
    try {
      const erreur = await erreurVideoMp4(file);
      if (erreur) throw new Error(erreur);
      const path = `vtc/videos/cours-${courseId}/${crypto.randomUUID()}.mp4`;
      const storage = supabase.storage.from('cours-fichiers');
      const { error } = await storage.upload(path, file, { upsert: false, contentType: 'video/mp4' });
      if (error) throw error;
      // Persist the stable object locator, never an expiring signed URL.
      const { data } = storage.getPublicUrl(path);
      onUploaded(courseId, { nom: file.name, url: data.publicUrl });
      toast.success('Vidéo ajoutée au cours — enregistrement du module en attente.');
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? 'Impossible de déposer cette vidéo.');
    } finally {
      verrou.current = false; setEnvoi(false);
      if (input.current) input.current.value = '';
    }
  };
  return <>
    <input ref={input} type="file" accept=".mp4,video/mp4" className="hidden" aria-label="Choisir une vidéo MP4"
      onChange={e => { void importer(e.target.files?.[0]); }} />
    <Button variant="outline" size="sm" className="gap-1.5" disabled={envoi}
      title="MP4 · 50 Mo maximum" onClick={() => input.current?.click()}>
      {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
      {envoi ? 'Dépôt de la vidéo…' : 'Ajouter une vidéo MP4'}
    </Button>
  </>;
}
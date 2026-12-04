import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CourseVideoUpload from '@/components/cours-en-ligne/CourseVideoUpload';
import CourseVideoPlayer from '@/components/cours-en-ligne/CourseVideoPlayer';
const h = vi.hoisted(() => ({ upload: vi.fn(), rpc: vi.fn(), error: vi.fn(), success: vi.fn(), valide: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc, storage: { from: () => ({ upload: h.upload, getPublicUrl: (path: string) => ({data:{publicUrl:`https://example.test/storage/v1/object/public/cours-fichiers/${path}`}}) }) } } }));
vi.mock('sonner', () => ({ toast: {error:h.error,success:h.success} }));
vi.mock('@/components/cours-en-ligne/courseVideo', () => ({ erreurVideoMp4: h.valide }));
beforeEach(() => { vi.clearAllMocks(); h.upload.mockResolvedValue({error:null}); h.valide.mockResolvedValue(null); });
afterEach(cleanup);
it('dépose un nouvel objet MP4 sans écraser et transmet le même identifiant de cours', async () => {
  const cb=vi.fn(); render(<CourseVideoUpload courseId={201} onUploaded={cb} />);
  const f=new File(['fictif'], 'cours.mp4', {type:'video/mp4'});
  fireEvent.change(screen.getByLabelText('Choisir une vidéo MP4'),{target:{files:[f]}});
  await waitFor(() => expect(cb).toHaveBeenCalledTimes(1));
  expect(h.upload).toHaveBeenCalledWith(expect.stringMatching(/^vtc\/videos\/cours-201\/.+\.mp4$/),f,{upsert:false,contentType:'video/mp4'});
  expect(cb).toHaveBeenCalledWith(201,{nom:'cours.mp4',url:expect.stringMatching(/\/vtc\/videos\/cours-201\/.+\.mp4$/)});
});
it('ne modifie pas le cours si le fichier est refusé', async () => {
  h.valide.mockResolvedValue('Format refusé'); const cb=vi.fn(); render(<CourseVideoUpload courseId={201} onUploaded={cb} />);
  fireEvent.change(screen.getByLabelText('Choisir une vidéo MP4'),{target:{files:[new File(['faux'],'cours.mp4')]}});
  await waitFor(() => expect(h.error).toHaveBeenCalled());
  expect(h.upload).not.toHaveBeenCalled(); expect(cb).not.toHaveBeenCalled();
});
it('un refus de stockage ne crée aucun support dans le cours', async () => {
  h.upload.mockResolvedValue({error:{message:'Accès refusé'}}); const cb=vi.fn(); render(<CourseVideoUpload courseId={201} onUploaded={cb} />);
  fireEvent.change(screen.getByLabelText('Choisir une vidéo MP4'),{target:{files:[new File(['faux'],'cours.mp4')]}});
  await waitFor(() => expect(h.error).toHaveBeenCalledWith('Accès refusé'));
  expect(cb).not.toHaveBeenCalled(); expect(h.success).not.toHaveBeenCalled();
});
it('lire, avancer et finir une vidéo n’envoie aucune preuve de progression', () => {
  const {container}=render(<CourseVideoPlayer url="https://example.test/cours.mp4" nom="Cours" secureMode />);
  const video=container.querySelector('video');
  if (!video) throw new Error('Vidéo absente');
  fireEvent.play(video); fireEvent.timeUpdate(video); fireEvent.ended(video);
  expect(h.upload).not.toHaveBeenCalled();
  expect(h.rpc).not.toHaveBeenCalled();
  expect(video.getAttribute('controlsList')).toBe('nodownload');
});
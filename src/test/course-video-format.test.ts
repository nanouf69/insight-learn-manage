// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { COURSE_VIDEO_MAX_BYTES, erreurVideoMp4, estVideoMp4 } from '@/components/cours-en-ligne/courseVideo';
const header = new Uint8Array([0,0,0,20,102,116,121,112,105,115,111,109]);
const file = (name = 'cours.mp4', type = 'video/mp4') => new File([header], name, { type });
describe('MP4 : support de cours distinct des documents administratifs', () => {
  it('accepte MP4 et extension majuscule', async () => expect(await erreurVideoMp4(file('cours.MP4'))).toBeNull());
  it('accepte un MIME absent si le conteneur MP4 est reconnu', async () => expect(await erreurVideoMp4(file('cours.mp4', ''))).toBeNull());
  it('refuse un fichier renommé dont le conteneur n’est pas MP4', async () => expect(await erreurVideoMp4(new File(['texte faux'], 'cours.mp4', { type: 'video/mp4' }))).not.toBeNull());
  it('refuse MOV même s’il porte un conteneur similaire', async () => expect(await erreurVideoMp4(file('cours.mov', 'video/quicktime'))).not.toBeNull());
  it('refuse un fichier vide', async () => expect(await erreurVideoMp4(new File([], 'cours.mp4', { type: 'video/mp4' }))).not.toBeNull());
  it('autorise exactement 50 Mio, refuse un octet de plus', async () => {
    expect(COURSE_VIDEO_MAX_BYTES).toBe(52428800);
    const atLimit = { name:'cours.mp4', type:'video/mp4', size:52428800, slice:() => new Blob([header]) } as File;
    expect(await erreurVideoMp4(atLimit)).toBeNull();
    expect(await erreurVideoMp4({ ...atLimit, size:52428801 } as File)).not.toBeNull();
  });
  it('reconnaît une URL privée signée sans classer PDF/PPT comme vidéo', () => {
    expect(estVideoMp4('Vidéo', 'https://example.test/cours.MP4?token=x')).toBe(true);
    expect(estVideoMp4('cours.pdf')).toBe(false);
    expect(estVideoMp4('cours.pptx')).toBe(false);
  });
});
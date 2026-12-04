/** Dedicated media rule; document/signature upload limits stay separate. */
export const COURSE_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const estVideoMp4 = (nom: string, url = '') => /\.mp4(?:[?#].*)?$/i.test(nom) || /\.mp4(?:[?#].*)?$/i.test(url);

export async function erreurVideoMp4(file: File): Promise<string | null> {
  if (!/\.mp4$/i.test(file.name) || (file.type && !['video/mp4', 'application/octet-stream'].includes(file.type))) {
    return 'Choisissez une vidéo au format MP4.';
  }
  if (file.size === 0) return 'Cette vidéo est vide.';
  if (file.size > COURSE_VIDEO_MAX_BYTES) return 'La vidéo dépasse 50 Mo.';
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (bytes.length < 12 || String.fromCharCode(...bytes.slice(4, 8)) !== 'ftyp') {
    return 'Le fichier ne contient pas une vidéo MP4 reconnue.';
  }
  return null;
}
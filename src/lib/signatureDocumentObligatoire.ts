export const DOCUMENTS_SIGNATURE_OBLIGATOIRE = new Set([
  'analyse-besoin', 'projet-professionnel', 'test-competences', 'evaluation-acquis',
  'cgv-acceptation', 'cgv-ri-acceptation', 'dossier-bienvenue',
]);
export const MESSAGE_SIGNATURE_OBLIGATOIRE = 'Veuillez dessiner votre signature sur ce document avant de le valider.';

export function signaturePropreDocument(donnees: Record<string, unknown>): string | null {
  for (const key of ['signature', '_signature_image', 'signature_apprenant', 'signatureDataUrl', 'signature_data_url', 'onboarding_signature']) {
    const value = donnees[key];
    if (typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)) return value;
  }
  return null;
}

export function pixelsSignatureVisibles(pixels: Uint8ClampedArray): boolean {
  let traces = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] > 20 && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 220 && ++traces >= 12) return true;
  }
  return false;
}

export async function signatureDocumentValide(type: string, donnees: Record<string, unknown>, final = true): Promise<boolean> {
  if (!final || !DOCUMENTS_SIGNATURE_OBLIGATOIRE.has(type)) return true;
  const source = signaturePropreDocument(donnees);
  if (!source) return false;
  return new Promise(resolve => {
    const image = new Image();
    const timer = setTimeout(() => resolve(false), 5000);
    image.onerror = () => { clearTimeout(timer); resolve(false); };
    image.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(image.naturalWidth, 1000);
        canvas.height = Math.min(image.naturalHeight, 500);
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) { resolve(false); return; }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(pixelsSignatureVisibles(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
      } catch { resolve(false); }
    };
    image.src = source;
  });
}
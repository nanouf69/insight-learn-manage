import { describe, expect, it } from 'vitest';
import { DOCUMENTS_SIGNATURE_OBLIGATOIRE, pixelsSignatureVisibles, signatureDocumentValide, signaturePropreDocument } from '@/lib/signatureDocumentObligatoire';

describe('Signature propre obligatoire avant validation', () => {
  it.each(['analyse-besoin', 'projet-professionnel', 'test-competences', 'evaluation-acquis', 'cgv-acceptation', 'cgv-ri-acceptation', 'dossier-bienvenue'])('refuse %s sans image propre', async type => {
    expect(DOCUMENTS_SIGNATURE_OBLIGATOIRE.has(type)).toBe(true);
    expect(await signatureDocumentValide(type, { signatureNom: 'Élève fictif', signatureAdmin: true })).toBe(false);
  });
  it('ne prend jamais la signature du centre comme signature élève', () => {
    expect(signaturePropreDocument({ signatureResponsable: 'data:image/png;base64,YQ==' })).toBeNull();
  });
  it('autorise les brouillons sans signature et ne bloque pas les questionnaires de satisfaction', async () => {
    expect(await signatureDocumentValide('projet-professionnel', {}, false)).toBe(true);
    expect(await signatureDocumentValide('satisfaction', {})).toBe(true);
  });
  it('refuse un canevas transparent ou blanc même avec de nombreux pixels', () => {
    expect(pixelsSignatureVisibles(new Uint8ClampedArray(400))).toBe(false);
    expect(pixelsSignatureVisibles(new Uint8ClampedArray(400).fill(255))).toBe(false);
  });
  it('accepte un vrai tracé visible et refuse un simple pixel', () => {
    const pixels = new Uint8ClampedArray(100);
    pixels[3] = 255;
    expect(pixelsSignatureVisibles(pixels)).toBe(false);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    expect(pixelsSignatureVisibles(pixels)).toBe(true);
  });
});
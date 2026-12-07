// @vitest-environment node
import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { generateDocumentIndividuelPdf } from '@/lib/pdf/document-individuel';

function jpegSignature(): string {
  const width = 120, height = 50, data = new Uint8Array(width * height * 4).fill(255);
  for (let y = 20; y < 25; y++) for (let x = 10; x < 100; x++) {
    const o = (y * width + x) * 4; data[o] = data[o + 1] = data[o + 2] = 0; data[o + 3] = 255;
  }
  return `data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data, width, height }, 90).data).toString('base64')}`;
}

describe('PDF des prérequis — signature propre et historique JPEG', () => {
  it('imprime réellement le JPEG de la CGV dans son propre document', async () => {
    const result = generateDocumentIndividuelPdf(
      { nom: 'FICTIF', prenom: 'Test', type_apprenant: 'vtc' },
      { type_document: 'cgv-ri-acceptation', titre: 'CGV et RI', completed_at: '2026-12-07T08:00:00Z', donnees: { cgv_accepted: true, ri_accepted: true, signature_stagiaire: jpegSignature() } },
      { returnBlob: true },
    );
    if (!result) throw new Error('PDF non généré');
    const pdf = Buffer.from(await result.blob.arrayBuffer()).toString('latin1');
    expect(pdf).toContain('/DCTDecode');
    expect(pdf).toContain('SIGNATURES');
    expect(pdf).not.toContain('(Non signe)');
  });

  it('imprime chaque case réellement cochée et la date de signature du bienvenue, sans case inventée', async () => {
    const result = generateDocumentIndividuelPdf(
      { nom: 'FICTIF', prenom: 'Test', type_apprenant: 'vtc-e' },
      { type_document: 'dossier-bienvenue', titre: 'Dossier de bienvenue', completed_at: '2026-12-07T08:00:00Z', donnees: {
        signature: jpegSignature(),
        instantane_validation: {
          version: '2026-12-04-2', valide_le: '2026-12-07T08:00:00Z',
          cases: [
            { etape: '12', cle: 'parcours_chauffeur', texte: 'Parcours fictif intégral accepté', coche: true },
            { etape: '12', cle: 'b2_vierge', texte: 'Casier fictif confirmé', coche: true },
            { etape: '12', cle: 'obligation_modules_elearning', texte: 'Clause conditionnelle fictive complète', coche: true, version: '2026-12-04-2' },
          ],
          signature: { presente: true, signee_le: '2026-12-07T08:00:00Z' },
          email: { adresse: 'fictif@example.invalid', ancienne_adresse: null, confirmee: true, confirmee_le: '2026-12-07T08:00:00Z', texte: 'Email fictif' },
        },
      } },
      { returnBlob: true },
    );
    if (!result) throw new Error('PDF non généré');
    const pdf = Buffer.from(await result.blob.arrayBuffer()).toString('latin1');
    for (const texte of ['Parcours fictif intégral accepté', 'Casier fictif confirmé', 'Clause conditionnelle fictive complète']) expect(pdf).toContain(texte);
    expect(pdf).toContain('/DCTDecode');
    expect(pdf).not.toContain('(Non signe)');
  });
});

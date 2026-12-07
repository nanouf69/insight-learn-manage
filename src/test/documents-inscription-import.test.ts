import { describe, expect, it } from 'vitest';
import {
  IMPORT_DOCUMENT_MAX_BYTES,
  appliquerDispenseRectoVerso,
  choisirDocumentPrincipal,
  empreinteSha256,
  nomFichierImportMultiple,
  proposerCategorieDocument,
  validerDocumentImport,
} from '@/lib/documentsInscriptionImport';

describe('import multiple des documents d’inscription', () => {
  it('propose seulement les catégories fiables à partir du nom', () => {
    expect(proposerCategorieDocument('CNI-recto.jpg')).toBe('piece_identite_recto');
    expect(proposerCategorieDocument('passeport-verso.png')).toBe('piece_identite_verso');
    expect(proposerCategorieDocument('permis.pdf')).toBe('permis_conduire');
    expect(proposerCategorieDocument('justificatif-domicile.pdf')).toBe('justificatif_domicile');
    expect(proposerCategorieDocument('photo-identite.jpg')).toBe('photo_identite');
    expect(proposerCategorieDocument('signature.jpg')).toBe('signature');
  });

  it('ne devine pas une catégorie générique ou ambiguë', () => {
    expect(proposerCategorieDocument('document.pdf')).toBeNull();
    expect(proposerCategorieDocument('justificatif.pdf')).toBeNull();
    expect(proposerCategorieDocument('permis-domicile.pdf')).toBeNull();
    expect(proposerCategorieDocument('recto-verso.jpg')).toBeNull();
  });

  it('respecte les formats et la limite de 10 Mo, avec image seule pour la photo', () => {
    expect(validerDocumentImport({ name: 'piece.pdf', size: IMPORT_DOCUMENT_MAX_BYTES, type: 'application/pdf' })).toBeNull();
    expect(validerDocumentImport({ name: 'trop.pdf', size: IMPORT_DOCUMENT_MAX_BYTES + 1, type: 'application/pdf' })).toContain('10 Mo');
    expect(validerDocumentImport({ name: 'virus.exe', size: 10, type: 'application/octet-stream' })).toContain('Format non accepté');
    expect(validerDocumentImport({ name: 'photo.pdf', size: 10, type: 'application/pdf' }, 'photo_identite')).toContain('image');
    expect(validerDocumentImport({ name: 'photo.webp', size: 10, type: 'image/webp' }, 'photo_identite')).toBeNull();
  });

  it('construit une clé stable par contenu et catégorie, sans écraser une autre catégorie', async () => {
    const hash = await empreinteSha256(new Blob(['contenu fictif']));
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(nomFichierImportMultiple('permis_conduire', hash, 'Permis.JPG')).toBe(`multi_permis_conduire_${hash}.jpg`);
    expect(nomFichierImportMultiple('justificatif_domicile', hash, 'Permis.JPG')).not.toBe(nomFichierImportMultiple('permis_conduire', hash, 'Permis.JPG'));
  });

  it('fait primer une pièce valide récente sur un ancien refus sans supprimer les versions', () => {
    const ancien = { id: 'refus', statut: 'rejected', created_at: '2026-01-01' };
    const recent = { id: 'valide', statut: 'valid', created_at: '2026-01-02' };
    expect(choisirDocumentPrincipal([ancien, recent])?.id).toBe('valide');
    expect(choisirDocumentPrincipal([recent, ancien])?.id).toBe('valide');
  });

  it('dispense recto et verso seulement si la pièce d’identité complète est valide', () => {
    const base = (statut: string, uploaded: boolean) => [
      { id: 'piece_identite', required: true, uploaded, status: statut },
      { id: 'piece_identite_recto', required: true, uploaded: false, status: 'pending' },
      { id: 'piece_identite_verso', required: true, uploaded: false, status: 'pending' },
      { id: 'permis_conduire', required: true, uploaded: false, status: 'pending' },
    ];
    const requis = (docs: { id: string; required: boolean }[]) => docs.filter(d => d.required).map(d => d.id);
    expect(requis(appliquerDispenseRectoVerso(base('valid', true)))).toEqual(['piece_identite', 'permis_conduire']);
    expect(requis(appliquerDispenseRectoVerso(base('rejected', true)))).toHaveLength(4);
    expect(requis(appliquerDispenseRectoVerso(base('pending', false)))).toHaveLength(4);
  });
});

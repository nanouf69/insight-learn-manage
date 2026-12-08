import { describe, expect, it } from 'vitest';
import { seulDestinataireChange } from '@/lib/comptabilite/prestationsFacture';

const base = { id: 'f1', numero: 'TEST-001', montant_ttc: 100, statut: 'en_attente', client_email: null, updated_at: '2026-01-01T00:00:00Z' };

describe('modification de facture : adresse seule', () => {
  it('aucun mail « remplace » quand seule l’adresse du destinataire change', () => {
    expect(seulDestinataireChange(base, { ...base, client_email: 'fictif@example.test', updated_at: '2026-01-02T00:00:00Z' })).toBe(true);
  });
  it('le mail part quand la facture change (montant, statut ou numéro)', () => {
    expect(seulDestinataireChange(base, { ...base, montant_ttc: 90 })).toBe(false);
    expect(seulDestinataireChange(base, { ...base, statut: 'annulee' })).toBe(false);
    expect(seulDestinataireChange(base, { ...base, numero: 'TEST-002', client_email: 'fictif@example.test' })).toBe(false);
  });
  it('version illisible : jamais considérée comme inchangée', () => {
    expect(seulDestinataireChange(null, base)).toBe(false);
  });
});

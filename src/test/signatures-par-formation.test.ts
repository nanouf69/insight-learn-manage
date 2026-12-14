// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { separationFormations, repartirSignaturesParFormation } from '../lib/signaturesParFormation';

const ins = (nom: string, debut: string, fin: string, extra: any = {}) => ({ id: nom, sessions: { type_session: 'theorique', statut: 'confirmee', nom, date_debut: debut, date_fin: fin, types_apprenant: [] , ...extra } });
const vtcMai = ins('Session VTC cours du soir - Du 11 au 24 mai 2026', '2026-05-11', '2026-05-24');
const taOct = ins('Session TAXI et TA - Du 26 octobre au 16 novembre 2026', '2026-10-26', '2026-11-16');
const pratique = { id: 'p', sessions: { type_session: 'pratique_taxi', nom: 'Formation pratique TAXI - 11/12/2026', date_debut: '2026-12-11', date_fin: '2026-12-11' } };
const sig = (id: string, date: string) => ({ id, date });

describe('Signatures séparées par formation (fictif)', () => {
  it('ancienne formation VTC puis formation TAXI pour chauffeur VTC : deux groupes, coupure au début de la nouvelle session', () => {
    const sep = separationFormations([vtcMai, taOct, pratique], 'ta');
    expect(sep?.debut).toBe('2026-10-26');
    expect(sep?.libelleActuelle).toBe('Formation TAXI pour chauffeur VTC — à partir du 26/10/2026');
    expect(sep?.libellePrecedente).toBe('Formation VTC précédente — avant le 26/10/2026');
    const rows = [sig('a', '2026-05-15'), sig('b', '2026-06-15'), sig('c', '2026-10-26'), sig('d', '2026-12-11')];
    const groupes = repartirSignaturesParFormation(rows, sep);
    expect(groupes.map(g => [g.cle, g.rows.map(r => r.id)])).toEqual([['actuelle', ['c', 'd']], ['precedente', ['a', 'b']]]);
    // Aucune signature perdue ni dupliquée.
    expect(groupes.flatMap(g => g.rows.map(r => r.id)).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('une seule formation : un seul document, inchangé', () => {
    expect(separationFormations([taOct, pratique], 'ta')).toBeNull();
    expect(separationFormations([vtcMai], 'vtc')).toBeNull();
    const rows = [sig('a', '2026-10-26')];
    expect(repartirSignaturesParFormation(rows, null)).toEqual([{ cle: 'unique', libelle: null, fichier: null, rows }]);
  });
  it('autres filières et sessions TA antérieures au 01/09/2026 : pas de séparation', () => {
    expect(separationFormations([vtcMai, taOct], 'taxi')).toBeNull();
    expect(separationFormations([vtcMai, ins('Session TAXI et TA - juin', '2026-06-01', '2026-06-20')], 'ta')).toBeNull();
  });
  it('dates qui se chevauchent : cas non prouvé, aucune séparation', () => {
    expect(separationFormations([ins('Session VTC journée', '2026-10-20', '2026-10-30'), taOct], 'ta')).toBeNull();
  });
  it('un groupe vide ne produit pas de document', () => {
    const sep = separationFormations([vtcMai, taOct], 'ta');
    expect(repartirSignaturesParFormation([sig('c', '2026-10-27')], sep).map(g => g.cle)).toEqual(['actuelle']);
  });
});

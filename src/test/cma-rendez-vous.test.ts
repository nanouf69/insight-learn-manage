import { describe, expect, it } from 'vitest';
import { dernieresRevisions, heureFr, libelleCreneauJury, libelleLieu, libelleRendezVous, rendezVousDeLigne } from '@/components/planning/cmaRendezVous';

const L = 'ligne-1';
describe('rendez-vous CMA d’une ligne du planning', () => {
  it('écrit les heures en « 13 h 15 » sans les réinterpréter', () => {
    expect(heureFr('13:15')).toBe('13 h 15');
    expect(heureFr('08:05')).toBe('8 h 05');
    expect(heureFr('À définir')).toBe('À définir');
  });
  it('garde le créneau jury et ajoute le rendez-vous, distincts, sur la même ligne', () => {
    const r = rendezVousDeLigne({ id: L, heure: '14:30' }, dernieresRevisions([
      { ligne_id: L, revision: 1, heure_rendez_vous: '13:15', lieu: '66 rue Smith, 69002 Lyon' }]))!;
    expect(libelleCreneauJury(r)).toBe('Créneau jury : 14 h 30');
    expect(libelleRendezVous(r)).toBe('Rendez-vous CMA : 13 h 15');
    expect(libelleLieu(r)).toBe('Lieu : 66 rue Smith, 69002 Lyon');
  });
  it('ne rattache jamais le rendez-vous à une autre ligne, même à la même heure', () => {
    const m = dernieresRevisions([{ ligne_id: L, revision: 1, heure_rendez_vous: '13:15', lieu: null }]);
    expect(rendezVousDeLigne({ id: 'ligne-2', heure: '14:30' }, m)).toBeNull();
    expect(libelleLieu(rendezVousDeLigne({ id: L, heure: '14:30' }, m)!)).toBe('');
  });
  it('retient la dernière révision sans dépendre de l’ordre de lecture', () => {
    const m = dernieresRevisions([
      { ligne_id: L, revision: 2, heure_rendez_vous: '13:00', lieu: null },
      { ligne_id: L, revision: 1, heure_rendez_vous: '13:15', lieu: null }]);
    expect(m.get(L)?.heure_rendez_vous).toBe('13:00');
    expect(m.size).toBe(1);
  });
});

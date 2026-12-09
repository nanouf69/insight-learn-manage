import { describe, expect, it } from 'vitest';
import { champDateExamenTheorique, proposeExamenTheorique } from '@/components/apprenants/datesExamenFormation';

describe('Dates d’examen selon la formation', () => {
  for (const formation of ['pratique-vtc', 'pratique-taxi', 'continue-vtc', 'continue-taxi']) {
    it(`${formation} : aucun examen théorique ni nouvelle date automatique`, () => {
      expect(proposeExamenTheorique(formation)).toBe(false);
      expect(champDateExamenTheorique('15 décembre 2026', formation)).toEqual({});
    });
  }
  it('conserve une date historique lorsque le champ est masqué', () => {
    const original = { date_examen_theorique: '3 novembre 2026' };
    expect({ ...original, ...champDateExamenTheorique('15 décembre 2026', 'pratique-vtc') })
      .toEqual({ date_examen_theorique: '3 novembre 2026' });
  });
  it('garde la date pour une formation initiale VTC ou TAXI', () => {
    expect(champDateExamenTheorique('15 décembre 2026', 'vtc-exam'))
      .toEqual({ date_examen_theorique: '15 décembre 2026' });
    expect(proposeExamenTheorique('taxi-exam')).toBe(true);
  });
  it('une double inscription sans examen reste sans examen', () => {
    expect(proposeExamenTheorique('pratique-vtc + continue-taxi')).toBe(false);
  });
  it('une deuxième formation initiale garde sa date d’examen', () => {
    expect(proposeExamenTheorique('pratique-vtc', 'taxi-exam')).toBe(true);
  });
  it('ne remplace pas les champs spécifiques des passages pratiques', () => {
    expect(proposeExamenTheorique('repassage-pratique')).toBe(false);
    expect(proposeExamenTheorique('passage-pratique')).toBe(false);
  });
});
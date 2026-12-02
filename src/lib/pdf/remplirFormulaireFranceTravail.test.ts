import { describe, it, expect } from 'vitest';
import { datesStageFranceTravail, EN_FORMATION } from './remplirFormulaireFranceTravail';

const auj = '2026-12-02';
describe('dates attestation France Travail', () => {
  it('présentiel : début CPF, fin = journée pratique passée', () => {
    expect(datesStageFranceTravail({ apprenant: { type_apprenant: 'vtc', date_debut_formation: '2026-11-02', date_fin_formation: '2026-12-20' }, datesPratique: ['2026-11-28'], aujourdhui: auj }))
      .toEqual({ debut: '2026-11-02', fin: '2026-11-28' });
  });
  it('avant la journée d’entraînement : En formation', () => {
    expect(datesStageFranceTravail({ apprenant: { type_apprenant: 'taxi', date_debut_formation: '2026-11-02' }, datesPratique: ['2026-12-10'], aujourdhui: auj }).fin).toBe(EN_FORMATION);
  });
  it('e-learning : première/dernière activité bornées à la fin CRM', () => {
    expect(datesStageFranceTravail({ apprenant: { type_apprenant: 'vtc-elearning', date_fin_formation: '2026-11-30' }, premiereActivite: '2026-10-05T08:00:00Z', derniereActivite: '2026-12-01T10:00:00Z', datesPratique: ['2026-11-25'], aujourdhui: auj }))
      .toEqual({ debut: '2026-10-05', fin: '2026-11-30' });
  });
});

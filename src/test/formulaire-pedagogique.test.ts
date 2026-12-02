import { describe, it, expect } from 'vitest';
import { contexteDocument, preparerContexteFormulaire, decisionPedagogique, verifierContexte, type ContextePedagogique } from '@/lib/formulairePedagogique';
const base: ContextePedagogique = { formation: 'FC VTC', inscription_id: null, session_id: null, session_libelle: null, rempli_le: null, valide_le: null, decision: null, decision_le: null };
describe('Préremplissage local demandé par le dirigeant', () => {
  it('utilise les dates rouges du dossier, pas une session pratique', () => {
    const c = preparerContexteFormulaire({}, { date_debut_formation: '2026-09-28', date_fin_formation: '2027-03-31' }, '2026-10-05T12:00:00Z');
    expect(c.periode_formation).toBe('28/09/2026 au 31/03/2027');
    expect(c.session_libelle).toBe(c.periode_formation);
    expect(c.session_id).toBeNull();
  });
  it('préremplit les trois dates depuis la remise réelle et Admis selon la consigne', () => {
    const c = preparerContexteFormulaire({}, {}, '2026-10-05T12:00:00Z');
    expect([c.rempli_le, c.valide_le, c.decision_le]).toEqual(Array(3).fill('2026-10-05T12:00:00Z'));
    expect(c.decision).toBe('admis');
  });
  it('priorise la date de remplissage explicite', () => {
    expect(preparerContexteFormulaire({ rempli_le: '2026-10-05' }, {}, '2026-10-09T12:00:00Z').decision_le).toBe('2026-10-05');
  });
  it('ne remplace pas les décisions et dates historiques', () => {
    const donnees = { rempli_le: '2026-10-05', valide_le: '2026-10-06', decision_pedagogique: 'refuse', decision_le: '2026-10-07' };
    const before = JSON.stringify(donnees);
    const c = preparerContexteFormulaire(donnees, {}, '2026-10-09T12:00:00Z');
    expect([c.valide_le, c.decision_le, c.decision]).toEqual(['2026-10-06', '2026-10-07', 'refuse']);
    expect(JSON.stringify(donnees)).toBe(before);
  });
  it('n’invente pas aujourd’hui si la remise est absente ou si le formulaire reste brouillon', () => {
    expect(preparerContexteFormulaire({}, {}).decision_le).toBeNull();
    expect(preparerContexteFormulaire({ _status: 'draft' }, {}, '2026-10-05T12:00:00Z').rempli_le).toBeNull();
  });
});
describe('Formulaires pédagogiques — aucune preuve inventée', () => {
  it('ne déduit aucune admission d’une validation de questionnaire', () => expect(contexteDocument({ _status: 'completed', signatureAdmin: true }).decision).toBeNull());
  it('ne remplace pas la validation par la création ou completed_at', () => expect(contexteDocument({ created_at: '2026-11-18T10:35:00Z', completed_at: '2026-11-18T10:35:00Z' }).valide_le).toBeNull());
  it('conserve la formation du document, pas celle d’une autre fiche', () => expect(contexteDocument({ formationLabel: 'TAXI' }).formation).toBe('TAXI'));
  it('laisse toute session historique à rattacher', () => expect(contexteDocument({ formation: 'VTC' }).session_id).toBeNull());
  it('reconnaît seulement une décision positive explicite', () => expect(decisionPedagogique('Admis')).toBe('admis'));
  it.each(['refusé', 'en attente', 'non évalué', '', 'completed', 'Très cohérent'])('ne falsifie pas %s en admission', v => expect(decisionPedagogique(v)).not.toBe('admis'));
  it('exige une date réelle pour une décision', () => expect(() => verifierContexte({ ...base, decision: 'admis' }, [], '2026-11-18T10:35:00Z')).toThrow());
  it('refuse une inscription d’un autre apprenant', () => expect(() => verifierContexte({ ...base, inscription_id: 'foreign', session_id: 's' }, [], '2026-11-18T10:35:00Z')).toThrow());
  it('refuse une session sans inscription', () => expect(() => verifierContexte({ ...base, session_id: 's' }, [], '2026-11-18T10:35:00Z')).toThrow());
  it('refuse une date future', () => expect(() => verifierContexte({ ...base, valide_le: '2026-11-19' }, [], '2026-11-18T10:35:00Z')).toThrow());
  it('refuse une validation avant le remplissage', () => expect(() => verifierContexte({ ...base, rempli_le: '2026-11-17', valide_le: '2026-11-16' }, [], '2026-11-18T10:35:00Z')).toThrow());
  it('préserve toutes les réponses et signatures', () => { const data = { answers: { '0-0': 'non' }, signature: 'original' }; contexteDocument(data, base); expect(data).toEqual({ answers: { '0-0': 'non' }, signature: 'original' }); });
});
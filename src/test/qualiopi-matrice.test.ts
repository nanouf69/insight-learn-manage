import { describe, expect, it } from 'vitest';
import modele from '../components/qualiopi/matriceModele.json';
import { filtrerMatrice, matriceCsv, verificationMatrice, filtrerVersionParcours, bilanMatrice, VERSION_ANCIENNE } from '../components/qualiopi/matrice';
describe('Qualiopi 7 correspondence evidence', () => {
  it('retains all 50 provided model lines without converting ok to verified', () => {
    expect(modele.filter(r => r.ref_key.startsWith('i7-modele-'))).toHaveLength(50);
    expect(modele.filter(r => r.observations.includes('Modèle : ok.')).every(r => r.couverture === 'a_verifier')).toBe(true);
    expect(modele.filter(r => r.couverture === 'verifiee')).toHaveLength(0);
  });
  it('keeps the explicitly missing exploitation modes missing', () => {
    expect(modele.find(r => r.competence_officielle === 'Modes exploitation directe/location-gérance')?.couverture).toBe('manquante');
  });
  it('keeps English and commercial development as VTC subjects', () => {
    expect(filtrerMatrice(modele, 'Anglais', 'all', '')).toHaveLength(5);
    expect(filtrerMatrice(modele, 'Développement commercial VTC', 'all', '')).toHaveLength(5);
  });
  it('does not invent course contents, quiz IDs or missing slide numbers', () => {
    expect(modele.every(r => r.contenu_cours === '' && r.evaluation_quiz === '')).toBe(true);
    expect(modele.find(r => r.competence_officielle === 'Intermédiaires')?.reference_diapos).toBe('');
  });
  it('supports crossed subject, coverage and text filters', () => {
    expect(filtrerMatrice(modele, 'T3P', 'a_verifier', '38-39').map(r => r.competence_officielle)).toEqual(['Documents contrôle']);
  });
  it('neutralizes spreadsheet formula injection', () => {
    expect(matriceCsv([{ ...modele[0], matiere: '=1+1' }])).toContain('"\'=1+1"');
  });
  const ligne = (couverture: string, parcours = ['TAXI', 'TA']) => ({ ...modele[0], verification_source: JSON.stringify({ schema: 1, version: '2026-12-02', parcours, couverture, annexe: 'I', supports: [], questions: [] }) });
  it('keeps the dated audit separate from every original model line', () => {
    expect(filtrerVersionParcours([...modele, ligne('non_verifiee')], VERSION_ANCIENNE, 'all')).toHaveLength(54);
    expect(filtrerVersionParcours([...modele, ligne('non_verifiee')], '2026-12-02', 'TAXI')).toHaveLength(1);
    expect(filtrerVersionParcours([ligne('non_verifiee')], '2026-12-02', 'VTC')).toHaveLength(0);
  });
  it('does not report unread evidence as missing or complete', () => {
    expect(bilanMatrice([ligne('non_verifiee'), ligne('partielle'), ligne('complete'), ligne('manquante')])).toEqual({ total: 4, completes: 1, partielles: 1, manquantes: 1, nonVerifiees: 1 });
    expect(filtrerMatrice([ligne('partielle'), ligne('non_verifiee')], 'all', 'partielle', '')).toHaveLength(1);
  });
  it('does not trust unstructured or corrupted legacy verification metadata', () => {
    expect(verificationMatrice({ ...modele[0], verification_source: '{' })).toBeNull();
    expect(verificationMatrice({ ...modele[0], verification_source: JSON.stringify({ schema: 1, couverture: 'complete' }) })).toBeNull();
  });
});
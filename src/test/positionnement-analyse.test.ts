import { describe, it, expect } from 'vitest';
import { analyserPositionnement, permisPlus3AnsDepuisProjet, lireAnalysePositionnement, ALERTE_ANGLAIS, ALERTE_INCOHERENCE, ALERTE_UNIFORME } from '@/lib/positionnementAnalyse';

const date = new Date('2026-12-09T11:30:00Z');
const rep = (si: number, valeurs: string) => Object.fromEntries([...valeurs].map((v, i) => [`${si}-${i}`, v === 'o' ? 'oui' : 'non']));
const sections = ['RÉGLEMENTATION', 'SÉCURITÉ ROUTIÈRE', 'GESTION', 'ANGLAIS'];

describe('analyse automatique du positionnement', () => {
  it('classe chaque rubrique : ≥ 75 % acquis, 40–74 % partiel, < 40 % à acquérir', () => {
    const answers = { ...rep(0, 'ooon'), ...rep(1, 'oonnn'), ...rep(2, 'onnnn'), ...rep(3, 'o') };
    const a = analyserPositionnement({ sections, answers, date })!;
    expect(a.niveaux_rubriques.map(n => [n.pourcentage, n.commentaire])).toEqual([
      [75, 'Acquis — révision ciblée'],
      [40, 'Partiel — renfort sur SÉCURITÉ ROUTIÈRE'],
      [20, 'À acquérir — priorité de formation, suivi renforcé'],
      [100, 'Acquis — révision ciblée'],
    ]);
    expect(a.commentaire_positionnement.conclusion).toBe('Parcours adapté : priorités GESTION ; SÉCURITÉ ROUTIÈRE, bilans intermédiaires obligatoires, point formateur à mi-parcours.');
    expect(a.commentaire_positionnement.mention).toBe('Analyse automatique du positionnement – 09/12/2026');
    expect(a.commentaire_positionnement.validation).toBe('automatique');
    expect(a.commentaire_positionnement.alertes).toEqual([]);
  });

  it('74 % reste partiel et 39 % reste à acquérir', () => {
    const a = analyserPositionnement({ sections: ['A', 'B'], answers: { ...rep(0, 'o'.repeat(74) + 'n'.repeat(26)), ...rep(1, 'o'.repeat(39) + 'n'.repeat(61)) }, date })!;
    expect(a.niveaux_rubriques.map(n => n.niveau)).toEqual(['partiel', 'a_acquerir']);
  });

  it('signale les réponses toutes identiques', () => {
    const tout = (v: string) => ({ ...rep(0, v.repeat(4)), ...rep(1, v.repeat(5)), ...rep(2, v.repeat(5)), ...rep(3, v) });
    expect(analyserPositionnement({ sections, answers: tout('o'), date })!.commentaire_positionnement.alertes).toEqual([ALERTE_UNIFORME]);
    expect(analyserPositionnement({ sections, answers: tout('n'), date })!.commentaire_positionnement.alertes).toEqual([ALERTE_UNIFORME, ALERTE_ANGLAIS]);
  });

  it('signale un « non » en Sécurité routière seulement si le permis a plus de 3 ans', () => {
    const answers = { ...rep(0, 'oooo'), ...rep(1, 'oooon'), ...rep(2, 'ooooo'), ...rep(3, 'o') };
    expect(analyserPositionnement({ sections, answers, date, permisPlus3Ans: true })!.commentaire_positionnement.alertes).toEqual([ALERTE_INCOHERENCE]);
    expect(analyserPositionnement({ sections, answers, date, permisPlus3Ans: false })!.commentaire_positionnement.alertes).toEqual([]);
    const inconnu = analyserPositionnement({ sections, answers, date })!.commentaire_positionnement;
    expect(inconnu.alertes).toEqual([]);
    expect(inconnu.permis_plus_3_ans).toBeNull();
  });

  it('signale le renfort anglais A2 quand l’anglais est à « non »', () => {
    const answers = { ...rep(0, 'oooo'), ...rep(1, 'ooooo'), ...rep(2, 'ooooo'), ...rep(3, 'n') };
    expect(analyserPositionnement({ sections, answers, date })!.commentaire_positionnement.alertes).toEqual([ALERTE_ANGLAIS]);
  });

  it('ne produit aucun commentaire si une question est sans réponse et ne modifie pas les réponses', () => {
    const answers = { ...rep(0, 'oo'), ...rep(1, 'o') };
    const copie = JSON.stringify(answers);
    expect(analyserPositionnement({ sections: ['A', 'B'], sectionItems: [['q', 'q', 'q'], ['q']], answers, date })).toBeNull();
    expect(JSON.stringify(answers)).toBe(copie);
  });

  it('lit le permis dans les deux formes de fiche projet professionnel', () => {
    expect(permisPlus3AnsDepuisProjet({ permis3ans: 'Oui' })).toBe(true);
    expect(permisPlus3AnsDepuisProjet({ permis3ans: 'Non' })).toBe(false);
    expect(permisPlus3AnsDepuisProjet({ reponses: { permis_conduire: 'Moins de 3 ans' } })).toBe(false);
    expect(permisPlus3AnsDepuisProjet({ reponses: { permis_conduire: ['5 à 10 ans'] } })).toBe(true);
    expect(permisPlus3AnsDepuisProjet({})).toBeNull();
  });

  it('un ancien test sans analyse reste sans commentaire', () => {
    expect(lireAnalysePositionnement({ answers: { '0-0': 'oui' }, sections: ['A'] })).toBeNull();
  });
});

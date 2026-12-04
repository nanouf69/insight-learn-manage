import { describe, expect, it } from 'vitest';
import { erreurObligationArchive, figerObligationElearning, OBLIGATION_ELEARNING_CLE_CONDITIONNELLE, OBLIGATION_ELEARNING_TEXTE_CONDITIONNEL } from '@/lib/bienvenueObligationElearning';
import { construireInstantaneBienvenue, lignesInstantaneBienvenue } from '@/lib/bienvenueInstantane';

const LE = '2026-12-04T17:00:00.000Z';
const elearning = { type_apprenant: 'TAXI', formation_choisie: 'Formation TAXI E-learning avec frais d’examen', date_debut_cours_en_ligne: '2026-11-03' };
const fc = { type_apprenant: 'continue-vtc', formation_choisie: 'FC VTC', date_debut_cours_en_ligne: null };
const presentiel = { type_apprenant: 'vtc', formation_choisie: 'VTC examen', date_debut_cours_en_ligne: null };

function donnees(dossier: typeof elearning | typeof fc | typeof presentiel, concerne: boolean, isTaxi = false) {
  const instantane = construireInstantaneBienvenue({
    valideLe: LE, isTaxi, responsableContactCentre: true, contactSiDeplaceAck: true, mobiliteTaxiAck: isTaxi ? true : undefined,
    etapes: { etape_3_departement: true }, parcoursAck: true, b2Vierge: true,
    engagementsResultats: { version: 'r1', cases: [{ texte: 'Résultat A', coche: true }, { texte: 'Résultat B', coche: true }] } as any,
    reglesSupplementaires: { version: 3, regles: [{ id: 'x', texte: 'Règle X', coche: true }] } as any,
    engagementsElearningLignes: concerne ? ['Dates d’accès du 03/11/2026 au 31/03/2027'] : undefined,
    obligationElearning: figerObligationElearning(true, LE, !concerne),
    signaturePresente: true, email: { adresse: 'fictif@example.invalid', ancienne_adresse: null, confirmee_le: LE },
  });
  void dossier;
  return { instantane_validation: JSON.parse(JSON.stringify(instantane)), signature: 'data:image/png;base64,AAA', date_completion: LE, b2_vierge: true, parcours_chauffeur_ack: true };
}
const decocher = (d: any, cle: string | RegExp) => { d.instantane_validation.cases.filter((c: any) => (typeof cle === 'string' ? c.cle === cle : cle.test(c.cle))).slice(0, 1).forEach((c: any) => { c.coche = false; }); return d; };

describe('contrôle serveur : toutes les cases d’engagement', () => {
  it('dossiers complets acceptés : e-learning, présentiel sans cours en ligne, FC, TAXI', () => {
    expect(erreurObligationArchive(elearning, donnees(elearning, true))).toBeNull();
    expect(erreurObligationArchive(presentiel, donnees(presentiel, false))).toBeNull();
    expect(erreurObligationArchive(fc, donnees(fc, false))).toBeNull();
    expect(erreurObligationArchive(elearning, donnees(elearning, true, true))).toBeNull();
  });
  for (const cle of ['responsable_contact_centre', 'contact_si_deplace', 'parcours_chauffeur', 'b2_vierge', 'email_confirme', /^resultats_/, /^regle_/, /^engagement_elearning_/, 'obligation_modules_elearning']) {
    it(`refus si la case ${cle} n’est pas cochée`, () => expect(erreurObligationArchive(elearning, decocher(donnees(elearning, true), cle as any))).not.toBeNull());
  }
  it('refus si mobilité TAXI décochée', () => expect(erreurObligationArchive(elearning, decocher(donnees(elearning, true, true), 'mobilite_taxi'))).not.toBeNull());
  it('refus si la clause conditionnelle n’est pas cochée par un non-concerné', () => expect(erreurObligationArchive(fc, decocher(donnees(fc, false), OBLIGATION_ELEARNING_CLE_CONDITIONNELLE))).not.toBeNull());
  it('refus si une case obligatoire est retirée de l’instantané', () => {
    const d: any = donnees(presentiel, false); d.instantane_validation.cases = d.instantane_validation.cases.filter((c: any) => c.cle !== 'b2_vierge');
    expect(erreurObligationArchive(presentiel, d)).not.toBeNull();
  });
  it('refus : concerné avec seulement la version conditionnelle, non-concerné avec la version définitive', () => {
    expect(erreurObligationArchive(elearning, donnees(elearning, false))).not.toBeNull();
    expect(erreurObligationArchive(fc, donnees(fc, true))).not.toBeNull();
  });
  it('refus : texte conditionnel altéré, signature absente, instantané absent ou version inconnue', () => {
    const t: any = donnees(fc, false); t.instantane_validation.cases.find((c: any) => c.cle === OBLIGATION_ELEARNING_CLE_CONDITIONNELLE).texte += ' ';
    expect(erreurObligationArchive(fc, t)).not.toBeNull();
    const s: any = donnees(fc, false); s.signature = '';
    expect(erreurObligationArchive(fc, s)).not.toBeNull();
    expect(erreurObligationArchive(fc, { signature: 'data:image/png;base64,AAA' })).not.toBeNull();
    const v: any = donnees(fc, false); v.instantane_validation.version = '2026-01-01';
    expect(erreurObligationArchive(fc, v)).not.toBeNull();
  });
  it('refus si donnees.b2_vierge contredit l’instantané', () => { const d: any = donnees(fc, false); d.b2_vierge = false; expect(erreurObligationArchive(fc, d)).not.toBeNull(); });
  it('lignes PDF = chaque case cochée avec texte intégral, date et signature', () => {
    const lignes = lignesInstantaneBienvenue(donnees(fc, false).instantane_validation);
    expect(lignes.some((l) => l.includes(`[X] Étape 12 (version 2026-12-04-2) : ${OBLIGATION_ELEARNING_TEXTE_CONDITIONNEL}`))).toBe(true);
    expect(lignes.filter((l) => l.startsWith('[ ]'))).toHaveLength(0);
    expect(lignes.some((l) => /^Signature de l'apprenant : effectuée le/.test(l))).toBe(true);
    expect(lignes[0]).toMatch(/Dossier validé le .*2026/);
  });
});

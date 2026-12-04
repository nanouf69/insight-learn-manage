// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { erreurObligationArchive, figerObligationElearning, obligationElearningOk, OBLIGATION_ELEARNING_CLE } from '@/lib/bienvenueObligationElearning';
import { construireInstantaneBienvenue, lignesInstantaneBienvenue } from '@/lib/bienvenueInstantane';
import { generateRecapitulatifPDF } from '@/lib/pdf/recapitulatif-inscription';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const date = '2026-12-04T09:51:00.000Z';
const signature = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAC0lEQVR4nGNgQAYAAA4AAamRc7EAAAAASUVORK5CYII=';
function archive(coche = true) {
  const obligation = figerObligationElearning(coche, date);
  const instantane = construireInstantaneBienvenue({ valideLe: date, isTaxi: false, responsableContactCentre: true, contactSiDeplaceAck: true, engagementsResultats: { version: 'r1', cases: [{ texte: 'Résultat fictif', coche: true }] } as any, etapes: {}, parcoursAck: true, b2Vierge: true, obligationElearning: obligation, signaturePresente: true, email: { adresse: 'fictif@example.invalid', ancienne_adresse: null, confirmee_le: date } });
  return { instantane_validation: instantane, signature, date_completion: date, b2_vierge: true, parcours_chauffeur_ack: true };
}
describe('Engagement modules e-learning — archive versionnée', () => {
  it('exige la case cochée pour tous (définitive ou conditionnelle)', () => {
    expect(obligationElearningOk(true, false)).toBe(false);
    expect(obligationElearningOk(true, true)).toBe(true);
    expect(obligationElearningOk(false, false)).toBe(false);
    expect(obligationElearningOk(false, true)).toBe(true);
  });
  it.each(['vtc-e', 'taxi-e', 'ta-e', 'va-e'])('refuse une case non acceptée pour %s', type_apprenant => {
    expect(erreurObligationArchive({ type_apprenant }, archive(false))).not.toBeNull();
    expect(erreurObligationArchive({ type_apprenant }, archive())).toBeNull();
  });
  it('archive une seule acceptation avec la même date que la signature', () => {
    const a = archive();
    const cases = a.instantane_validation.cases.filter(c => c.cle === OBLIGATION_ELEARNING_CLE);
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({ coche: true, version: '2026-12-04-2', texte: figerObligationElearning(true, date).texte });
    expect(a.instantane_validation.signature.signee_le).toBe(a.date_completion);
  });
  it('refuse les doublons, textes altérés et signature absente', () => {
    for (const mutation of [
      (a: ReturnType<typeof archive>) => a.instantane_validation.cases.push({ ...a.instantane_validation.cases.find(c => c.cle === OBLIGATION_ELEARNING_CLE) } as any),
      (a: ReturnType<typeof archive>) => { const c = a.instantane_validation.cases.find(c => c.cle === OBLIGATION_ELEARNING_CLE); if (c) c.texte += ' altéré'; },
      (a: ReturnType<typeof archive>) => { a.signature = ''; },
      (a: ReturnType<typeof archive>) => { a.date_completion = '2026-12-03T09:51:00.000Z'; },
    ]) { const a = archive(); mutation(a); expect(erreurObligationArchive({ type_apprenant: 'vtc-e' }, a)).not.toBeNull(); }
  });
  it('ne reconstitue pas d’engagement dans un ancien dossier : un ancien modèle est refusé à l’enregistrement, jamais complété', () => {
    const ancien = { instantane_validation: { version: '2026-12-01-1', cases: [], valide_le: date, signature: { presente: true, signee_le: date }, email: { adresse: '', ancienne_adresse: null, confirmee: false, confirmee_le: null, texte: '' } }, signature };
    const avant = JSON.stringify(ancien);
    expect(erreurObligationArchive({ type_apprenant: 'vtc-e' }, ancien)).not.toBeNull();
    expect(lignesInstantaneBienvenue(ancien.instantane_validation).some(l => l.includes(figerObligationElearning(true, date).texte))).toBe(false);
    expect(JSON.stringify(ancien)).toBe(avant);
  });
  it('conserve le texte accepté une seule fois dans le PDF et embarque la signature propre', async () => {
    const a = archive();
    const blob = generateRecapitulatifPDF({ nom: 'FICTIF', prenom: 'Test', email: '', telephone: '', numeroDossier: '', typeExamen: 'VTC', dateExamen: '17 novembre 2026', b2Vierge: true, instantane: a.instantane_validation, signature }, { returnBlob: true });
    if (!(blob instanceof Blob)) throw new Error('PDF absent');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    writeFileSync('/tmp/bienvenue-obligation-elearning.pdf', bytes);
    const texte = execFileSync('pdftotext', ['-raw', '/tmp/bienvenue-obligation-elearning.pdf', '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
    expect(texte.split('France Travail').length - 1).toBe(1);
    expect(texte).toContain('lorsque les conditions réglementaires et contractuelles sont réunies');
    expect(new TextDecoder().decode(bytes)).toContain('/Subtype /Image');
  });
});
import { concerneObligationElearning as c2 } from '@/lib/bienvenueObligationElearning';
describe('périmètre e-learning du dossier de bienvenue', () => {
  it('type TAXI avec formation e-learning est concerné', () => { expect(c2({ type_apprenant: 'TAXI', formation_choisie: "Formation TAXI E-learning avec frais d'examen" })).toBe(true); });
  it('vtc-e est concerné, vtc présentiel non', () => { expect(c2({ type_apprenant: 'vtc-e', formation_choisie: 'vtc-elearning-1099' })).toBe(true); expect(c2({ type_apprenant: 'vtc', formation_choisie: 'vtc-exam' })).toBe(false); });
  it('formation continue jamais concernée', () => { expect(c2({ type_apprenant: 'continue-vtc', formation_choisie: 'formation-continue-vtc-e' })).toBe(false); });
});

import { concerneClauseModules } from '@/lib/bienvenueObligationElearning';
describe('clause modules : audience 04/12', () => {
  it('présentiel avec cours en ligne concerné', () => expect(concerneClauseModules({ type_apprenant: 'vtc', formation_choisie: 'vtc-exam', date_debut_cours_en_ligne: '2027-01-11' })).toBe(true));
  it('présentiel sans cours en ligne non concerné', () => expect(concerneClauseModules({ type_apprenant: 'TAXI', formation_choisie: 'Formation TAXI présentiel avec frais d\'examen' })).toBe(false));
  it('FC jamais concernée', () => expect(concerneClauseModules({ type_apprenant: 'PA VTC', formation_choisie: 'formation-continue-vtc', date_debut_cours_en_ligne: '2026-12-04' })).toBe(false));
});

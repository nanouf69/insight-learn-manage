// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { generateControleQualitePdf } from '@/lib/pdf/controle-qualite';
import { construireRemediation } from '@/lib/remediationModules';

const apprenant = { nom: 'FICTIF', prenom: 'Test', type_apprenant: 'vtc' };
const items = [{ label: 'Document fictif', category: 'formulaire', found: true }];
async function texte(opts: any, sortie?: string) {
  const r = generateControleQualitePdf(apprenant, items, { returnBlob: true, ...opts });
  if (!r) throw new Error('PDF non généré');
  const buf = Buffer.from(await r.blob.arrayBuffer());
  if (sortie) writeFileSync(sortie, buf);
  return buf.toString('latin1');
}
const exo = (e: number, b: number, d: string) => ({ exercice_id: `module_2_exo_${e}`, status: 'submitted', submitted_at: d, tentative: 1, bonnes_reponses: b, total_questions: 10 });

describe('PDF Contrôle qualité — historique de remédiation', () => {
  it('imprime échecs, alerte par exercice, message automatique, vu traité et contact', async () => {
    const reponses = [exo(1, 2, '2026-12-01T10:00:00Z')];
    const reprise = { id: 'r1', exercice_id: 'module_2_exo_1', type: 'reprise', tentative: 1, corrigees: 3, fausses: 8, bonnes: 5, total: 10, created_at: '2026-12-02T10:00:00Z' };
    const remediation = construireRemediation({ reponses, evenements: [reprise], nomModule: () => 'Module fictif', titreExercice: () => 'Exercice fictif' });
    const t = await texte({ remediation }, '/tmp/remediation-fictif.pdf');
    expect(t).toContain('SUIVI PAR EXERCICE');
    expect(t).toContain('Module fictif - 1 \xe9chec');
    expect(t).toContain('1. \xc9chec : 2/10 \\(20 %\\)');
    expect(t).toContain('Alerte : 2 \xe9checs sur l');
    expect(t).toContain('3/8 questions corrig\xe9es');
    const avec = construireRemediation({ reponses, evenements: [reprise,
      { id: 'm1', exercice_id: 'module_2_exo_1', type: 'message_auto', echec_ref: 'reprise:r1', bonnes: 5, total: 10, created_at: '2026-12-02T10:00:01Z' },
      { id: 'v1', exercice_id: 'module_2_exo_1', type: 'vu_traite', echec_ref: 'reprise:r1', auteur_nom: 'Formateur Fictif', created_at: '2026-12-03T10:00:00Z' }],
      contacts: [{ id: 'c', module_id: 2, type_contact: 'appel', contact_le: '2026-12-03T10:00:00Z' }] });
    const t2 = await texte({ remediation: avec });
    expect(t2).toContain('Message de suivi automatique \\(automatique\\)');
    expect(t2).toContain('Vu, trait\xe9 par Formateur Fictif');
    expect(t2).toContain('Contact fait : Appel le');
    expect(t2).not.toContain('Alerte :');
  });
  it('lecture impossible ≠ aucun échec ; non demandé = rien', async () => {
    expect(await texte({ remediation: null })).toContain('Historique non lu');
    expect(await texte({ remediation: [] })).toContain('Aucun \xe9chec enregistr\xe9');
    expect(await texte({})).not.toContain('SUIVI PAR EXERCICE');
  });
  it('reprise à 80 % : résolution automatique, message et échec conservés sans traitement manuel', async () => {
    const exercice_id = 'module_2_exo_1';
    const remediation = construireRemediation({ reponses: [exo(1, 2, '2026-12-01T10:00:00Z')], evenements: [
      { id: 'r1', exercice_id, type: 'reprise', tentative: 1, corrigees: 3, fausses: 8, bonnes: 5, total: 10, created_at: '2026-12-02T10:00:00Z' },
      { id: 'm1', exercice_id, type: 'message_auto', echec_ref: 'reprise:r1', bonnes: 5, total: 10, created_at: '2026-12-02T10:00:01Z' },
      { id: 'r2', exercice_id, type: 'reprise', tentative: 1, corrigees: 6, fausses: 8, bonnes: 8, total: 10, created_at: '2026-12-03T10:00:00Z' },
    ] });
    expect(remediation[0].alerte).toBe(false);
    expect(remediation[0].exercices[0].resolutionAuto).toMatchObject({ bonnes: 8, total: 10, corrigees: 6, fausses: 8, reussi: true });
    expect(remediation[0].exercices[0].traitements).toEqual([]);
    const t = await texte({ remediation }, '/tmp/remediation-resolution-fictif.pdf');
    expect(t).toContain('R\xe9solu automatiquement');
    expect(t).toContain('8/10 \\(80 %\\)');
    expect(t).toContain('Message de suivi automatique');
    expect(t).toContain('1. \xc9chec : 2/10');
    expect(t).not.toContain('Alerte :');
    expect(t).not.toContain('Vu, trait\xe9');
  });
});

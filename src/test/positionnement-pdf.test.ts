// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { generateDocumentIndividuelPdf } from '@/lib/pdf/document-individuel';
import { analyserPositionnement } from '@/lib/positionnementAnalyse';
import { COMPETENCES_VTC } from '@/components/cours-en-ligne/competences-checklist-data';

const sections = COMPETENCES_VTC.sections.map(s => s.titre);
const sectionItems = COMPETENCES_VTC.sections.map(s => s.items);
const answers: Record<string, string> = {};
sectionItems.forEach((items, si) => items.forEach((_, i) => { answers[`${si}-${i}`] = (si === 4 && i < 2) || si === 7 || (si === 5 && i > 3) ? 'non' : 'oui'; }));
const base = { answers, sections, sectionItems, formationLabel: COMPETENCES_VTC.formationLabel, _status: 'completed' };

async function texte(donnees: Record<string, unknown>, sortie?: string): Promise<string> {
  const result = generateDocumentIndividuelPdf({ nom: 'FICTIF', prenom: 'Test', type_apprenant: 'vtc' },
    { type_document: 'test-competences', titre: 'Fiche de positionnement stagiaire', completed_at: '2026-12-09T08:00:00Z', donnees }, { returnBlob: true });
  if (!result) throw new Error('PDF non généré');
  const buf = Buffer.from(await result.blob.arrayBuffer());
  if (sortie) writeFileSync(sortie, buf);
  return buf.toString('latin1');
}

describe('PDF Fiche de positionnement — commentaire automatique', () => {
  it('imprime le commentaire enregistré avec un nouveau test', async () => {
    const analyse = analyserPositionnement({ sections, sectionItems, answers, permisPlus3Ans: true, date: new Date('2026-12-09T11:30:00Z') })!;
    const pdf = await texte({ ...base, ...analyse }, process.env.PDF_POSITIONNEMENT_SORTIE);
    expect(pdf).toContain('COMMENTAIRE DE POSITIONNEMENT');
    expect(pdf).toContain('Analyse automatique du positionnement');
    expect(pdf).toContain('Renfort anglais A2');
    expect(pdf).toContain('Parcours adapt');
  });

  it('un ancien test sans analyse reste imprimé sans commentaire', async () => {
    const pdf = await texte(base);
    expect(pdf).not.toContain('COMMENTAIRE DE POSITIONNEMENT');
  });
});

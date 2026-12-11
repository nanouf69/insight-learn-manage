// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { generateControleQualitePdf } from '@/lib/pdf/controle-qualite';

const apprenant = { nom: 'FICTIF', prenom: 'Test', type_apprenant: 'vtc' };
const donnees = { formType: 'VTC', conseiller: 'Naoufal Guenichi', dateEntretien: '2026-12-01', permis3ans: 'Oui', plateformes: { Uber: true, Bolt: true, Heetch: false }, motivations: 'Devenir chauffeur indépendant' };

describe('PDF Contrôle qualité — résumé du projet professionnel aligné sur le PDF du formulaire', () => {
  it('questions complètes, accents, choix cochés en clair, jamais « [object Object] » ni libellé abrégé', async () => {
    const r = generateControleQualitePdf(apprenant, [{ label: 'Questionnaire Projet professionnel', category: 'formulaire', found: true, donnees }] as any, { returnBlob: true });
    if (!r) throw new Error('PDF non généré');
    const buf = Buffer.from(await r.blob.arrayBuffer());
    writeFileSync('/tmp/controle-qualite-projet-fictif.pdf', buf);
    const t = buf.toString('latin1');
    expect(t).toContain('Uber, Bolt');
    expect(t).not.toContain('[object Object]');
    expect(t).not.toContain('Permis > 3 ans');
    expect(t).not.toContain('Plateformes envisagees');
    expect(t).not.toContain('PREALABLES');
    expect(t).toContain('01/12/2026');
  });
});

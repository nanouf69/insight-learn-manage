import { describe, expect, it } from 'vitest';
import { coursVerrouilles, masquerFormulairesIntroduction, sansFormulairesAdministratifs, type EtatPrerequis } from '@/lib/prerequisAdministratifs';
import { blocPrerequisMail, modaliteParcours } from '../../supabase/functions/_shared/prerequisMail';

const etat = (concerne: boolean, debloque: boolean): EtatPrerequis => ({ version: 'v', modalite: 'presentiel', concerne, debloque, documents: [] });
describe('prérequis administratifs — nouveaux comptes seulement', () => {
  it('compte existant (sans version) : jamais bloqué, Introduction inchangée, même en cas d’erreur', () => {
    expect(coursVerrouilles(null, undefined, true)).toBe(false);
    expect(masquerFormulairesIntroduction(null, etat(true, false))).toBe(false);
  });
  it('nouveau compte : bloqué tant que le serveur n’a pas confirmé, ou en cas d’erreur de lecture', () => {
    expect(coursVerrouilles('v', undefined, false)).toBe(true);
    expect(coursVerrouilles('v', undefined, true)).toBe(true);
    expect(coursVerrouilles('v', etat(true, false), false)).toBe(true);
    expect(coursVerrouilles('v', etat(true, true), false)).toBe(false);
    expect(coursVerrouilles('v', etat(false, true), false)).toBe(false);
  });
  it('formulaires retirés de l’Introduction seulement pour un nouveau compte concerné', () => {
    expect(masquerFormulairesIntroduction('v', etat(true, true))).toBe(true);
    expect(masquerFormulairesIntroduction('v', etat(false, true))).toBe(false);
  });
  it('jalons : les 4 formulaires sortent du numérateur nouveau, les autres activités et les anciens comptes sont inchangés', () => {
    const cours = [
      { id: 1, checklistType: 'competences' }, { id: 2, checklistType: 'analyse-besoin' },
      { id: 3, checklistType: 'projet-professionnel' }, { id: 4, checklistType: 'cgv-reglement' },
      { id: 5, checklistType: 'cours-pedagogique' }, { id: 6 },
    ];
    expect(sansFormulairesAdministratifs(cours, true).map((c) => c.id)).toEqual([5, 6]);
    expect(sansFormulairesAdministratifs(cours, false).map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('modalités identiques à la règle serveur (TAXI/VTC/TA/VA, FC, inconnues)', () => {
    const cas: [string, string, string][] = [['vtc', '', 'presentiel'], ['taxi', '', 'presentiel'], ['ta', '', 'presentiel'], ['va', '', 'presentiel'],
      ['vtc-e', '', 'elearning'], ['taxi-e', '', 'elearning'], ['ta-e', '', 'elearning'], ['va-e', '', 'elearning'], ['TAXI', 'Formation TAXI E-learning', 'elearning'],
      ['continue-vtc', 'FC VTC', 'fc'], ['', '', 'inconnue'], ['anglais', 'anglais-45h', 'inconnue'], ['pa-taxi', 'passage-pratique', 'inconnue']];
    for (const [t, f, m] of cas) expect(modaliteParcours(t, f)).toBe(m);
  });
  it('mail d’identifiants : inchangé pour les anciens comptes, 4 ou 5 documents pour les nouveaux', () => {
    expect(blocPrerequisMail({ parcours_version: null, type_apprenant: 'vtc' })).toBe('');
    expect(blocPrerequisMail({ parcours_version: 'v', type_apprenant: 'anglais' })).toBe('');
    expect((blocPrerequisMail({ parcours_version: 'v', type_apprenant: 'vtc' }).match(/<li>/g) || []).length).toBe(4);
    const e = blocPrerequisMail({ parcours_version: 'v', type_apprenant: 'vtc-e' });
    expect((e.match(/<li>/g) || []).length).toBe(5); expect(e).toMatch(/Dossier de bienvenue/);
  });
});

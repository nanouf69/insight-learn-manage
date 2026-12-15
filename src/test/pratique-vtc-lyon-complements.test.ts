import { describe, expect, it } from 'vitest';
import { ACCES_COMPLEMENTS_LYON, complementsLyonVisibles, noteComplementsLyon, QUESTIONS_COMPLEMENTS_LYON } from '@/lib/pratiqueVtcLyonComplements';

const CLERC = '4fba8b6d-a872-46da-89a4-ed79b1bdf2d1';

describe('Compléments du quiz Lyon (entraînement, élève resté sur 99)', () => {
  it('39 questions numérotées 100 à 138 : 99 + 39 = 138', () => {
    expect(QUESTIONS_COMPLEMENTS_LYON.map(q => q.id)).toEqual(Array.from({ length: 39 }, (_, i) => 100 + i));
  });
  it('visible seulement pour l’élève autorisé, module 8, quiz d’origine (99)', () => {
    expect([...ACCES_COMPLEMENTS_LYON]).toEqual([CLERC]);
    expect(complementsLyonVisibles({ moduleId: 8, version: 'initiale', apprenantId: CLERC })).toBe(true);
    expect(complementsLyonVisibles({ moduleId: 8, version: 'initiale', apprenantId: '11111111-1111-4111-8111-111111111111' })).toBe(false);
    expect(complementsLyonVisibles({ moduleId: 8, version: 'enrichie', apprenantId: CLERC })).toBe(false);
    expect(complementsLyonVisibles({ moduleId: 8, version: null, apprenantId: CLERC })).toBe(false);
    expect(complementsLyonVisibles({ moduleId: 6, version: 'initiale', apprenantId: CLERC })).toBe(false);
    expect(complementsLyonVisibles({ moduleId: 8, version: 'initiale', apprenantId: null })).toBe(false);
  });
  it('note : seule la bonne lettre compte', () => {
    expect(noteComplementsLyon({})).toBe(0);
    const bonnes = Object.fromEntries(QUESTIONS_COMPLEMENTS_LYON.map(q => [q.id, q.choix.find(c => 'correct' in c && c.correct)!.lettre]));
    expect(noteComplementsLyon(bonnes)).toBe(39);
  });
});

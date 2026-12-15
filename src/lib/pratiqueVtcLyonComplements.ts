import type { VersionQuizLyon } from '@/lib/pratiqueVtcLyonVersion';
import { QUESTIONS_AJOUT_LYON } from '@/lib/pratiqueVtcLyonFusion';

/**
 * Accès d'ENTRAÎNEMENT aux questions 100–138 du quiz Lyon pour un apprenant resté
 * sur les 99 questions d'origine (quiz déjà remis). Affichage seul : aucune écriture,
 * aucune obligation, aucun effet sur le seuil serveur (99), les jalons ou les réponses.
 * Liste nominative décidée par le dirigeant ; ne jamais l'élargir sans son accord.
 */
export const ACCES_COMPLEMENTS_LYON: ReadonlySet<string> = new Set([
  '4fba8b6d-a872-46da-89a4-ed79b1bdf2d1', // Raphaël CLERC — accord du 15/12/2026
]);

export function complementsLyonVisibles(p: { moduleId: number; version: VersionQuizLyon | null; apprenantId?: string | null }): boolean {
  return p.moduleId === 8 && p.version === 'initiale' && !!p.apprenantId && ACCES_COMPLEMENTS_LYON.has(p.apprenantId);
}

export const QUESTIONS_COMPLEMENTS_LYON = QUESTIONS_AJOUT_LYON;

/** Nombre de bonnes réponses : une seule lettre attendue par question, exactement la bonne. */
export function noteComplementsLyon(reponses: Record<number, string | undefined>): number {
  return QUESTIONS_COMPLEMENTS_LYON.filter(q => q.choix.some(c => 'correct' in c && c.correct && reponses[q.id] === c.lettre)).length;
}

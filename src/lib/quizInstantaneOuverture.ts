/**
 * Instantané SERVEUR des questions d'un quiz, pris à l'ouverture de la tentative d'origine.
 * Le navigateur n'envoie jamais de liste : il reçoit celle du serveur et la compare à l'écran.
 *
 * Branché UNIQUEMENT sur les quiz ordinaires du module 2 listés ci-dessous (migration
 * 2026-12-02-quiz-instantane-module2) : leur liste serveur reproduit exactement l'affichage.
 * Ce filtre n'est qu'un aiguillage d'appel : l'autorité est la table serveur
 * quiz_instantane_exercices. Quiz 2/7, 2/62, 2/72 ajoutés par 0315 ; Bilans 4 et 9 (100–106) par 0317 ; 9/203, 9/204, 27/250, 27/251 par 0319 (sélection canonique TAXI).
 */
import { supabase } from "@/integrations/supabase/client";

export const INSTANTANE_OUVERTURE_ACTIF = true;

/** Quiz dont l'instantané serveur est prouvé identique à l'affichage (module → exercices). */
export const QUIZ_INSTANTANE_CLASSES: Readonly<Record<number, readonly number[]>> = {
  // 7 et 72 : liste serveur lue dans la banque commune affichée (0315) ; 62 : clés supprimées non comptées.
  2: [1, 2, 3, 4, 5, 6, 7, 50, 60, 61, 62, 72, 80, 81, 82],
  // Bilans projetés (0316/0317) : liste construite par le serveur depuis les cours, parité exacte
  // IDs/ordre/corrigés avec projeterBilanDepuisCours ; 203/204/250/251 : historique = sélection
  // nationale 64+34 / locale 105 (selectBilanNationalDisplayRows), comme l'écran (0319).
  4: [100, 101, 102, 103, 104, 105, 106],
  9: [100, 101, 102, 103, 105, 203, 204],
  27: [250, 251],
  // VA (29 : 103/105 supprimés à l'écran, jamais couverts) et FC 81/82 (Bilan parent 4/9 comme
  // buildFcBilanModuleFromParent ; 82/203–204 = JSON brut du parent, sans sélection canonique) (0321) ;
  // 82/104 = Développement commercial défini dans le code (référence versionnée serveur, 0323).
  29: [104, 106],
  81: [100, 102, 104, 106],
  82: [100, 102, 203, 204, 104],
};

export function quizSousInstantane(moduleId: number, exoId: number | string): boolean {
  return INSTANTANE_OUVERTURE_ACTIF && (QUIZ_INSTANTANE_CLASSES[moduleId]?.includes(Number(exoId)) ?? false);
}

export const MESSAGE_INSTANTANE_NON_CONFORME =
  "Les questions de ce quiz ont été mises à jour. Vos réponses sont conservées : rechargez la page puis validez à nouveau.";
export const MESSAGE_INSTANTANE_INCOMPLET =
  "Une ou plusieurs questions n'ont pas de réponse. Répondez à toutes les questions puis validez.";

export type VerificationRemise = { ok: true } | { ok: false; etape: string; message: string };

/**
 * Juste avant la remise d'origine : le serveur (re)donne SA liste ; l'écran doit montrer exactement
 * celle-ci et chaque question doit avoir une réponse. Rien n'est écrit ici ; la note est recalculée
 * par le serveur lors de la remise.
 */
export async function verifierInstantaneAvantRemise(p: {
  apprenantId: string; exerciceId: string; exoId: number | string;
  idsAffiches: string[]; reponses: Record<string, unknown>;
}): Promise<VerificationRemise> {
  const r = await ouvrirInstantaneQuiz(p.apprenantId, p.exerciceId);
  if (r.etat === "regle_precedente") return { ok: true };
  if (r.etat === "erreur") return { ok: false, etape: "instantane_indisponible", message: r.message };
  if (!affichageConformeInstantane(p.idsAffiches, r.questionIds)) {
    return { ok: false, etape: "instantane_non_conforme", message: MESSAGE_INSTANTANE_NON_CONFORME };
  }
  if (questionsSansReponse(p.exoId, r.questionIds, p.reponses).length > 0) {
    return { ok: false, etape: "instantane_incomplet", message: MESSAGE_INSTANTANE_INCOMPLET };
  }
  return { ok: true };
}

export type ResultatOuverture =
  | { etat: "ok"; questionIds: string[]; empreinte: string }
  | { etat: "regle_precedente" } // tentative antérieure ou quiz non couvert : règle déjà en place
  | { etat: "erreur"; message: string; reessayable: true };

export const MESSAGE_INSTANTANE_INDISPONIBLE =
  "La liste des questions n'a pas pu être confirmée par le serveur. Vos réponses sont conservées : réessayez.";

export async function ouvrirInstantaneQuiz(apprenantId: string, exerciceId: string): Promise<ResultatOuverture> {
  if (!/^module_\d+_exo_\d+$/.test(exerciceId)) return { etat: "regle_precedente" };
  try {
    const { data, error } = await (supabase as any).rpc("ouvrir_quiz_instantane", {
      _apprenant_id: apprenantId,
      _exercice_id: exerciceId,
    });
    if (error) {
      if (error.code === "P0571" || error.code === "P0572") return { etat: "regle_precedente" };
      return { etat: "erreur", message: MESSAGE_INSTANTANE_INDISPONIBLE, reessayable: true };
    }
    const ligne = Array.isArray(data) ? data[0] : data;
    const ids = ligne?.question_ids;
    if (!Array.isArray(ids) || ids.length === 0 || typeof ligne?.empreinte !== "string") {
      return { etat: "erreur", message: MESSAGE_INSTANTANE_INDISPONIBLE, reessayable: true };
    }
    return { etat: "ok", questionIds: ids.map(String), empreinte: ligne.empreinte };
  } catch {
    return { etat: "erreur", message: MESSAGE_INSTANTANE_INDISPONIBLE, reessayable: true };
  }
}

/** L'écran doit montrer exactement l'instantané serveur (même ensemble, sans doublon). */
export function affichageConformeInstantane(affiches: string[], instantane: string[]): boolean {
  const a = affiches.map(String);
  if (new Set(a).size !== a.length || a.length !== instantane.length) return false;
  const s = new Set(instantane.map(String));
  return a.every((id) => s.has(id));
}

/** Questions de l'instantané sans réponse dans la remise (clé `${exo}-${question}`). */
export function questionsSansReponse(exoId: string | number, instantane: string[], reponses: Record<string, unknown>): string[] {
  const vide = (v: unknown): boolean =>
    v == null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.every(vide)) ||
    (typeof v === "object" && !Array.isArray(v) && Object.values(v as object).every(vide));
  return instantane.filter((id) => vide(reponses[`${exoId}-${id}`]));
}

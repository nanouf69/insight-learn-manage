/**
 * Périmètre SERVEUR de la copie initiale remise (quiz module 2 et Bilans sous instantané).
 *
 * Lit uniquement les identifiants/versions des questions de la génération d'instantané figée
 * au moment de la remise : la plus haute génération créée au plus tard à `submitted_at`
 * (même règle que quiz_instantane_remises_non_prouvees). Jamais la projection courante,
 * jamais les corrigés (colonne `corriges` non demandée). Lecture seule, RLS propriétaire/admin.
 */
import { supabase } from "@/integrations/supabase/client";
import { quizSousInstantane } from "@/lib/quizInstantaneOuverture";

export type PerimetreServeur =
  | { etat: "ok"; questionIds: string[]; versions: string[]; generation: number }
  | { etat: "regle_precedente" } // copie antérieure à l'instantané : périmètre de l'archive / de ses clés
  | { etat: "erreur" };          // lecture impossible : périmètre non vérifiable

export type LigneInstantane = {
  exercice_id: string; generation: number; created_at: string;
  question_ids: (string | number)[] | null; question_versions?: (string | number)[] | null;
};

/** Choix pur : génération figée à la remise ; aucune ⇒ règle précédente ; date de remise inconnue ⇒ erreur. */
export function generationFigeeALaRemise(lignes: LigneInstantane[], exerciceId: string, submittedAt: string | null | undefined): PerimetreServeur {
  const candidates = lignes.filter(l => l.exercice_id === exerciceId);
  if (!submittedAt || Number.isNaN(Date.parse(submittedAt))) return candidates.length > 0 ? { etat: "erreur" } : { etat: "regle_precedente" };
  const t = Date.parse(submittedAt);
  const avant = candidates.filter(l => Date.parse(l.created_at) <= t).sort((a, b) => b.generation - a.generation)[0];
  if (!avant) return { etat: "regle_precedente" };
  if (!Array.isArray(avant.question_ids) || avant.question_ids.length === 0) return { etat: "erreur" };
  return {
    etat: "ok", generation: avant.generation,
    questionIds: avant.question_ids.map(String),
    versions: Array.isArray(avant.question_versions) ? avant.question_versions.map(String) : [],
  };
}

/** Lit les instantanés des copies remises sous instantané ; toute erreur ⇒ « erreur » pour ces quiz. */
export async function lirePerimetresServeur(
  apprenantId: string, moduleId: number,
  remises: { exoId: number; submittedAt: string | null | undefined }[],
): Promise<Record<number, PerimetreServeur>> {
  const couvertes = remises.filter(r => quizSousInstantane(moduleId, r.exoId));
  const out: Record<number, PerimetreServeur> = {};
  if (!apprenantId || couvertes.length === 0) return out;
  const ids = couvertes.map(r => `module_${moduleId}_exo_${r.exoId}`);
  try {
    const { data, error } = await (supabase as any).from("quiz_instantanes_ouverture")
      .select("exercice_id, generation, created_at, question_ids, question_versions")
      .eq("apprenant_id", apprenantId).in("exercice_id", ids)
      .order("generation", { ascending: false });
    if (error || !Array.isArray(data)) { couvertes.forEach(r => { out[r.exoId] = { etat: "erreur" }; }); return out; }
    couvertes.forEach(r => { out[r.exoId] = generationFigeeALaRemise(data as LigneInstantane[], `module_${moduleId}_exo_${r.exoId}`, r.submittedAt); });
  } catch {
    couvertes.forEach(r => { out[r.exoId] = { etat: "erreur" }; });
  }
  return out;
}

export const MESSAGE_PERIMETRE_NON_VERIFIABLE =
  "Liste des questions de votre copie remise non vérifiable (lecture du serveur impossible). Votre copie et votre note sont intactes ; la liste des réponses à corriger peut être incomplète. Rechargez la page.";

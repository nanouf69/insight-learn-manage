import { supabase } from "@/integrations/supabase/client";
import { blockLearnerWrite } from "@/lib/learnerPreviewGuard";
import { EVENEMENT_SUIVI_RAFRAICHIR, type LigneSuiviSemaine, type MessageSuivi } from "@/lib/suiviPedagogique";

/** Messages de suivi visibles par l'apprenant. Le serveur crée ici le message dû (2e échec), jamais le navigateur. */
export async function lireMesMessagesSuivi(apprenantId: string): Promise<MessageSuivi[]> {
  const { data, error } = await supabase.rpc("suivi_pedagogique_mes_messages", { p_apprenant: apprenantId });
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as unknown as MessageSuivi[];
}

/**
 * Fin d'une reprise « Refaire les fausses » : transmet le décompte au serveur (ajout seul).
 * Jamais bloquant : une erreur ne change ni les réponses ni la validation de l'élève.
 */
export function signalerRepriseTerminee(p: { apprenantId: string; exerciceId: string; corrigees: number; fausses: number }): void {
  try {
    if (!p.apprenantId || !(p.fausses >= 1) || p.corrigees < 0 || p.corrigees > p.fausses) return;
    if (blockLearnerWrite("suivi_pedagogique_reprise")) return;
    void supabase.rpc("suivi_pedagogique_reprise_terminee", {
      p_apprenant: p.apprenantId, p_exercice_id: p.exerciceId, p_corrigees: p.corrigees, p_fausses: p.fausses,
    }).then(({ error }) => {
      if (error) { console.warn("[suivi pédagogique] reprise non enregistrée", error.code); return; }
      if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENEMENT_SUIVI_RAFRAICHIR));
    }, () => undefined);
  } catch { /* jamais bloquant */ }
}

/** Tableau de bord : apprenants en difficulté depuis `depuis` (administrateurs). Une erreur remonte : jamais « personne » par défaut. */
export async function lireSuiviSemaine(depuis: Date): Promise<LigneSuiviSemaine[]> {
  const { data, error } = await supabase.rpc("suivi_pedagogique_semaine_v2", { p_depuis: depuis.toISOString() });
  if (error) throw error;
  return (data ?? []) as unknown as LigneSuiviSemaine[];
}

/** « Vu, traité » : le serveur enregistre la date et le nom du formateur ; renvoie le nombre de lignes ajoutées. */
export async function marquerVuTraite(items: { apprenant_id: string; exercice_id: string; ref: string }[]): Promise<number> {
  if (items.length === 0) return 0;
  const { data, error } = await supabase.rpc("suivi_pedagogique_marquer_vu", {
    p_items: items.map((i) => ({ apprenant_id: i.apprenant_id, exercice_id: i.exercice_id, ref: i.ref })),
  });
  if (error) throw error;
  if (typeof data !== "number") throw new Error("Traitement non confirmé par le serveur.");
  return data;
}

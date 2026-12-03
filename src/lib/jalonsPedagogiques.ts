import { supabase } from "@/integrations/supabase/client";
import { lirePresencesAdministratives } from './heuresValideesAdmin';
import { FORMATION_MODULES } from "@/components/cours-en-ligne/modules-config";
import { fetchPratiqueSlotDetails } from "@/lib/pratiqueSlots";
import { assemblerCalculJalons, type CalculJalons, type CompletionCalc } from "@/lib/jalonsCalculCore";
import { idsActivites } from "@/lib/jeuxPedagogiques";
import { chargerEtatCompletionServeur } from "@/lib/etatCompletionServeur";
import { exigerEtatServeurConcordant } from "@/lib/moduleProgressionReadModel";
import { activitesDispenseesPourParcours } from "@/lib/exceptionsModulesEleve";
import { modulesAttribuesDashboard, modulesExigesDashboard, resolveFormationId } from "@/lib/parcoursModulesDashboard";
import type { GelFinAcces } from "@/lib/releveJalonsGel";
import {
  INTRO_IDS,
  MODULES_FILIERE,
  PRATIQUE_PHYSIQUE,
  avecJalonPratique,
  filiereDuParcours,
  type Filiere,
} from "@/lib/jalonsPonderes";

export const FORMATIONS_JALONS_ELEARNING = new Set(["vtc-e", "taxi-e", "ta-e", "va-e"]);
/** Exclusion demandée par l'utilisateur (16/10/2026) : ce dossier garde l'ancien calcul, aucun changement. */
const EXCLUS_PARCOURS_ATTRIBUE = new Set(["c0844007-b999-4385-9665-918e5077c3b5"]);
/**
 * Exemption nominative demandée par l'utilisateur (16/10/2026) : Thierno Diallo n'a jamais eu
 * la fin de formation (50–53) attribuée ni visible ; elle n'est plus exigée pour lui seul.
 * Aucune validation fictive : pratique et autres jalons restent exigés sur preuve.
 */
export const EXEMPTION_FORMALITES_NON_ATTRIBUEES = new Set(["8313311b-3d05-4057-a8f8-3b4f7d64db46"]);
export function parcoursAvecExemptionFormalites(apprenantId: string, parcours: number[], attribues: readonly number[]) {
  if (!EXEMPTION_FORMALITES_NON_ATTRIBUEES.has(apprenantId)) return parcours;
  return parcours.filter((id) => !(id >= 50 && id <= 53) || attribues.includes(id));
}

export function formationJalonsElearning(typeApprenant?: string | null, formationChoisie?: string | null) {
  const type = String(typeApprenant ?? "").toLowerCase().trim();
  const formation = String(formationChoisie ?? "").toLowerCase().trim();
  if (FORMATIONS_JALONS_ELEARNING.has(type)) return type;
  if (FORMATIONS_JALONS_ELEARNING.has(formation)) return formation;
  return null;
}

export type JalonCompletion = CompletionCalc;

/** Modules à lire pour un parcours (même liste pour le calcul actuel et le calcul figé). */
export function modulesDuCalcul(key: string) {
  const filiere = filiereDuParcours(key) as Filiere;
  const parcoursInitial = FORMATION_MODULES[key].modules.map((module) => module.id);
  const parcours = avecJalonPratique(parcoursInitial);
  const ids = [...new Set([...MODULES_FILIERE[filiere].filter((id) => id > 0), ...parcoursInitial.filter((id) => INTRO_IDS.has(id)), 26, 32, 34])];
  return { filiere, parcoursInitial, parcours, ids };
}

/**
 * Relevé figé : le calcul COMPLET (volumes, poids, durées, résultat) est
 * calculé et enregistré côté serveur au moment du gel. Ici on le LIT seulement :
 * aucune lecture ne recalcule ni ne crée de version. Absent = indisponible.
 */
export async function lireCalculFige(gel: GelFinAcces): Promise<CalculJalons & { calculFige: { methode: string; code: string; calcule_le: string } }> {
  const { data, error } = await supabase.from("releve_jalons_calcul_fige" as any)
    .select("calcul, methode, code_ref, created_at").eq("gel_id", gel.id).maybeSingle();
  if (error) throw error;
  const row = data as any;
  if (!row?.calcul) throw new Error("Calcul figé pas encore enregistré par le serveur pour ce relevé : indisponible (aucun recalcul).");
  return { ...(row.calcul as CalculJalons), gelId: gel.id, calculFige: { methode: row.methode, code: row.code_ref, calcule_le: row.created_at } };
}

export async function chargerCalculJalons(params: {
  apprenantId: string;
  typeApprenant?: string | null;
  formationChoisie?: string | null;
  completions?: JalonCompletion[];
  /** Relevé figé à la fin des accès : lecture du calcul figé serveur uniquement. */
  gel?: GelFinAcces | null;
}) {
  if (params.gel) return lireCalculFige(params.gel);
  const key = formationJalonsElearning(params.typeApprenant, params.formationChoisie);
  if (!key) throw new Error("Formation e-learning non concernée");
  const { filiere, parcoursInitial, parcours, ids } = modulesDuCalcul(key);
  const [{ data: editorRows, error: editorError }, examensModule, moduleDetail, pratiqueDetails, emargementsResult, completionsResult, heuresValideesResult, jeuxResult, affectation, etatsServeur, remisesEB, tentativesEB] = await Promise.all([
    supabase.from("module_editor_state").select("module_id, module_data, deleted_exercices, deleted_cours").in("module_id", ids),
    import("@/components/cours-en-ligne/useLiveExamens"),
    import("@/components/cours-en-ligne/ModuleDetailView"),
    fetchPratiqueSlotDetails(params.apprenantId),
    supabase.from("emargements_fc" as any).select("date_emargement, demi_journee, absent, signature_data_url, masque, signed_at").eq("apprenant_id", params.apprenantId),
    params.completions
      ? Promise.resolve({ data: params.completions, error: null })
      : supabase.from("apprenant_module_completion").select("module_id, status, progress, completed_at, details").eq("apprenant_id", params.apprenantId),
    lirePresencesAdministratives(params.apprenantId).then(data=>({data,error:null})),
    // Jeux du module 8 : seule une ligne serveur completed = true compte (jamais le score local).
    supabase.from("reponses_apprenants").select("exercice_id, completed").eq("apprenant_id", params.apprenantId).in("exercice_id", idsActivites(parcoursInitial).length ? idsActivites(parcoursInitial) : ["__aucune__"]),
    supabase.from("apprenants").select("modules_autorises, type_apprenant, formation_choisie, date_fin_cours_en_ligne").eq("id", params.apprenantId).single(),
    // Verdict serveur unique : mêmes preuves que le compteur élève/CRM/EDOF.
    chargerEtatCompletionServeur(params.apprenantId),
    // Matières d'examens blancs remises (preuve serveur), indépendantes de la note/publication.
    supabase.from("apprenant_quiz_results").select("quiz_type, quiz_id, matiere_id, completed_at").eq("apprenant_id", params.apprenantId).eq("quiz_type", "examen_blanc"),
    supabase.from("exam_attempts_v2" as any).select("exam_id, etat, is_test, finished_at, origine:snapshot->source_historique->>origine").eq("apprenant_id", params.apprenantId),
  ]);
  if (remisesEB.error) throw remisesEB.error;
  if (tentativesEB.error) throw tentativesEB.error;
  if (affectation.error) throw affectation.error;
  const formation = resolveFormationId(affectation.data.type_apprenant, affectation.data.formation_choisie, affectation.data.modules_autorises);
  if (!formation) throw new Error("Parcours indisponible");
  if (jeuxResult.error) throw jeuxResult.error;
  if (editorError) throw editorError;
  if (emargementsResult.error) throw emargementsResult.error;
  if (completionsResult.error) throw completionsResult.error;
  if (heuresValideesResult.error) throw heuresValideesResult.error;
  const examens = await examensModule.fetchLiveExamens();
  // Parcours réel attribué (même règle que l'écran élève, parents/enfants normalisés).
  const modulesAttribues = modulesExigesDashboard(formation, affectation.data.modules_autorises, (completionsResult.data as JalonCompletion[]) ?? [], (affectation.data as any).date_fin_cours_en_ligne).map((m) => m.id);
  const parcoursRetenu = parcoursAvecExemptionFormalites(params.apprenantId, parcours, modulesAttribues);
  const completionsAvecPreuves = exigerEtatServeurConcordant((completionsResult.data as JalonCompletion[]) ?? [], etatsServeur);
  return assemblerCalculJalons({
    key, filiere, parcours: parcoursRetenu, parcoursInitial, editorRows: (editorRows ?? []) as any, examens: examens as any,
    initialDe: (id) => moduleDetail.getInitialModuleContentForVolume(id, params.typeApprenant),
    pratiqueDetails, emargements: (emargementsResult.data as any[]) ?? [], completions: completionsAvecPreuves,
    preuvesHistoriquesLive: true,
    examensBlancsRemises: { remises: (remisesEB.data as any[]) ?? [], tentatives: (tentativesEB.data as any[]) ?? [] },
    heuresValidees: (heuresValideesResult.data as any[]) ?? [],
    jeuxTermines: ((jeuxResult.data as any[]) ?? []).filter((r) => r.completed === true).map((r) => String(r.exercice_id)),
    modulesAttribues: EXCLUS_PARCOURS_ATTRIBUE.has(params.apprenantId) ? null : modulesAttribues,
    activitesDispensees: [...activitesDispenseesPourParcours(modulesAttribuesDashboard(formation, affectation.data.modules_autorises), (completionsResult.data as JalonCompletion[]) ?? [], params.apprenantId)],
  });
}

export const estJalonPratique = (moduleId: number) => moduleId === PRATIQUE_PHYSIQUE;
export { dureeLigne } from "@/lib/jalonsPonderes";

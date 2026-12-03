/**
 * Point d'entrée du calcul figé EXÉCUTÉ CÔTÉ SERVEUR (regroupé dans la fonction
 * `resoudre-releves-gel`). N'utilise que les archives du gel : contenu figé,
 * sources figées, programme du code embarqué dans la fonction déployée.
 */
import { getInitialModuleContentForVolume } from "@/components/cours-en-ligne/ModuleDetailView";
import { loadSavedExamens } from "@/components/cours-en-ligne/ExamensBlancsEditor";
import { assemblerCalculJalons, METHODE_CALCUL_JALONS, type CalculJalons } from "@/lib/jalonsCalculCore";
import { formationJalonsElearning, modulesDuCalcul } from "@/lib/jalonsPedagogiques";
import { pratiqueSlotDetailsDepuisGel } from "@/lib/pratiqueSlots";
import { calculerJalonsPonderes, completionPratique, PRATIQUE_PHYSIQUE } from "@/lib/jalonsPonderes";
import { computePresentielHours } from "@/lib/presentielHours";
import { normaliserHeuresValidees } from "@/lib/heuresValideesAdmin";
import { ACTIVITES_CODE, METHODE_ACTIVITES } from "@/lib/jeuxPedagogiques";

export { METHODE_CALCUL_JALONS };
/** Méthode enregistrée avec chaque NOUVEAU calcul figé (les calculs déjà figés gardent la leur). */
export const METHODE_GEL = `${METHODE_CALCUL_JALONS} + ${METHODE_ACTIVITES}`;
export const METHODE_GEL_PREUVES = `${METHODE_GEL} + module-completion-preuves-v1 + eb-matieres-remises-v1 (gel-v3)`;

/** Nouveau gel v3 : uniquement les verdicts serveur archivés, jamais une lecture en direct. */
export function completionsPreuvesFigees(sources: any): any[] {
  if (!Array.isArray(sources?.preuves_completion)) throw new Error("Source preuves_completion non archivée");
  if (!Array.isArray(sources?.modules_attribues)) throw new Error("Source modules_attribues non archivée");
  if (!Array.isArray(sources?.completions)) throw new Error("Source completions non archivée");
  const etats = new Map(sources.preuves_completion.map((e: any) => [Number(e.module_id), e]));
  return sources.completions.map((row: any) => {
    const etat: any = etats.get(Number(row.module_id));
    if (!etat) throw new Error(`Verdict serveur non archivé pour le module ${row.module_id}`);
    return {
      ...row,
      preuve_serveur: typeof etat.preuve_complete === "boolean" ? etat.preuve_complete : null,
      progress_preuve: etat.progress_effectif == null ? null : Number(etat.progress_effectif),
    };
  });
}

/**
 * Activités du registre terminées d'après les SEULES réponses archivées au gel
 * (reponses_apprenants.completed = true). Archive absente => null (jamais 0 inventé).
 */
export function activitesTermineesDepuisGel(sources: any): string[] | null {
  if (!Array.isArray(sources?.reponses)) return null;
  const ids = new Set(ACTIVITES_CODE.map((a) => a.id));
  return [...new Set(sources.reponses.filter((r: any) => r?.completed === true && ids.has(String(r.exercice_id))).map((r: any) => String(r.exercice_id)))] as string[];
}

export interface LigneContenuFige { empreinte: string; module_id: number; module_data: any; deleted_exercices: any; deleted_cours: any; source_updated_at: string | null }

function lignesFigees(gel: any, contenus: Map<string, LigneContenuFige>, moduleIds: number[]) {
  const out: any[] = [];
  for (const id of [...new Set(moduleIds)]) {
    const emp = gel.contenu?.[String(id)];
    if (!emp) continue; // module sans version enregistrée au gel
    const r = contenus.get(emp);
    if (!r) throw new Error(`Contenu figé manquant (module ${id})`);
    out.push({ module_id: r.module_id, module_data: r.module_data, deleted_exercices: r.deleted_exercices, deleted_cours: r.deleted_cours, updated_at: r.source_updated_at });
  }
  return out;
}

/** Version 1 d'un gel : calcul complet depuis les archives. */
export async function calculerGelInitial(gel: any, apprenant: { type_apprenant?: string | null; formation_choisie?: string | null }, contenus: Map<string, LigneContenuFige>): Promise<CalculJalons> {
  const key = formationJalonsElearning(apprenant.type_apprenant, apprenant.formation_choisie);
  if (!key) throw new Error("Formation e-learning non concernée");
  const s = gel.sources ?? {};
  for (const cle of ["completions", "emargements", "heures_validees"]) if (!Array.isArray(s[cle])) throw new Error(`Source ${cle} non archivée`);
  const { filiere, parcoursInitial, parcours, ids } = modulesDuCalcul(key);
  const examens = await loadSavedExamens(false, async (mids) => lignesFigees(gel, contenus, mids));
  const jeuxTermines = activitesTermineesDepuisGel(s);
  // Date de référence = instant du gel : une activité ajoutée après n'entre jamais dans ce relevé.
  const dateActivites = typeof s.gele_le === "string" ? new Date(s.gele_le).toISOString() : new Date().toISOString();
  const preuvesV3 = gel.methode_version === "gel-v3";
  const completions = preuvesV3 ? completionsPreuvesFigees(s) : s.completions;
  const calcul = assemblerCalculJalons({
    key, filiere, parcours, parcoursInitial, gelId: gel.id,
    editorRows: lignesFigees(gel, contenus, ids), examens: examens as any,
    initialDe: (id) => getInitialModuleContentForVolume(id, apprenant.type_apprenant),
    pratiqueDetails: pratiqueSlotDetailsDepuisGel(s), emargements: s.emargements, completions, heuresValidees: s.heures_validees,
    jeuxTermines: jeuxTermines ?? undefined, dateActivites,
    preuvesHistoriquesLive: preuvesV3 || undefined,
    preuvesFigeesStrictes: preuvesV3 || undefined,
    modulesAttribues: preuvesV3 ? s.modules_attribues : undefined,
    // Futurs gels : matières remises archivées avant l'instant du gel (v2 sans origine archivée non comptées).
    examensBlancsRemises: Array.isArray(s.quiz) ? { remises: s.quiz, tentatives: [], jusquA: typeof s.gele_le === "string" ? new Date(s.gele_le).toISOString() : null } : null,
  });
  // Registre figé avec le calcul (version, unités, dates) : relecture identique même si le code change.
  const registre = ACTIVITES_CODE.filter((a) => a.ajouteeLe <= dateActivites && (!a.retireeLe || a.retireeLe > dateActivites)).map((a) => ({ ...a }));
  const limites = jeuxTermines === null ? [...calcul.limites, "Réponses non archivées au gel : activités du registre non évaluées (indisponible, pas 0)."] : calcul.limites;
  return { ...calcul, limites, registreActivites: { methode: METHODE_ACTIVITES, reference: dateActivites, activites: registre } } as CalculJalons;
}

/**
 * Nouvelle version après un ajout ADMIN d'heures de pratique : volumes, poids,
 * durées et modules non pratiques repris TELS QUELS du calcul figé précédent ;
 * seuls la progression/contribution pratique et les totaux sont recalculés.
 */
export function recalculerPratiqueSeule(base: CalculJalons, gel: any): CalculJalons {
  const s = gel.sources ?? {};
  const { theorieHours, pratiqueMinutes: signee } = computePresentielHours(s.emargements ?? [], pratiqueSlotDetailsDepuisGel(s));
  const hv = normaliserHeuresValidees(s.heures_validees ?? []);
  const validees = Math.round(hv.reduce((t, r) => t + r.heures, 0) * 60);
  const theorie = Math.round(theorieHours * 60);
  const minutes = signee + theorie + validees;
  const completions = [...base.completions.filter((c: any) => Number(c.module_id) !== PRATIQUE_PHYSIQUE), completionPratique(minutes)];
  const resultat = calculerJalonsPonderes(base.filiere, base.parcours, completions, base.poids);
  // Garde : toute ligne non pratique doit rester identique au calcul figé précédent.
  const avant = new Map(base.resultat.lignes.map((l: any) => [l.moduleId, JSON.stringify(l)]));
  for (const l of resultat.lignes as any[]) {
    if (l.moduleId !== PRATIQUE_PHYSIQUE && avant.get(l.moduleId) !== JSON.stringify(l)) throw new Error(`Ligne ${l.moduleId} modifiée par l'ajout pratique : refus`);
  }
  const dates = [...hv.map((r) => r.datePresence).filter(Boolean), base.pratique.dernierePreuve].filter(Boolean).sort() as string[];
  return {
    ...base, gelId: gel.id, completions, resultat,
    pratique: { ...base.pratique, minutes, detail: { pratiqueSignee: signee, theorieSignee: theorie, valideesAdmin: validees },
      progression: Math.max(0, Math.min(100, minutes / 360 * 100)), dernierePreuve: dates.at(-1) ?? null },
  };
}

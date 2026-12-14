import { normaliserHeuresValidees } from "@/lib/heuresValideesAdmin";
import { computePresentielHours, type EmargementRowLike } from "@/lib/presentielHours";
import { construireVolumes } from "@/lib/jalonsVolumes";
import { activitesDuModule, activiteHorsVolume, completionAvecActivites, METHODE_ACTIVITES, type EtatActivites } from "@/lib/jeuxPedagogiques";
import type { PratiqueSlotDetail } from "@/lib/pratiqueSlots";
import type { ModuleContentLite } from "@/lib/volumeModules";
import { liveCompletionEvidence } from "@/lib/moduleCompletionEvidence";
import { progressionExamensBlancs, type RemiseEB, type TentativeEB } from "@/lib/examensBlancsProgression";
import { EXAMENS_BLANCS_FILIERE } from "@/lib/jalonsPonderes";
import {
  calculerJalonsPonderes,
  calculerPoids,
  calculerDureesPrevisionnelles,
  completionPratique,
  GRILLE_DUREES,
  type CompletionLite,
  type Filiere,
} from "@/lib/jalonsPonderes";

/** Version de la méthode de calcul enregistrée avec chaque calcul figé. */
export const METHODE_CALCUL_JALONS = "jalons-calcul v3 — 13/10/2026";
/** Formalités de fin de formation : exigées seulement si attribuées (même liste que l'espace élève). */
export const FORMALITES_IDS = new Set([50, 51, 52, 53, 83, 84]);

export interface CompletionCalc extends CompletionLite { completed_at?: string | null; details?: unknown }

/**
 * Calcul PUR des jalons (aucune lecture de base) : même code pour le calcul
 * actuel (navigateur) et pour le calcul figé côté serveur au moment du gel.
 */
export function assemblerCalculJalons(i: {
  key: string; filiere: Filiere; parcours: number[]; parcoursInitial: number[];
  editorRows: any[]; examens: any[]; initialDe: (id: number) => ModuleContentLite | null;
  pratiqueDetails: PratiqueSlotDetail[]; emargements: any[]; completions: CompletionCalc[]; heuresValidees: any[];
  gelId?: string | null;
  /** Activités du registre terminées (confirmées serveur). Absent = méthode v3 inchangée (calculs figés). */
  jeuxTermines?: string[];
  /** Date de référence des activités (défaut : maintenant). */
  dateActivites?: string;
  /** Explicit current-path waivers, never interpreted as completed answers. */
  activitesDispensees?: readonly string[];
  /** Modules réellement attribués (règle écran élève). Absent = parcours par défaut (calculs figés inchangés). */
  modulesAttribues?: readonly number[] | null;
  /** Explicit live-only evidence guard; absent keeps the frozen/server method unchanged. */
  preuvesHistoriquesLive?: boolean;
  /** Nouveau gel v3 seulement : une preuve indéterminée rend le calcul indisponible, jamais 100 %. */
  preuvesFigeesStrictes?: boolean;
  /** Matières d'examens blancs remises (preuve serveur). Absent = méthode antérieure (calculs figés inchangés). */
  examensBlancsRemises?: { remises: RemiseEB[]; tentatives: TentativeEB[]; jusquA?: string | null } | null;
}) {
  const attribues = i.modulesAttribues?.length ? new Set(i.modulesAttribues) : null;
  const ponderesFiliere = new Set(GRILLE_DUREES[i.filiere].map(([id]) => id));
  // Même liste de modules que l'espace élève : retire les modules PONDÉRÉS et les formalités
  // (50–53, 83, 84) non attribués. Une formalité attribuée reste exigée. Introduction,
  // examens blancs et pratique (jalon virtuel distinct, jamais un module) restent.
  const parcours = attribues
    ? i.parcours.filter((id) => FORMALITES_IDS.has(id) ? attribues.has(id) : (!ponderesFiliere.has(id) || attribues.has(id)))
    : i.parcours;
  // Formalité attribuée et visible chez l'élève mais absente du parcours par défaut : exigée aussi.
  if (attribues) for (const id of FORMALITES_IDS) if (attribues.has(id) && !parcours.includes(id)) parcours.push(id);
  i = { ...i, parcours };
  const volumes = construireVolumes(i.filiere, i.parcoursInitial, i.editorRows as any, i.initialDe, i.examens as any);
  const emargements = (i.emargements ?? []) as EmargementRowLike[];
  // Même présence que le « taux présentiel » : théorie signée + pratique signée
  // + heures validées par un admin (append-only). Aucune ligne n'est modifiée.
  const { theorieHours, pratiqueMinutes: pratiqueSigneeMinutes } = computePresentielHours(emargements, i.pratiqueDetails);
  const heuresValidees = normaliserHeuresValidees(i.heuresValidees ?? []);
  const valideesMinutes = Math.round(heuresValidees.reduce((s, r) => s + r.heures, 0) * 60);
  const theorieMinutes = Math.round(theorieHours * 60);
  const pratiqueMinutes = pratiqueSigneeMinutes + theorieMinutes + valideesMinutes;
  // Le gel par module (activités ajoutées après la validation = acquises) lit la date de
  // validation ENREGISTRÉE ; la preuve serveur est appliquée ensuite sur la ligne recomposée
  // (details + preuve_serveur conservés), donc aucun ancien « completed » contredit n'est restauré.
  let completionsBase = i.completions ?? [];
  let activites: Array<EtatActivites & { methode: string }> = [];
  if (i.jeuxTermines) {
    const termines = new Set(i.jeuxTermines);
    // Tout module du parcours RÉEL ayant des activités dans le registre (aucune liste parallèle).
    for (const [cle, v] of Object.entries(volumes.volumes)) {
      if (!i.parcours.includes(v.moduleId)) continue;
      const lignes = completionsBase.filter((c) => Number(c.module_id) === v.moduleId);
      const row = lignes.find((c) => c.status === "completed") ?? [...lignes].sort((x, y) => (Number(y.progress) || 0) - (Number(x.progress) || 0))[0];
      const acts = activitesDuModule(v.moduleId, i.dateActivites).filter(a => !i.activitesDispensees?.includes(a.id) && !activiteHorsVolume(a, row as any));
      if (!acts.length) continue;
      const r = completionAvecActivites((row ?? { module_id: v.moduleId }) as any, { ...v }, acts, termines);
      // Les séries communes sont distinctes des exercices 7020/7021 : ne jamais
      // inventer un alias ou une réalisation. En live, la validation complète
      // du module 7 par le serveur prime sur ce second compteur d'activités.
      const communesConfirmees = i.preuvesHistoriquesLive && !i.gelId && !i.preuvesFigeesStrictes && v.moduleId === 7
        && row?.status === "completed" && (row as any)?.preuve_serveur === true;
      volumes.volumes[Number(cle)] = { ...v, jeux: acts.reduce((s2, x) => s2 + x.unites, 0) };
      completionsBase = [...completionsBase.filter((c) => Number(c.module_id) !== v.moduleId), {
        ...r.completion,
        ...(communesConfirmees ? { status: "completed", progress: 100 } : {}),
        completed_at: row?.completed_at ?? null,
        details: row?.details,
        preuve_serveur: (row as any)?.preuve_serveur,
        progress_preuve: (row as any)?.progress_preuve,
      } as CompletionCalc];
      activites.push({ ...r.etat, ...(communesConfirmees ? { versionAnterieureValidee: false } : {}), methode: METHODE_ACTIVITES });
    }
  }
  if (i.preuvesFigeesStrictes) {
    for (const row of completionsBase as any[]) {
      if (row?.status !== "completed" || row?.preuve_serveur !== null) continue;
      const volume = Object.values(volumes.volumes).find((v) => Number(v.moduleId) === Number(row.module_id));
      if ((volume?.questions ?? 0) > 0) {
        throw new Error(`Preuves indéterminées au gel pour le module ${row.module_id} : relevé indisponible, jamais 100 %`);
      }
    }
  }
  // Validation enregistrée sans preuve serveur déterminée (module à questions) : jamais un 100 % définitif.
  const preuvesIndeterminees = (completionsBase as any[])
    .filter((row) => row?.status === "completed" && row?.preuve_serveur === null
      && (Object.values(volumes.volumes).find((v) => Number(v.moduleId) === Number(row.module_id))?.questions ?? 0) > 0)
    .map((row) => Number(row.module_id));
  const completionsEffectives = i.preuvesHistoriquesLive ? completionsBase.map(liveCompletionEvidence) : completionsBase;
  let examensBlancs: ReturnType<typeof progressionExamensBlancs> | null = null;
  let completionsEB = completionsEffectives;
  if (i.examensBlancsRemises) {
    const eb = EXAMENS_BLANCS_FILIERE[i.filiere];
    examensBlancs = progressionExamensBlancs(i.examens, eb.type, i.examensBlancsRemises.remises, i.examensBlancsRemises.tentatives, i.examensBlancsRemises.jusquA);
    const ligne = completionsEffectives.find((c) => Number(c.module_id) === eb.moduleId && c.status === "completed");
    if (!ligne) {
      completionsEB = [...completionsEffectives.filter((c) => Number(c.module_id) !== eb.moduleId),
        { module_id: eb.moduleId, status: "in_progress", progress: examensBlancs.progress } as CompletionCalc];
    }
  }
  const completions = [...completionsEB, completionPratique(pratiqueMinutes)];
  const durees = calculerDureesPrevisionnelles(i.filiere, volumes.volumes, attribues);
  const poids = calculerPoids(i.filiere, volumes.volumes, attribues);
  const resultat = calculerJalonsPonderes(i.filiere, i.parcours, completions, poids);
  const datesPratique = [
    ...(emargements as Array<EmargementRowLike & { signed_at?: string | null }>)
      .filter((row) => row.absent !== true && row.masque !== true && Boolean(row.signature_data_url?.trim()))
      .map((row) => row.signed_at || row.date_emargement),
    // Date de présence seulement si réellement saisie (jamais la date de saisie).
    ...heuresValidees.map((r) => r.datePresence),
  ].filter(Boolean).sort();
  return {
    key: i.key,
    gelId: i.gelId ?? null,
    filiere: i.filiere,
    parcours: i.parcours,
    modulesAttribues: attribues ? [...attribues] : null,
    volumes: volumes.volumes,
    limites: [...volumes.limites, ...(examensBlancs?.limites ?? [])],
    pagesNonRecomptees: volumes.pagesNonRecomptees ?? [],
    preuvesIndeterminees,
    examensBlancs,
    provisoire: (volumes.pagesNonRecomptees?.length ?? 0) > 0 || preuvesIndeterminees.length > 0,
    durees,
    poids,
    resultat,
    completions,
    activites,
    jeux: activites[0] ?? null,
    pratique: {
      minutes: pratiqueMinutes,
      detail: { pratiqueSignee: pratiqueSigneeMinutes, theorieSignee: theorieMinutes, valideesAdmin: valideesMinutes },
      progression: Math.max(0, Math.min(100, pratiqueMinutes / 360 * 100)),
      dernierePreuve: datesPratique.at(-1) ?? null,
      source: "Émargements signés + heures validées par l’administration",
    },
  };
}

export type CalculJalons = ReturnType<typeof assemblerCalculJalons>;

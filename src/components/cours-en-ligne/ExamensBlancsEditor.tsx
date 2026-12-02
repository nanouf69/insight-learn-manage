import { signalerContenuModifie } from "@/lib/contenuModifie";
import { freshSessionCall, freshSessionRead, bounded } from "@/lib/sessionRpc";
import { assurerSessionFraiche } from "@/lib/sessionExpiree";
import { useState, useEffect, useRef, useMemo } from "react";
import { captureError } from "@/lib/monitoring/errorLogger";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft, ChevronDown, ChevronRight, Pencil, Trash2, Plus,
  Save, CheckCircle2, X, Clock, Layers, Loader2, ArrowLeftRight, Pause, Play, AlertTriangle
} from "lucide-react";
import { tousLesExamens, getPointsParQuestion, applyOfficialCoefficient, type ExamenBlanc, type Matiere, type Question, type Choix } from "./examens-blancs-data";
import { mergeQuestionsForMatiere, moveQuestionToPosition, normalizeQcmChoiceLetters } from "./examens-blancs-utils";
import { ExamContentUnavailableError, isExamContentUnavailable, EXAM_CONTENT_UNAVAILABLE_MESSAGE } from "./exam-content-integrity";
import { getSeuilEliminatoireAffiche } from "./examens-blancs-scoring";
// Contrôle visuel des anomalies — LECTURE SEULE, aucune correction automatique.
import { detectExamenAnomalies, getCorrectionsMatiere } from "./examens-blancs-anomalies";
import { QuestionImageUpload } from "./QuestionImageUpload";
import {
  applyFournisseurOverridesToExamens,
  FOURNISSEUR_QUIZ_TO_EXAM,
} from "./fournisseur-exam-overrides";
import { getMatiereSyncKey, getExamIdentity } from "./examens-blancs-sync-scope";
import { choisirMatieresModifiees, reconcilierApresSauvegarde, empreinteContenu, remplacerTexteProposition } from "./examens-blancs-persist";
import { diffMatiereForAudit, recordExamAuditEntries, type ExamAuditEntry } from "./examens-blancs-audit";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ColoredTextField } from "./ColoredTextField";
import { FirstPassageProvider, QuestionFirstPassageRate } from "./QuestionFirstPassageRate";
import { AjouterQcmMenu } from "./AjouterQcmMenu";
import { copierQcmPourImport } from "./qcmBilans";
import { AdminExamQuestionCard } from "./AdminExamQuestionCard";
import { publierVersionExamen } from "@/features/noyau-passage/pontV2";
import { controlerVersionPubliee, lireVersions, versionActive, type VersionPubliee } from "@/features/noyau-passage/publicationV2";
import { prochainIdQuestionDisponible } from "./examQuestionIdentity";

// Virtual module_id range for examens blancs: 90000+
// Stable mapping from exam ID → module_id (survives reordering / additions)
export const EXAMEN_BLANC_MODULE_BASE = 90000;

const cloneExamens = (examens: ExamenBlanc[]): ExamenBlanc[] =>
  JSON.parse(JSON.stringify(examens)) as ExamenBlanc[];

// ────────────────────────────────────────────────────────────────────────────
// CRITICAL: No localStorage / in-memory cache.
// Every call to loadSavedExamens() MUST hit the DB so that ALL students
// always see the exact same version of exam data after an admin edit.
// ────────────────────────────────────────────────────────────────────────────

// Historical browser copies are retained but never served as active content.

const EXAM_ID_TO_MODULE_ID: Record<string, number> = {
  // VTC EB1-6
  "EB1": 90000, "EB2": 90001, "EB3": 90002, "EB4": 90003, "EB5": 90004, "EB6": 90005,
  // TAXI EB1-6
  "EB1-TAXI": 90006, "EB2-TAXI": 90007, "EB3-TAXI": 90008, "EB4-TAXI": 90009, "EB5-TAXI": 90010, "EB6-TAXI": 90011,
  // TA EB1-6
  "eb1-ta": 90012, "eb2-ta": 90018, "eb3-ta": 90019, "eb4-ta": 90020, "eb5-ta": 90021, "eb6-ta": 90022,
  // VA EB1-6
  "eb1-va": 90013, "eb2-va": 90023, "eb3-va": 90024, "eb4-va": 90025, "eb5-va": 90026, "eb6-va": 90027,
  // Bilans
  "bilan-taxi": 90014, "bilan-vtc": 90015, "bilan-ta": 90016, "bilan-va": 90017,
};

export function getModuleIdForExamId(examId: string): number {
  return EXAM_ID_TO_MODULE_ID[examId] ?? (EXAMEN_BLANC_MODULE_BASE + 100 + Math.abs(hashCode(examId)));
}

// Version du schéma d'édition attendue par le serveur. Un onglet chargé avec
// une version antérieure voit ses écritures refusées côté base de données.
export const EXAM_EDITOR_SCHEMA_VERSION = "2";

export function describeExamGuardError(error: unknown): string | null {
  const msg = String((error as { message?: string } | null)?.message ?? "");
  if (msg.includes("exam_editor_outdated")) {
    return "Cette page d'administration est obsolète. Rechargez-la avant de modifier les examens.";
  }
  if (msg.includes("exam_cross_number_propagation")) {
    return "Écriture refusée par le serveur : ce contenu reproduit celui d'un AUTRE numéro d'examen. Les examens N°1 à N°6 doivent rester distincts.";
  }
  if (msg.includes("exam_identity_mismatch") || msg.includes("exam_unknown_module")) {
    return "Écriture refusée : l'examen visé ne correspond pas à son identité officielle (filière + numéro).";
  }
  if (msg.includes("exam_identity_incomplete")) {
    return "Écriture refusée : identité incomplète (matière ou question sans identifiant stable).";
  }
  if (msg.includes("exam_write_origin_missing")) {
    return "Écriture refusée : origine de la modification non journalisée.";
  }
  return null;
}

async function logExamWriteRefusal(moduleId: number, origine: string, error: unknown): Promise<void> {
  try {
    await supabase.from("exam_content_write_log").insert({
      module_id: moduleId,
      action: "ecriture_contenu",
      origine,
      statut: "refuse",
      motif_refus: String((error as { message?: string } | null)?.message ?? "inconnu").slice(0, 500),
      editor_schema_version: EXAM_EDITOR_SCHEMA_VERSION,
    });
  } catch {}
}

function isStaleModuleEditorStateError(error: unknown): boolean {
  const maybeError = error as { code?: string; message?: string } | null | undefined;
  const msg = String(maybeError?.message ?? "");
  return maybeError?.code === "P0409" || msg.includes("stale_module_editor_state_write");
}


/**
 * Référence serveur d'un module, lue AVEC son contenu dans la même requête.
 * - string : updated_at de la ligne dont le contenu est affiché ;
 * - null   : non-existence explicitement vérifiée par une lecture réussie (création) ;
 * - undefined : référence non vérifiée → aucune écriture.
 */
export type ReferenceServeurModule = string | null | undefined;

export class ReferenceServeurNonVerifieeError extends Error {
  constructor(moduleId: number) {
    super(`Référence serveur non vérifiée pour le module ${moduleId} : aucune écriture envoyée. Rechargez l'éditeur ; votre saisie reste affichée.`);
    this.name = "ReferenceServeurNonVerifieeError";
  }
}

export async function saveExamModuleWithCas({
  moduleId,
  moduleData,
  expectedUpdatedAt,
}: {
  moduleId: number;
  moduleData: Record<string, unknown>;
  expectedUpdatedAt: ReferenceServeurModule;
}): Promise<string> {
  // Garde AVANT toute écriture : jamais d'appel avec une référence inconnue
  // (le serveur sauterait alors le contrôle de version) ni de date locale.
  if (expectedUpdatedAt === undefined) throw new ReferenceServeurNonVerifieeError(moduleId);
  const { data, error } = await supabase.rpc("save_module_editor_state", {
    p_module_id: moduleId,
    p_module_data: moduleData as any,
    p_deleted_cours: [] as any,
    p_deleted_exercices: [] as any,
    p_source_fingerprint: null,
    p_expected_updated_at: expectedUpdatedAt,
  });

  if (error) throw error;
  const ackUpdatedAt = (Array.isArray(data) ? data[0]?.updated_at : (data as any)?.updated_at) ?? null;
  // Succès seulement après relecture serveur du contenu réellement enregistré.
  const relu = await supabase
    .from("module_editor_state")
    .select("module_data, updated_at")
    .eq("module_id", moduleId)
    .maybeSingle();
  if (relu.error || !relu.data) {
    throw new Error("Relecture serveur impossible : l'enregistrement n'est pas confirmé.");
  }
  if (empreinteContenu((relu.data.module_data as any)?.matieres) !== empreinteContenu((moduleData as any)?.matieres)) {
    const e = new Error("stale_module_editor_state_write: la relecture serveur ne correspond pas au contenu envoyé");
    (e as any).code = "P0409";
    throw e;
  }
  signalerContenuModifie(moduleId);
  const reference = relu.data.updated_at ?? ackUpdatedAt;
  if (!reference) throw new Error("Relecture serveur sans date de version : l'enregistrement n'est pas confirmé.");
  return reference;
}

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}

// Build reverse lookup
const MODULE_ID_TO_EXAM_ID: Record<number, string> = {};
for (const [eid, mid] of Object.entries(EXAM_ID_TO_MODULE_ID)) {
  MODULE_ID_TO_EXAM_ID[mid] = eid;
}

export function getExamenModuleId(examIndex: number): number {
  // Legacy compat — prefer getModuleIdForExamId
  return EXAMEN_BLANC_MODULE_BASE + examIndex;
}

// VTC exams are at indices 0-5, TAXI exams at 6-11 in tousLesExamens
// TAXI exams share their first 5 matières with VTC exams
const VTC_COUNT = 6;
const TAXI_OFFSET = 6;

/**
 * Repair missing `correct` flags on QCM choices by falling back to the
 * original source data when the saved data has lost them.
 */
function repairCorrectFlags(examens: ExamenBlanc[], notify: boolean = false): void {
  const source = tousLesExamens;
  for (let i = 0; i < examens.length && i < source.length; i++) {
    const ex = examens[i];
    const srcEx = source[i];
    for (let mi = 0; mi < ex.matieres.length && mi < srcEx.matieres.length; mi++) {
      const mat = ex.matieres[mi];
      const srcMat = srcEx.matieres[mi];
      if (mat.id !== srcMat.id) continue;
      const savedCorrectCount = mat.questions.filter(
        q => q?.type === "QCM" && Array.isArray(q.choix) && q.choix.some(c => c.correct === true)
      ).length;
      const srcCorrectCount = srcMat.questions.filter(
        q => q?.type === "QCM" && Array.isArray(q.choix) && q.choix.some(c => c.correct === true)
      ).length;
      // Only repair when ALL correct flags are lost (serialization bug), not admin edits
      if (srcCorrectCount > 0 && savedCorrectCount === 0) {
        console.log(`[ExamRepair] Restoring correct flags for exam ${ex.id}, matière ${mat.id}: ${savedCorrectCount} → ${srcCorrectCount}`);
        // VISIBLE trace: this auto-repair silently rewrote correct-answer flags.
        // Surface it in the UI (admin editor only — never to a student) so it's
        // never a mystery "the answer changed itself".
        if (notify) {
          try {
            toast.warning(
              `⚠️ Réparation automatique déclenchée sur "${ex.titre || ex.id}" / ${mat.nom} : ` +
              `les bonnes réponses avaient toutes disparu, elles ont été restaurées depuis l'original. ` +
              `Si vous aviez fait une modification récente sur cette matière, vérifiez-la.`,
              { duration: 15000 },
            );
          } catch {}
        }
        for (const q of mat.questions) {
          if (q?.type !== "QCM" || !Array.isArray(q.choix)) continue;
          const srcQ = srcMat.questions.find(sq => sq.id === q.id);
          if (!srcQ || srcQ?.type !== "QCM" || !Array.isArray(srcQ.choix)) continue;
          for (const c of q.choix) {
            const srcC = srcQ.choix?.find(sc => sc.lettre === c.lettre);
            if (srcC) {
              c.correct = srcC.correct === true ? true : undefined;
            }
          }
        }
      }
    }
  }
}

/**
 * Sync the 5 common matières from VTC exams to TAXI exams.
 * VTC is the source of truth for the common subjects.
 */
function syncVtcTaxiMatieres(examens: ExamenBlanc[]): void {
  for (let n = 0; n < VTC_COUNT; n++) {
    const vtcIdx = n;
    const taxiIdx = TAXI_OFFSET + n;
    if (vtcIdx >= examens.length || taxiIdx >= examens.length) continue;
    const vtcEx = examens[vtcIdx];
    const taxiEx = examens[taxiIdx];
    const vtcCommon = JSON.parse(JSON.stringify(vtcEx.matieres.slice(0, 5))) as Matiere[];
    taxiEx.matieres = [...vtcCommon, ...taxiEx.matieres.slice(5)];
  }
}

// Offsets in tousLesExamens: VTC=0-5, TAXI=6-11, TA=12-17, VA=18-23
const TA_OFFSET = 12;
const VA_OFFSET = 18;

/**
 * Sync F(V) and G(V) from VTC exams to VA exams.
 * VA exams only have 2 matières (F(V) at index 0, G(V) at index 1)
 * which correspond to VTC matières at indices 5 and 6.
 */
function syncVtcVaMatieres(examens: ExamenBlanc[]): void {
  for (let n = 0; n < VTC_COUNT; n++) {
    const vtcIdx = n;
    const vaIdx = VA_OFFSET + n;
    if (vtcIdx >= examens.length || vaIdx >= examens.length) continue;
    const vtcEx = examens[vtcIdx];
    const vaEx = examens[vaIdx];
    if (!vtcEx.matieres[5] || !vtcEx.matieres[6]) continue;
    // Deep clone F(V) and G(V) from VTC into VA
    const fv = JSON.parse(JSON.stringify(vtcEx.matieres[5])) as Matiere;
    const gv = JSON.parse(JSON.stringify(vtcEx.matieres[6])) as Matiere;
    vaEx.matieres = [fv, gv];
  }
}

/**
 * Sync F(T) and G(T) from TAXI exams to TA exams.
 * TA exams only have 2 matières (F(T) at index 0, G(T) at index 1)
 * which correspond to TAXI matières at indices 5 and 6.
 */
function syncTaxiTaMatieres(examens: ExamenBlanc[]): void {
  for (let n = 0; n < VTC_COUNT; n++) {
    const taxiIdx = TAXI_OFFSET + n;
    const taIdx = TA_OFFSET + n;
    if (taxiIdx >= examens.length || taIdx >= examens.length) continue;
    const taxiEx = examens[taxiIdx];
    const taEx = examens[taIdx];
    if (!taxiEx.matieres[5] || !taxiEx.matieres[6]) continue;
    // Deep clone F(T) and G(T) from TAXI into TA
    const ft = JSON.parse(JSON.stringify(taxiEx.matieres[5])) as Matiere;
    const gt = JSON.parse(JSON.stringify(taxiEx.matieres[6])) as Matiere;
    taEx.matieres = [ft, gt];
  }
}

/**
 * RÈGLE MATIÈRE PARTAGÉE : une matière identique (même `id`) présente dans
 * plusieurs examens/bilans doit contenir exactement les mêmes questions et les
 * mêmes réponses partout.
 *
 * Version de référence = LA DERNIÈRE MODIFICATION RÉELLE de la matière,
 * peu importe l'examen dans lequel elle a été faite. On compare donc en
 * priorité `matiere._editedAt` (posé uniquement quand le contenu change :
 * question, choix, bonne réponse, ajout, suppression, barème) et NON la date
 * d'enregistrement du module entier. Enregistrer un examen sans modifier la
 * matière ne change donc jamais sa version de référence.
 *
 * Repli historique : si aucune copie ne porte `_editedAt` (contenus anciens),
 * on retombe sur la date d'écriture du module. Une copie horodatée gagne
 * toujours face à une copie non horodatée : on ne remet jamais
 * automatiquement une ancienne version par-dessus une version plus récente.
 */
type MatiereRank = { stamped: boolean; ts: number };

/**
 * Compare le CONTENU d'une matière en ignorant l'horodatage `_editedAt`,
 * pour qu'un simple ré-enregistrement ne soit jamais pris pour une modification.
 */
export function isSameMatiereContent(a: unknown, b: unknown): boolean {
  const strip = (m: any) => {
    if (!m || typeof m !== "object") return m;
    const { _editedAt, ...rest } = m as Record<string, unknown>;
    return rest;
  };
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}


function getMatiereRank(m: Matiere, moduleTs: number): MatiereRank {
  const stampedAt = (m as any)?._editedAt ? Date.parse((m as any)._editedAt) : NaN;
  if (Number.isFinite(stampedAt)) return { stamped: true, ts: stampedAt };
  return { stamped: false, ts: moduleTs };
}

function isRankNewer(candidate: MatiereRank, current: MatiereRank): boolean {
  // Une version horodatée (modification réelle connue) prime toujours sur une
  // version sans horodatage, dont on ignore la vraie date de modification.
  if (candidate.stamped !== current.stamped) return candidate.stamped;
  return candidate.ts > current.ts;
}

export function reconcileSharedMatieres(
  examens: ExamenBlanc[],
  savedAtByExamIdx: Record<number, number>,
): void {
  // La clé de partage inclut OBLIGATOIREMENT le numéro d'examen :
  // VTC N°1 / TAXI N°1 / VA N°1 se partagent, jamais N°1 avec N°2…N°6.
  const best = new Map<string, { rank: MatiereRank; matiere: Matiere }>();
  examens.forEach((ex, idx) => {
    const moduleTs = savedAtByExamIdx[idx] ?? 0;
    (ex.matieres ?? []).forEach((m) => {
      if (!m?.id) return;
      const key = getMatiereSyncKey(ex.id, m.id);
      const rank = getMatiereRank(m, moduleTs);
      const current = best.get(key);
      if (!current || isRankNewer(rank, current.rank)) best.set(key, { rank, matiere: m });
    });
  });

  examens.forEach((ex, idx) => {
    const moduleTs = savedAtByExamIdx[idx] ?? 0;
    ex.matieres = (ex.matieres ?? []).map((m) => {
      if (!m?.id) return m;
      const winner = best.get(getMatiereSyncKey(ex.id, m.id));
      if (!winner || winner.matiere === m) return m;
      if (!isRankNewer(winner.rank, getMatiereRank(m, moduleTs))) return m;
      return JSON.parse(JSON.stringify(winner.matiere)) as Matiere;
    });
  });
}


/**
 * Trace technique ANONYME du chargement des examens : version du code, phase,
 * état de session (stable/changée/absente), résultat des lectures, route.
 * Aucun nom, identifiant, e-mail, jeton ni réponse. Ne bloque jamais.
 */
type TraceChargement = {
  phase: string;
  session: "stable" | "changee" | "absente";
  premiere: "vide" | "erreur" | "non_lue";
  relecture: "non" | "vide" | "erreur" | "trouve";
};
export function tracerChargementExamens(t: TraceChargement): void {
  try {
    let build = "inconnu";
    try { build = String(import.meta.url).split("/").pop()?.split("?")[0] || "inconnu"; } catch { /* ignore */ }
    const route = typeof window !== "undefined" ? window.location.pathname : "";
    void captureError({
      message: `[ExamensEditor:trace] ${t.phase} session=${t.session} premiere=${t.premiere} relecture=${t.relecture}`,
      level: t.relecture === "vide" ? "error" : "warning",
      source: "examens-chargement",
      anonyme: true,
      context: { build, route, ...t },
    });
  } catch { /* le suivi ne doit jamais casser le chargement */ }
}

// Load saved exam overrides from DB — NO CACHE, always fresh from DB
const tracerLectureAvecJournal = tracerChargementExamens;
export async function loadSavedExamens(
  notifyRepairs: boolean = false,
  /** Relevé figé : lignes lues dans le contenu figé à la fin des accès (jamais le contenu actuel). */
  lireLignesFigees?: (moduleIds: number[]) => Promise<Array<{ module_id: number; module_data: any; updated_at: string | null }>>,
  lectureSeuleSansJournal = false,
  /** Rempli avec la référence updated_at lue DANS LA MÊME requête que le contenu (null = absence vérifiée). */
  references?: Record<number, string | null>,
): Promise<ExamenBlanc[]> {
  if (lireLignesFigees) return fusionnerExamensFiges(await lireLignesFigees(cloneExamens(tousLesExamens).map((ex) => getModuleIdForExamId(ex.id))));
  return loadSavedExamensActuels(notifyRepairs, undefined, lectureSeuleSansJournal, references);
}

/** Même fusion que la version active, à partir de lignes figées : aucune lecture de la base. */
async function fusionnerExamensFiges(rows: Array<{ module_id: number; module_data: any; updated_at: string | null }>): Promise<ExamenBlanc[]> {
  if (!rows.length) throw new ExamContentUnavailableError("Contenu figé des examens blancs indisponible");
  return loadSavedExamensActuels(false, rows);
}

async function loadSavedExamensActuels(notifyRepairs: boolean, lignesFigees?: Array<{ module_id: number; module_data: any; updated_at: string | null }>, sansJournal = false, references?: Record<number, string | null>): Promise<ExamenBlanc[]> {
  const tracerChargementExamens = (t: TraceChargement) => { if (!sansJournal) tracerLectureAvecJournal(t); };
  const examens = cloneExamens(tousLesExamens);
  // Date réelle de dernière écriture Admin enregistrée par la base : sert de
  // référence de comparaison quand une question ne porte pas de marqueur de date.
  let adminLastWriteAt: string | null = null;
  let compteLecture: string | undefined;
  
  
  try {
    // Sans session, la base renvoie 0 ligne (droits) : ce n'est PAS une version
    // manquante. On refuse proprement sans journaliser une fausse anomalie.
    if (!lignesFigees) await assurerSessionFraiche();
    const { data: sess } = lignesFigees ? { data: { session: { user: null } } as any } : await bounded(supabase.auth.getSession());
    if (!sess?.session) {
      tracerChargementExamens({ phase: "verification", session: "absente", premiere: "non_lue", relecture: "non" });
      const e = new ExamContentUnavailableError("Session absente : reconnexion nécessaire");
      (e as any).sessionAbsente = true;
      throw e;
    }
    // Compte de départ (comparé en mémoire seulement, jamais journalisé).
    const compteDepart = sess.session.user?.id ?? null;
    compteLecture = compteDepart ?? undefined;
    const moduleIds = examens.map((ex) => getModuleIdForExamId(ex.id));
    const lireVersions = () => supabase
      .from("module_editor_state")
      .select("module_id, module_data, updated_at")
      .order("updated_at", { ascending: true })
      .in("module_id", moduleIds);
    let { data, error } = lignesFigees ? { data: lignesFigees as any[], error: null as any } : await freshSessionRead(lireVersions, compteDepart ?? undefined);
    
    if (error) {
      tracerChargementExamens({ phase: "premiere_lecture", session: "stable", premiere: "erreur", relecture: "non" });
      console.error("[ExamensEditor] Lecture refusée", { code: error.code, origine: "versions-actives" });
      // AUCUN REPLI : jamais de contenu statique ni de copie par position.
      throw new ExamContentUnavailableError(`Lecture des versions indisponible (${error.code ?? 'réseau/droits'}): ${error.message}. Réessayez après reconnexion.`);
    }

    if (!data || data.length === 0) {
      // 0 ligne : vérifier que la MÊME connexion est toujours valide. Une
      // réponse vide n'est jamais une preuve d'absence si la session a
      // disparu ou changé (autre onglet, autre élève sur la tablette).
      let compteActuel: string | null = null;
      try {
        const { data: u } = await bounded(supabase.auth.getUser());
        compteActuel = u?.user?.id ?? null;
      } catch { compteActuel = null; }
      if (!compteActuel || (compteDepart && compteActuel !== compteDepart)) {
        const etat = compteActuel ? "changee" : "absente";
        tracerChargementExamens({ phase: "verification_apres_vide", session: etat, premiere: "vide", relecture: "non" });
        const e = new ExamContentUnavailableError("Session expirée ou changée : reconnexion nécessaire");
        (e as any).sessionAbsente = true;
        throw e;
      }
      // La vérification a pu renouveler le jeton : la première lecture est
      // alors partie avec l'ancien. Une seule relecture (lecture seule) ;
      // toujours 0 ligne → vraie alerte conservée.
      const relecture = await freshSessionRead(lireVersions, compteActuel);
      // La connexion doit être restée la même pendant la relecture.
      let sessionFinale = false;
      let compteFinal: string | null = null;
      try {
        const { data: s2 } = await bounded(supabase.auth.getSession());
        sessionFinale = !!s2?.session;
        compteFinal = s2?.session?.user?.id ?? null;
      } catch { sessionFinale = false; }
      if (!sessionFinale || compteFinal !== compteActuel) {
        tracerChargementExamens({ phase: "relecture", session: sessionFinale ? "changee" : "absente", premiere: "vide", relecture: relecture.error ? "erreur" : (relecture.data?.length ? "trouve" : "vide") });
        const e = new ExamContentUnavailableError("Session expirée ou changée : reconnexion nécessaire");
        (e as any).sessionAbsente = true;
        throw e;
      }
      if (relecture.error) {
        tracerChargementExamens({ phase: "relecture", session: "stable", premiere: "vide", relecture: "erreur" });
        console.error("[ExamensEditor] Error loading saved exams:", relecture.error);
        throw new ExamContentUnavailableError(relecture.error.message);
      }
      data = relecture.data;
      if (!data || data.length === 0) {
        tracerChargementExamens({ phase: "relecture", session: "stable", premiere: "vide", relecture: "vide" });
        // Constat 01/12 23:18 : compte élève dont le dossier est supprimé (droits de lecture
        // retirés) → 0 ligne alors que les versions existent. Ce n'est jamais une preuve
        // d'absence : aucun enregistrement, aucune initialisation ; message de diagnostic sûr.
        throw new ExamContentUnavailableError("Aucune version active lisible pour ce compte (droits d'accès ou dossier inactif). Aucune version n'a été modifiée : reconnectez-vous avec le bon compte ou contactez l'administrateur.");
      }
      tracerChargementExamens({ phase: "relecture", session: "stable", premiere: "vide", relecture: "trouve" });
    }

    if (references && !lignesFigees && data) {
      // Lecture réussie : chaque module lu porte sa référence ; un module absent
      // de cette réponse est une non-existence vérifiée (null).
      for (const id of moduleIds) references[id] = null;
      for (const row of data as any[]) {
        if (row?.updated_at) references[row.module_id] = row.updated_at;
        else delete references[row.module_id];
      }
    }

    if (data && data.length > 0) {
      // Build moduleId → exam index lookup
      const moduleIdToIdx: Record<number, number> = {};
      examens.forEach((ex, i) => { moduleIdToIdx[getModuleIdForExamId(ex.id)] = i; });
      const savedAtByExamIdx: Record<number, number> = {};

      for (const row of data) {
        const idx = moduleIdToIdx[row.module_id];
        if (idx === undefined || idx < 0 || idx >= examens.length || !row.module_data) continue;
        savedAtByExamIdx[idx] = row.updated_at ? new Date(row.updated_at).getTime() : 0;
        if (row.updated_at && (!adminLastWriteAt || Date.parse(row.updated_at) > Date.parse(adminLastWriteAt))) {
          adminLastWriteAt = row.updated_at;
        }
        const saved = row.module_data as unknown as ExamenBlanc;
        if (saved.matieres && Array.isArray(saved.matieres)) {
          const normalizeQuestionType = (value: unknown) => String(value ?? "").trim().toUpperCase();
          const normalizeQuestionText = (value: unknown) =>
            String(value ?? "")
              .trim()
              .replace(/\s+/g, " ")
              .toLowerCase();

          const normalizeChoicesSignature = (value: unknown) => {
            if (!Array.isArray(value)) return "[]";
            return JSON.stringify(
              value.map((choice, index) => ({
                lettre: String(choice?.lettre ?? String.fromCharCode(65 + index)).trim().toUpperCase(),
                texte: normalizeQuestionText(choice?.texte),
                correct: Boolean(choice?.correct ?? choice?.correcte),
              }))
            );
          };

          const buildQuestionSignature = (question: any) => {
            const type = normalizeQuestionType(question?.type);
            const enonce = normalizeQuestionText(question?.enonce);

            if (type === "QCM") {
              const choices = normalizeChoicesSignature(question?.choix);
              if (enonce || choices !== "[]") return `${type}::${enonce}::${choices}`;
            } else {
              const reponseQrc = normalizeQuestionText(question?.reponseQRC);
              const motsCles = Array.isArray(question?.reponses_possibles)
                ? question.reponses_possibles
                    .map((item: unknown) => normalizeQuestionText(item))
                    .filter(Boolean)
                    .sort()
                    .join("|")
                : "";
              if (enonce || reponseQrc || motsCles) return `${type}::${enonce}::${reponseQrc}::${motsCles}`;
            }

            const numericId = Number(question?.id);
            return `${type}::id:${Number.isFinite(numericId) ? numericId : "na"}`;
          };

          const deduplicateQuestions = (questions: any[]): Question[] => {
            const seen = new Set<string>();
            const deduped: Question[] = [];

            questions.forEach((question) => {
              const signature = buildQuestionSignature(question);
              if (seen.has(signature)) return;
              seen.add(signature);
              deduped.push(question as Question);
            });

            return deduped;
          };

          // FIX: include enonce to prevent cross-exam collisions
          const getQuestionKey = (value: any) => {
            const id = Number(value?.id);
            const type = normalizeQuestionType(value?.type);
            const enonce = normalizeQuestionText(value?.enonce);
            if (enonce) return `${id}::${type}::${enonce}`;
            return `${id}::${type}`;
          };

          const sourceMatieres = examens[idx].matieres;
          const mergedMatieres = saved.matieres.map((savedMat) => {
            const sourceMat = sourceMatieres.find(sm => sm.id === savedMat.id);
            if (sourceMat) {
              const sourceQuestions = Array.isArray(sourceMat.questions) ? sourceMat.questions : [];
              const savedQuestions = Array.isArray(savedMat.questions) ? savedMat.questions : [];

              // Build lookup maps from SOURCE questions (keyed by key and by id)
              const sourceByKey = new Map<string, any>();
              const sourceById = new Map<number, any[]>();

              sourceQuestions.forEach((srcQ) => {
                const key = getQuestionKey(srcQ);
                sourceByKey.set(key, srcQ);
                const numericId = Number(srcQ?.id);
                if (!Number.isNaN(numericId)) {
                  const current = sourceById.get(numericId) ?? [];
                  current.push(srcQ);
                  sourceById.set(numericId, current);
                }
              });

              // Use mergeQuestionsForMatiere: saved is source of truth,
              // deleted questions are NOT re-added from source.
              const mergedQuestions = mergeQuestionsForMatiere(sourceQuestions, savedQuestions);

              const merged = {
                ...sourceMat,
                ...savedMat,
                questions: deduplicateQuestions(mergedQuestions),
              };
              // Saved (admin edit) takes priority; fall back to source if saved is empty
              merged.texteSupport = savedMat.texteSupport || sourceMat.texteSupport;
              merged.texteSource = savedMat.texteSource || sourceMat.texteSource;
              return merged;
            }
            // No matching source matiere — still try to find texteSupport from source by nom
            const fallbackSource = sourceMatieres.find((sm: any) => sm.nom === savedMat.nom);
            if (fallbackSource?.texteSupport && !savedMat.texteSupport) {
              return {
                ...savedMat,
                questions: deduplicateQuestions(Array.isArray(savedMat.questions) ? savedMat.questions : []),
                texteSupport: fallbackSource.texteSupport,
                texteSource: fallbackSource.texteSource,
              };
            }
            return {
              ...savedMat,
              questions: deduplicateQuestions(Array.isArray(savedMat.questions) ? savedMat.questions : []),
            };
          });
          examens[idx] = { ...examens[idx], matieres: mergedMatieres };
        }
      }

      // Une matière identique = une seule source de questions/réponses :
      // la dernière version enregistrée est répliquée partout où la même
      // matière est utilisée (TAXI ↔ TA, VTC ↔ VA, examens blancs ↔ bilans).
      reconcileSharedMatieres(examens, savedAtByExamIdx);
    }
  } catch (err) {
    if (!(err as any)?.sessionAbsente) console.error("[ExamensEditor] Error loading saved exams:", err);
    // AUCUN REPLI : on propage l'échec, aucune question n'est servie.
    if (isExamContentUnavailable(err)) throw err;
    const converted = new ExamContentUnavailableError(err instanceof Error ? err.message : "Lecture impossible");
    if ((err as any)?.sessionAbsente) (converted as any).sessionAbsente = true;
    throw converted;
  }
  
  // Repair any missing correct flags (serialization safety net).
  // NOTE: sync functions are NOT run here after merge — the saved data in DB
  // was already synced during persistExamens. Running sync again would overwrite
  // correctly merged admin edits with stale source data.
  // Coefficients officiels : appliqués APRÈS la fusion avec la base, afin qu'un
  // ancien coefficient enregistré (Gestion 3, Sécurité 2) ne réapparaisse pas.
  // Aucune question, réponse, note ou tentative n'est touchée.
  for (const examen of examens) {
    for (const matiere of examen.matieres ?? []) applyOfficialCoefficient(matiere);
  }

  repairCorrectFlags(examens, notifyRepairs);

  // Réparation technique des lettres de propositions (doublons / lettres
  // manquantes / non alphabétiques) : uniquement A, B, C, D, E par position.
  // Aucun texte, ordre, bonne réponse, type ou point n'est modifié.
  normalizeQcmChoiceLetters(examens);

  // Apply fournisseur (formateur) overrides on top of admin's saved data.
  // The fournisseur portal saves modifications in `quiz_questions_overrides`
  // with quiz_id like "bilan-examen-ta". Without this step, students taking
  // the actual exam blanc would not see the formatrice's modifications.
  if (lignesFigees) return examens; // relevé figé : comptage seulement, aucune lecture actuelle
  try {
    const fournisseurQuizIds = Object.keys(FOURNISSEUR_QUIZ_TO_EXAM);
    const { data: overridesData, error: overrideError } = await freshSessionCall(() => supabase
      .from("quiz_questions_overrides")
      .select("quiz_id, section_id, question_id, enonce, choix, updated_at")
      .in("quiz_id", fournisseurQuizIds)
      .order("updated_at", { ascending: false }), compteLecture);
    if (overrideError) throw new ExamContentUnavailableError('Lecture des corrections indisponible ; aucun contenu de repli.');
    if (overridesData && overridesData.length > 0) {
      applyFournisseurOverridesToExamens(examens, overridesData as any, adminLastWriteAt);
    }
  } catch (err) {
    if (isExamContentUnavailable(err)) throw err;
    throw new ExamContentUnavailableError(err instanceof Error ? err.message : 'Lecture des corrections indisponible');
  }

  return examens;
}

// ===== ÉDITEUR D'UNE QUESTION =====
function QuestionEditor({
  question,
  onSave,
  onDraftChange,
  onDelete,
  onCancel,
  examId,
  hasExistingResponses,
}: {
  question: Question;
  onSave: (q: Question) => void;
  onDraftChange: (q: Question) => void;
  onDelete: () => void;
  onCancel: () => void;
  examId: string;
  hasExistingResponses?: boolean;
}) {
  const [enonce, setEnonce] = useState(question.enonce);
  const [qType, setQType] = useState<"QCM" | "QRC">(question?.type as "QCM" | "QRC" || "QCM");
  const [reponseQRC, setReponseQRC] = useState(question.reponseQRC || "");
  const [motsCles, setMotsCles] = useState((question.reponses_possibles || []).join(", "));
  const [choix, setChoix] = useState<Choix[]>(question.choix ? [...question.choix] : []);
  const [image, setImage] = useState<string | null>(question.image ?? null);

  const toggleType = () => {
    if (qType === "QCM") {
      setQType("QRC");
      // Keep enonce, clear choix, init QRC fields
      if (!reponseQRC) setReponseQRC("");
    } else {
      setQType("QCM");
      // Keep enonce, init default choix if empty
      if (choix.length === 0) {
        setChoix([
          { lettre: "A", texte: "Choix A", correct: true },
          { lettre: "B", texte: "Choix B" },
        ]);
      }
    }
  };

  const buildUpdatedQuestion = (): Question => {
    const updated: Question = {
      ...question,
      type: qType,
      enonce,
      image,
    };

    if (qType === "QRC") {
      updated.reponseQRC = reponseQRC;
      updated.reponses_possibles = motsCles.split(",").map(s => s.trim()).filter(Boolean);
      delete (updated as any).choix;
    } else {
      updated.choix = choix;
      delete (updated as any).reponseQRC;
      delete (updated as any).reponses_possibles;
    }

    return updated;
  };

  // Ouvrir l'éditeur n'est pas une modification : aucun brouillon au montage.
  const draftMountedRef = useRef(false);
  useEffect(() => {
    if (!draftMountedRef.current) { draftMountedRef.current = true; return; }
    onDraftChange(buildUpdatedQuestion());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enonce, reponseQRC, motsCles, choix, qType, image]);

  const handleChoixTexte = (i: number, val: string) => {
    setChoix(prev => prev.map((c, idx) => idx === i ? { ...c, texte: val } : c));
  };

  const handleChoixCorrect = (i: number, val: boolean) => {
    setChoix(prev => prev.map((c, idx) => idx === i ? { ...c, correct: val } : c));
  };

  const handleChoixExplication = (i: number, val: string) => {
    setChoix(prev => prev.map((c, idx) => idx === i ? { ...c, explication: val || undefined } : c));
  };

  const addChoix = () => {
    const lettres = ["A", "B", "C", "D", "E"];
    setChoix(prev => [...prev, { lettre: lettres[prev.length] || String(prev.length + 1), texte: "", correct: false }]);
  };

  const removeChoix = (i: number) => {
    setChoix(prev => prev.filter((_, idx) => idx !== i));
  };

  const handleSave = () => {
    const updated = buildUpdatedQuestion();
    if (hasExistingResponses && qType === "QCM") {
      const originalCorrect = (question.choix ?? [])
        .filter((c) => c?.correct)
        .map((c) => c?.lettre)
        .sort()
        .join(",");
      const newCorrect = choix.filter((c) => c.correct).map((c) => c.lettre).sort().join(",");
      if (originalCorrect !== newCorrect) {
        const confirmed = window.confirm(
          "⚠️ Vous changez la bonne réponse d'une question à laquelle des élèves ont déjà répondu.\n\n" +
          "Cette nouvelle bonne réponse s'appliquera aux prochaines tentatives. " +
          "Les notes déjà enregistrées resteront inchangées.\n\n" +
          "Continuer ?",
        );
        if (!confirmed) return;
      }
    }
    onSave(updated);
  };

  return (
    <div className="border-2 border-primary/30 rounded-lg p-4 bg-primary/5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant={qType === "QCM" ? "default" : "secondary"}>
            {qType} — Q{question.id}
          </Badge>
          <Button size="sm" variant="outline" onClick={toggleType} className="gap-1 h-7 text-xs">
            <ArrowLeftRight className="w-3 h-3" />
            → {qType === "QCM" ? "QRC" : "QCM"}
          </Button>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>
            <X className="w-4 h-4" />
          </Button>
          <Button size="sm" variant="destructive" onClick={onDelete}>
            <Trash2 className="w-3 h-3" />
          </Button>
          <Button size="sm" onClick={handleSave} className="gap-1">
            <Save className="w-3 h-3" />
            Enregistrer
          </Button>
        </div>
      </div>

      {/* Énoncé */}
      <div className="space-y-1">
        <Label className="text-xs font-semibold">Énoncé de la question</Label>
        <ColoredTextField
          value={enonce}
          onChange={setEnonce}
          rows={3}
          className="text-sm"
        />
      </div>

      {/* Image (optionnel) — enregistrement immédiat */}
      <QuestionImageUpload
        image={image}
        context="exam"
        contextId={examId}
        questionId={question.id}
        onImageChange={(newImage) => {
          setImage(newImage);
          // Persistance immédiate en DB sans attendre le bouton Enregistrer
          const updated: Question = { ...buildUpdatedQuestion(), image: newImage };
          onSave(updated);
        }}
      />

      {/* QRC */}
      {qType === "QRC" && (
        <>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Réponse correcte (affichée en correction)</Label>
            <Textarea
              value={reponseQRC}
              onChange={e => setReponseQRC(e.target.value)}
              rows={3}
              className="text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Mots-clés de correction (séparés par des virgules)</Label>
            <Input
              value={motsCles}
              onChange={e => setMotsCles(e.target.value)}
              placeholder="ex: permis de conduire, carte professionnelle"
              className="text-sm"
            />
            <p className="text-xs text-muted-foreground">
              La réponse de l'apprenant devra contenir au moins l'un de ces mots-clés pour être validée.
            </p>
          </div>
        </>
      )}

      {/* QCM */}
      {qType === "QCM" && (
        <div className="space-y-2">
          <Label className="text-xs font-semibold">Choix de réponses</Label>
          {choix.map((c, i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-6 text-xs font-bold text-muted-foreground">{c.lettre}</span>
                <Input
                  value={c.texte}
                  onChange={e => handleChoixTexte(i, e.target.value)}
                  className="text-sm flex-1"
                  placeholder={`Choix ${c.lettre}`}
                />
                <div className="flex items-center gap-1 shrink-0">
                  <input
                    type="checkbox"
                    checked={!!c.correct}
                    onChange={e => handleChoixCorrect(i, e.target.checked)}
                    className="w-4 h-4"
                    title="Bonne réponse"
                  />
                  <span className="text-xs text-foreground">✓</span>
                </div>
                <Button size="sm" variant="ghost" onClick={() => removeChoix(i)}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
              <div className="ml-6">
                <Input
                  value={c.explication || ""}
                  onChange={e => handleChoixExplication(i, e.target.value)}
                  className="text-xs h-7"
                  placeholder="Explication (optionnel, affiché en correction)"
                />
              </div>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addChoix} className="gap-1">
            <Plus className="w-3 h-3" />
            Ajouter un choix
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Compte les lignes dont `column` commence EXACTEMENT par `prefix`.
 *
 * `like('EB1_%')` traite le « _ » comme un joker : « EB1-TAXI » était compté
 * comme appartenant à « EB1 ». On filtre donc côté client sur un vrai
 * `startsWith`. Lecture seule : aucune écriture, aucune donnée modifiée.
 */
async function countRowsWithExactPrefix(
  table: "reponses_apprenants" | "apprenant_quiz_results",
  column: "exercice_id" | "quiz_id",
  prefix: string,
): Promise<number> {
  const { data, error } = await supabase
    .from(table)
    .select(column)
    .like(column, `${prefix}%`)
    .limit(5000);
  if (error) throw error;
  return (data ?? []).filter((row: any) => String(row?.[column] ?? "").startsWith(prefix)).length;
}

// ===== ÉDITEUR D'UNE MATIÈRE =====
function MatiereEditor({
  matiere,
  onChange,
  examTitre,
  examId,
  locked,
  anomalies,
  attendreSauvegarde,
}: {
  matiere: Matiere;
  onChange: (m: Matiere) => void;
  /** Résout avec le résultat de la prochaine sauvegarde confirmée par relecture serveur. */
  attendreSauvegarde?: () => Promise<boolean>;
  examTitre?: string;
  examId: string;
  locked?: boolean;
  /** Anomalies détectées (affichage uniquement — aucune correction automatique). */
  anomalies?: string[];
}) {
  const [expanded, setExpanded] = useState(false);
  const [editingQId, setEditingQId] = useState<number | null>(null);
  const [duree, setDuree] = useState(matiere.duree);
  const [coefficient, setCoefficient] = useState(matiere.coefficient);
  const [noteElim, setNoteElim] = useState(matiere.noteEliminatoire);
  const [noteSur, setNoteSur] = useState(matiere.noteSur);
  const defaultPtsQCM = getPointsParQuestion(matiere.id, "QCM");
  const defaultPtsQRC = getPointsParQuestion(matiere.id, "QRC");
  const [ptsQCM, setPtsQCM] = useState(matiere.ptsQCM ?? defaultPtsQCM);
  const [ptsQRC, setPtsQRC] = useState(matiere.ptsQRC ?? defaultPtsQRC);
  const [editingMeta, setEditingMeta] = useState(false);
  const [confirmDeleteQId, setConfirmDeleteQId] = useState<number | null>(null);
  const [editingTexte, setEditingTexte] = useState(false);
  const [texteDraft, setTexteDraft] = useState(matiere.texteSupport ?? "");
  const [texteSourceDraft, setTexteSourceDraft] = useState(matiere.texteSource ?? "");

  // Le texte support ne concerne que la matière « Capacité d'expression et de
  // compréhension en langue française ».
  const isFrancais = /fran[çc]ais/i.test(matiere.nom ?? "");

  const saveTexteSupport = () => {
    onChange({
      ...matiere,
      texteSupport: texteDraft,
      texteSource: texteSourceDraft || undefined,
      _editedAt: new Date().toISOString(),
    } as Matiere);
    setEditingTexte(false);
    toast.success("Texte support enregistré");
  };

  const saveMeta = () => {
    onChange({ ...matiere, duree, coefficient, noteEliminatoire: noteElim, noteSur, ptsQCM, ptsQRC });
    setEditingMeta(false);
  };

  const questionsSafe = (matiere.questions ?? []).filter(
    (q): q is Question => q != null && q?.type != null,
  );
  const statsQuestions = useMemo(() => (matiere.questions ?? []).filter((q): q is Question => q != null && q.type != null).map(q => ({id:q.id,enonce:q.enonce,type:q.type,choix:q.choix ?? []})), [matiere.questions]);
  const statsEnabled = /^EB[1-6](?:-TAXI)?$/.test(examId) || /^eb[1-6]-ta$/.test(examId);

  const updateQuestion = (updated: Question, closeEditor: boolean) => {
    const updatedAt = new Date().toISOString();
    const manualUpdated = {
      ...updated,
      manually_edited: true,
      _editedAt: updatedAt,
    } as Question & { manually_edited: boolean; _editedAt: string };
    const newQuestions = questionsSafe.map(q => q.id === updated.id ? manualUpdated : q);
    // Le total de la matière suit immédiatement le type réel de chaque question
    // (ex : une QRC requalifiée en QCM passe au barème QCM). Les points des
    // autres questions ne sont jamais redistribués.
    const nouveauTotal = sumPoints(newQuestions);
    if (closeEditor && nouveauTotal > BAREME_CIBLE) {
      toast.warning(`Le barème de cette matière est à ${nouveauTotal}/${BAREME_CIBLE}`);
    }
    onChange({ ...matiere, questions: newQuestions, noteSur: nouveauTotal });
    if (closeEditor) setEditingQId(null);
  };

  const saveQuestionDraft = (updated: Question) => {
    updateQuestion(updated, false);
  };

  const saveQuestion = (updated: Question) => {
    updateQuestion(updated, true);
  };

  const deleteQuestion = (qId: number) => {
    // La suppression ne concerne QUE les prochaines tentatives :
    // - les tentatives avec snapshot gardent leur version figée ;
    // - les tentatives sans snapshot affichent leur note enregistrée, jamais recalculée.
    setConfirmDeleteQId(qId);
  };

  const [checkingBeforeDelete, setCheckingBeforeDelete] = useState(false);

  // Total réel de la matière = somme des points de ses questions, au barème
  // de la matière. Les points des questions existantes ne sont JAMAIS
  // redistribués : chaque question garde la valeur prévue pour son type.
  const sumPoints = (list: Question[]) =>
    list.reduce((acc, q) => acc + getPointsParQuestion(matiere.id, q?.type || "QCM", matiere), 0);
  const totalPoints = sumPoints(questionsSafe);
  const BAREME_CIBLE = 20;
  // Actions recommandées (lecture seule) : rien n'est corrigé automatiquement.
  const corrections = getCorrectionsMatiere(matiere);

  const confirmDelete = async () => {
    if (confirmDeleteQId === null) return;
    const newQuestions = questionsSafe.filter(q => q.id !== confirmDeleteQId);
    onChange({ ...matiere, questions: newQuestions, noteSur: sumPoints(newQuestions) });
    setEditingQId(null);
    setConfirmDeleteQId(null);
    toast.success("Question supprimée avec succès");
  };

  const appendQuestion = (base: Omit<Question, "id">) => {
    const editedAt = new Date().toISOString();
    // Compteur monotone persisté : supprimer le plus grand ID ne le rend plus réutilisable.
    const newId = prochainIdQuestionDisponible({ ...matiere, questions: questionsSafe });
    // Même structure que les questions existantes + marqueurs d'édition Admin.
    const newQ = { ...base, id: newId, manually_edited: true, _editedAt: editedAt } as Question;
    const newQuestions = [...questionsSafe, newQ];
    const nouveauTotal = sumPoints(newQuestions);
    // Le total de la matière est recalculé immédiatement, sans toucher aux
    // points des autres questions. Au-delà du barème prévu, on avertit
    // avant l'enregistrement plutôt que d'ajuster automatiquement.
    if (nouveauTotal > BAREME_CIBLE) {
      toast.warning(`Cet ajout porterait le barème à ${nouveauTotal}/${BAREME_CIBLE}`);
    }
    onChange({ ...matiere, questions: newQuestions, noteSur: nouveauTotal, prochainIdQuestion: newId + 1 });
    setEditingQId(newQ.id);
  };

  const addQuestion = (type: "QCM" | "QRC") => {
    const base: Omit<Question, "id"> = type === "QCM"
      ? { type: "QCM", enonce: "Nouvelle question", choix: [
          { lettre: "A", texte: "Choix A", correct: true },
          { lettre: "B", texte: "Choix B" },
        ]}
      : { type: "QRC", enonce: "Nouvelle question QRC", reponseQRC: "", reponses_possibles: [] };
    appendQuestion(base);
  };

  const importQcm = (source: Question) => {
    setExpanded(true);
    const copie = copierQcmPourImport(source, 0) as Question;
    const { id: _idProvisoire, ...sansId } = copie;
    appendQuestion(sansId);
  };


  const moveQuestion = (qId: number, direction: "up" | "down") => {
    const idx = questionsSafe.findIndex(q => q.id === qId);
    if (idx < 0) return;
    if (direction === "up" && idx === 0) return;
    if (direction === "down" && idx === questionsSafe.length - 1) return;
    const newQuestions = [...questionsSafe];
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    [newQuestions[idx], newQuestions[swapIdx]] = [newQuestions[swapIdx], newQuestions[idx]];
    onChange({ ...matiere, questions: newQuestions });
  };

  const moveQuestionTo = (qId: number, targetIndex: number) => {
    const reordered = moveQuestionToPosition(questionsSafe, qId, targetIndex);
    onChange({ ...matiere, questions: reordered });
  };

  return (
    <>
    <div className="border border-border/60 rounded-xl overflow-hidden shadow-sm bg-card">
      {/* En-tête matière */}
      <div
        className="flex items-center justify-between p-4 bg-gradient-to-r from-muted/30 to-muted/10 cursor-pointer hover:from-muted/50 hover:to-muted/20 transition-all"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          {expanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          <span className="font-bold text-lg">{matiere.nom}{examTitre ? <span className="ml-2 text-sm font-semibold text-muted-foreground">— {examTitre}</span> : null}</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {matiere.duree} min
          </span>
          <span>Coeff. {matiere.coefficient}</span>
          <span className="text-destructive">{"Élim. < "}{getSeuilEliminatoireAffiche(matiere.nom)}/20</span>
          <span>{questionsSafe.length} questions</span>
          <span
            className={
              totalPoints === BAREME_CIBLE
                ? "font-semibold text-emerald-600"
                : totalPoints > BAREME_CIBLE
                  ? "font-semibold text-destructive"
                  : "font-semibold text-amber-600"
            }
            title="Total des points des questions de cette matière"
          >
            Total {totalPoints}/{BAREME_CIBLE}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2"
            onClick={e => { e.stopPropagation(); setEditingMeta(!editingMeta); setExpanded(true); }}
          >
            <Pencil className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* Édition méta */}
      {expanded && editingMeta && (
        <div className="p-4 bg-muted/30 border-b grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Durée (min)</Label>
            <Input type="number" value={duree} onChange={e => setDuree(Number(e.target.value))} className="text-sm h-8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Coefficient</Label>
            <Input type="number" value={coefficient} onChange={e => setCoefficient(Number(e.target.value))} className="text-sm h-8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Note éliminatoire</Label>
            <Input type="number" value={noteElim} onChange={e => setNoteElim(Number(e.target.value))} className="text-sm h-8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Note sur</Label>
            <Input type="number" value={noteSur} onChange={e => setNoteSur(Number(e.target.value))} className="text-sm h-8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Points / QCM</Label>
            <Input type="number" step={0.5} min={0} value={ptsQCM} onChange={e => setPtsQCM(Number(e.target.value))} className="text-sm h-8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Points / QRC</Label>
            <Input type="number" step={0.5} min={0} value={ptsQRC} onChange={e => setPtsQRC(Number(e.target.value))} className="text-sm h-8" />
          </div>
          <div className="col-span-2 md:col-span-4 flex gap-2">
            <Button size="sm" onClick={saveMeta} className="gap-1">
              <Save className="w-3 h-3" />
              Sauvegarder
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditingMeta(false)}>Annuler</Button>
          </div>
        </div>
      )}

      {/* Contrôle visuel des anomalies — informatif uniquement */}
      {anomalies && anomalies.length > 0 && (
        <div className="mx-4 mb-2 mt-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
          <p className="text-sm font-bold text-destructive flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            ANOMALIE — EXAMEN À VÉRIFIER
          </p>
          <ul className="mt-2 space-y-1">
            {anomalies
              .filter((a) => !a.startsWith("À corriger"))
              .map((a, i) => (
                <li key={i} className="text-xs text-destructive">🔴 {a}</li>
              ))}
          </ul>
          <p className="mt-2 text-[11px] text-destructive/70">
            Signalement uniquement : aucune correction automatique n'est effectuée.
          </p>
        </div>
      )}

      {/* Actions recommandées — vert : indique quoi faire, n'exécute rien tout seul */}
      {corrections.length > 0 && (
        <div className="mx-4 mb-4 mt-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-3">
          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">✅ À CORRIGER</p>
          <div className="mt-2 space-y-2">
            {corrections.map((c, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  ✅ À corriger : {c.label}
                </span>
                {c.action === "add" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 border-emerald-500/60 text-emerald-700 dark:text-emerald-300"
                    onClick={() => { setExpanded(true); addQuestion(c.type); }}
                  >
                    <Plus className="w-3 h-3" />
                    Ajouter {c.type === "QCM" ? "un QCM" : "une QRC"}
                  </Button>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-emerald-700/70 dark:text-emerald-300/70">
            Action recommandée uniquement — la matière n'est pas encore conforme.
          </p>
        </div>
      )}

      {/* Ajout de question toujours accessible */}
      <div className="mx-4 mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-muted-foreground">Ajouter une question :</span>
        <AjouterQcmMenu matiereNom={matiere.nom} onNouveau={() => { setExpanded(true); addQuestion("QCM"); }} onImporter={importQcm} />
        <Button size="sm" variant="outline" className="gap-1" onClick={() => { setExpanded(true); addQuestion("QRC"); }}>
          <Plus className="w-3 h-3" />
          Ajouter une QRC
        </Button>
      </div>

      {/* Questions */}
      {expanded && (
        <div className="p-4 space-y-3">
          <FirstPassageProvider moduleId={getModuleIdForExamId(examId)} exerciseId={0} questions={statsQuestions} enabled={statsEnabled} examId={statsEnabled ? examId : undefined} subjectId={matiere.id}>
          {(matiere.texteSupport || isFrancais) && (
            <div className="mb-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <div className="flex items-start justify-between gap-2 mb-2">
                <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wide">📄 Texte support — Français</p>
                {!editingTexte && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs"
                    onClick={() => {
                      setTexteDraft(matiere.texteSupport ?? "");
                      setTexteSourceDraft(matiere.texteSource ?? "");
                      setEditingTexte(true);
                    }}
                  >
                    <Pencil className="w-3 h-3" />
                    Modifier le texte
                  </Button>
                )}
              </div>

              {editingTexte ? (
                <div className="space-y-2">
                  <Textarea
                    value={texteDraft}
                    onChange={(e) => setTexteDraft(e.target.value)}
                    className="min-h-[260px] text-sm leading-relaxed bg-background"
                    placeholder="Saisissez ici le texte support de l'épreuve de français…"
                  />
                  <Input
                    value={texteSourceDraft}
                    onChange={(e) => setTexteSourceDraft(e.target.value)}
                    placeholder="Source du texte (facultatif)"
                    className="text-xs bg-background"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={saveTexteSupport}>Enregistrer le texte</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingTexte(false)}>Annuler</Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Seul le texte support est modifié — les questions, réponses, notes et tentatives restent inchangées.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
                    {matiere.texteSupport || <span className="italic text-muted-foreground">Aucun texte support pour le moment.</span>}
                  </p>
                  {matiere.texteSource && (
                    <p className="text-xs text-muted-foreground mt-2 italic">Source : {matiere.texteSource}</p>
                  )}
                </>
              )}
            </div>
          )}
          {questionsSafe.map((q, qIndex) => (
            <div key={q.id}>
              {editingQId === q.id ? (
                <>
                  {statsEnabled && <QuestionFirstPassageRate questionId={q.id} />}
                  <QuestionEditor
                    question={q}
                    onSave={saveQuestion}
                    onDraftChange={saveQuestionDraft}
                    onDelete={() => deleteQuestion(q.id)}
                    onCancel={() => setEditingQId(null)}
                    examId={examId}
                    hasExistingResponses={locked}
                  />
                </>
              ) : (
                <AdminExamQuestionCard
                  question={q}
                  questionIndex={qIndex}
                  questionCount={questionsSafe.length}
                  matiere={matiere}
                  examTitre={examTitre}
                  statsEnabled={statsEnabled}
                  onEdit={() => setEditingQId(q.id)}
                  onEnonceSave={attendreSauvegarde ? (enonce) => {
                    const attente = attendreSauvegarde();
                    // Same question identity and pencil save pipeline; only the prompt changes.
                    updateQuestion({ ...q, enonce }, false);
                    return attente;
                  } : undefined}
                  onChoixTexteSave={attendreSauvegarde ? (index, texte) => {
                    const attente = attendreSauvegarde();
                    updateQuestion(remplacerTexteProposition(q, index, texte), false);
                    return attente;
                  } : undefined}
                  onMove={(direction) => moveQuestion(q.id, direction)}
                  onMoveTo={(position) => moveQuestionTo(q.id, position)}
                />
              )}
            </div>
          ))}

          {/* Ajouter question */}
          <div className="flex items-center gap-2 pt-2 border-t">
            <span className="text-xs font-semibold text-muted-foreground">+ Ajouter une question :</span>
            <AjouterQcmMenu matiereNom={matiere.nom} onNouveau={() => addQuestion("QCM")} onImporter={importQcm} />
            <Button size="sm" variant="outline" onClick={() => addQuestion("QRC")} className="gap-1">
              <Plus className="w-3 h-3" />
              Ajouter une QRC
            </Button>
          </div>
          </FirstPassageProvider>
        </div>
      )}
    </div>

    <AlertDialog open={confirmDeleteQId !== null} onOpenChange={(open) => { if (!open) setConfirmDeleteQId(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
          <AlertDialogDescription>
            Cette question sera supprimée des prochaines tentatives. Les anciennes notes resteront inchangées. Confirmer ?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={checkingBeforeDelete}>Annuler</AlertDialogCancel>
          <AlertDialogAction onClick={confirmDelete} disabled={checkingBeforeDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {checkingBeforeDelete ? "Vérification..." : "Supprimer"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

// ===== COMPOSANT PRINCIPAL =====
export default function ExamensBlancsEditor({ onBack, defaultExamenId, pausedExamIds, onPauseToggle }: { onBack: () => void; defaultExamenId?: string | null; pausedExamIds?: Set<string>; onPauseToggle?: (examId: string) => void }) {
  const [examens, setExamens] = useState<ExamenBlanc[]>(
    () => JSON.parse(JSON.stringify(tousLesExamens))
  );
  const [examenSelId, setExamenSelId] = useState<string | null>(defaultExamenId || null);
  const [typeFiltre, setTypeFiltre] = useState<"tous" | "TAXI" | "VTC">("tous");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [activeResponsesCount, setActiveResponsesCount] = useState(0);
  const initialLoadDoneRef = useRef(false);
  const lastSavedFingerprintRef = useRef("");
  const lastSavedModuleFingerprintsRef = useRef<Record<number, string>>({});
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingExamSaveRef = useRef<ExamenBlanc[] | null>(null);
  const persistChainRef = useRef<Promise<boolean>>(Promise.resolve(true));
  // Tracks the DB `updated_at` this tab last saw for each module_id (from load or from
  // its own last successful save). Used to detect "another tab/session saved more
  // recently than what this tab knows about" before blindly overwriting it.
  const lastKnownServerUpdatedAtRef = useRef<Record<number, string | null>>({});
  const saveWaitersRef = useRef<Array<(ok: boolean) => void>>([]);
  const attendreSauvegarde = () => new Promise<boolean>((resolve) => {
    let fini = false;
    const done = (ok: boolean) => { if (!fini) { fini = true; resolve(ok); } };
    saveWaitersRef.current.push(done);
    setTimeout(() => done(false), 30000);
  });
  const resoudreAttentes = (ok: boolean) => {
    const w = saveWaitersRef.current.splice(0);
    w.forEach((f) => f(ok));
  };

  const examensFiltres = examens.filter(e => typeFiltre === "tous" || e?.type === typeFiltre);
  const examenSel = examens.find(e => e.id === examenSelId) || null;

  // Contrôle visuel des anomalies — calcul en LECTURE SEULE au rendu.
  // Aucune donnée n'est modifiée, aucune anomalie n'est corrigée automatiquement.
  const anomaliesParExamen = useMemo(() => {
    const map: Record<string, ReturnType<typeof detectExamenAnomalies>> = {};
    for (const ex of examens) {
      if (!ex?.id) continue;
      map[ex.id] = detectExamenAnomalies(ex, examens);
    }
    return map;
  }, [examens]);
  const isLocked = activeResponsesCount > 0;

  const persistExamens = async (sourceExamens: ExamenBlanc[], showSuccessToast = false): Promise<boolean> => {
    const snapshot = JSON.parse(JSON.stringify(sourceExamens)) as ExamenBlanc[];

    persistChainRef.current = persistChainRef.current.then(async () => {
    try {
      // IMPORTANT: no destructive cross-exam sync here.
      // Historically we called syncVtcTaxi/VtcVa/TaxiTa which cloned VTC/TAXI
      // matieres over their TAXI/VA/TA siblings on every save. That silently
      // erased shared-subject edits made on the sibling exam. Each exam is now
      // persisted exactly as edited; propagation, if any, must be an explicit
      // admin action, never a side-effect of Save.
      const synced = JSON.parse(JSON.stringify(snapshot)) as ExamenBlanc[];

      // Lettres de propositions : réparation technique par position (A, B, C…)
      // avant écriture, pour que les doublons ne soient jamais réenregistrés.
      normalizeQcmChoiceLetters(synced);

      // RÈGLE MATIÈRE PARTAGÉE — LIÉE AU NUMÉRO D'EXAMEN :
      // une matière modifiée (ajout, suppression, modification de question,
      // QCM↔QRC, proposition, bonne réponse, explication, image, ordre) est
      // répercutée UNIQUEMENT sur les examens du MÊME NUMÉRO qui utilisent la
      // même matière (VTC N°x ↔ TAXI N°x, VTC N°x ↔ VA N°x, TAXI N°x ↔ TA N°x).
      // Jamais vers un autre numéro d'examen (N°1 ≠ N°2 ≠ … ≠ N°6).
      const auditEntries: ExamAuditEntry[] = [];
      const choix = choisirMatieresModifiees(synced, lastSavedModuleFingerprintsRef.current, getModuleIdForExamId);
      const changedMatieresByKey = choix.modifiees;
      if (choix.perimees.length > 0) {
        console.warn("[ExamensEditor] Copies périmées ignorées (jamais réécrites)", choix.perimees);
      }
      synced.forEach((ex) => {
        const previousFingerprint = lastSavedModuleFingerprintsRef.current[getModuleIdForExamId(ex.id)];
        if (previousFingerprint === undefined) return;
        let previousMatieres: Matiere[] = [];
        try { previousMatieres = JSON.parse(previousFingerprint) as Matiere[]; } catch { return; }
        (ex.matieres ?? []).forEach((m) => {
          if (!m?.id || changedMatieresByKey.get(getMatiereSyncKey(ex.id, m.id)) !== m) return;
          const before = previousMatieres.find((pm) => pm?.id === m.id);
          try { auditEntries.push(...diffMatiereForAudit(ex.id, before, m)); } catch {}
        });
      });
      // Une copie périmée non choisie reprend la version enregistrée de son module
      // (ou la version choisie de la matière partagée) : elle n'est jamais écrite.
      synced.forEach((ex) => {
        const previousFingerprint = lastSavedModuleFingerprintsRef.current[getModuleIdForExamId(ex.id)];
        if (previousFingerprint === undefined) return;
        let previousMatieres: Matiere[] = [];
        try { previousMatieres = JSON.parse(previousFingerprint) as Matiere[]; } catch { return; }
        ex.matieres = (ex.matieres ?? []).map((m) => {
          if (!m?.id || changedMatieresByKey.has(getMatiereSyncKey(ex.id, m.id))) return m;
          if (!choix.perimees.some((p) => p.examId === ex.id && p.matiereId === m.id)) return m;
          return (previousMatieres.find((pm) => pm?.id === m.id) as Matiere) ?? m;
        });
      });

      if (changedMatieresByKey.size > 0) {
        // Horodatage de la modification RÉELLE de la matière : c'est cette date
        // (et non la date d'enregistrement de l'examen) qui détermine ensuite la
        // version de référence dans le MÊME groupe de synchronisation.
        const editedAt = new Date().toISOString();
        changedMatieresByKey.forEach((m) => {
          (m as any)._editedAt = editedAt;
        });
        synced.forEach((ex) => {
          ex.matieres = (ex.matieres ?? []).map((m) => {
            if (!m?.id) return m;
            const updated = changedMatieresByKey.get(getMatiereSyncKey(ex.id, m.id));
            if (!updated || updated === m) return m;
            return JSON.parse(JSON.stringify(updated)) as Matiere;
          });
        });
        // Journal des modifications Admin (best effort, jamais bloquant).
        void recordExamAuditEntries(auditEntries);
      }



      const writeOrigin = showSuccessToast ? "manuel" : "autosave";
      const changedModuleFingerprints: Record<number, string> = {};
      const rows = synced
        .map((ex, i) => {
          const moduleId = getModuleIdForExamId(ex.id);
          const moduleFingerprint = JSON.stringify(ex.matieres ?? []);
          // IDENTITÉ INCOMPLÈTE = AUCUNE SAUVEGARDE.
          // Tant que la référence serveur de cet examen n'est pas connue
          // (chargement non terminé), on n'écrit rien : c'est ce cas qui avait
          // permis une écriture massive non journalisée le 21/09.
          if (lastSavedModuleFingerprintsRef.current[moduleId] === undefined) return null;
          if (!ex.id || !Array.isArray(ex.matieres) || ex.matieres.length === 0) return null;
          const hasChanged = lastSavedModuleFingerprintsRef.current[moduleId] !== moduleFingerprint;

          if (!hasChanged) return null;

          changedModuleFingerprints[moduleId] = moduleFingerprint;
          return {
            module_id: moduleId,
            module_data: {
              id: ex.id,
              matieres: ex.matieres,
              editorSchemaVersion: EXAM_EDITOR_SCHEMA_VERSION,
              writeOrigin,
            } as any,
            deleted_cours: [] as any,
            deleted_exercices: [] as any,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);


      if (rows.length === 0) {
        lastSavedFingerprintRef.current = JSON.stringify(synced);
        if (showSuccessToast) {
          setSaved(true);
          toast.success("✅ Tout est déjà sauvegardé (auto-save actif).");
          setTimeout(() => setSaved(false), 2500);
        }
        return true;
      }

      const moduleIdsToCheck = rows.map((r) => r.module_id);
      const persistedUpdatedAtByModule: Record<number, string> = {};

      for (const row of rows) {
        try {
          persistedUpdatedAtByModule[row.module_id] = await saveExamModuleWithCas({
            moduleId: row.module_id,
            moduleData: row.module_data as Record<string, unknown>,
            expectedUpdatedAt: lastKnownServerUpdatedAtRef.current[row.module_id],
          });

          const examenPublie = synced.find((ex) => getModuleIdForExamId(ex.id) === row.module_id);
          if (examenPublie && !examenPublie.id.startsWith("bilan-")) {
            // Ne jamais activer V2 sur un examen encore legacy (notamment EB3).
            const versions = await lireVersions([examenPublie.id]);
            if (versionActive(versions, examenPublie.id)) {
              const version = await publierVersionExamen(examenPublie, row.module_id) as unknown as VersionPubliee;
              const controle = controlerVersionPubliee(examenPublie, version);
              if (!controle.conforme) {
                throw new Error(`Nouvelle version V2 non conforme après relecture : ${controle.ecarts.join(" ; ")}`);
              }
            }
          }
        } catch (error) {
          console.error("[ExamensEditor] Save error:", error);
          if (persistedUpdatedAtByModule[row.module_id]) {
            toast.error("Le contenu est enregistré dans l'éditeur, mais sa nouvelle version V2 n'a pas pu être confirmée. Ne faites pas commencer une nouvelle tentative avant vérification.", { duration: 15000 });
            return false;
          }
          if (error instanceof ReferenceServeurNonVerifieeError) {
            toast.error(error.message, { duration: 15000 });
          } else if (isStaleModuleEditorStateError(error)) {
            toast.error(
              "Une version plus récente de cet examen existe en base. Rechargez la page avant de ré-enregistrer.",
              { duration: 10000 },
            );
          } else {
            const guard = describeExamGuardError(error);
            if (guard) {
              toast.error(guard, { duration: 15000 });
              void logExamWriteRefusal(row.module_id, writeOrigin, error);
            } else {
              toast.error(`Sauvegarde impossible: ${(error as any)?.message ?? "erreur inconnue"}`);
            }
          }
          return false;
        }

      }

      lastSavedFingerprintRef.current = JSON.stringify(synced);
      lastSavedModuleFingerprintsRef.current = {
        ...lastSavedModuleFingerprintsRef.current,
        ...changedModuleFingerprints,
      };
      for (const moduleId of moduleIdsToCheck) {
        // Jamais de date locale : sans référence relue, le module redevient non vérifié.
        if (persistedUpdatedAtByModule[moduleId]) lastKnownServerUpdatedAtRef.current[moduleId] = persistedUpdatedAtByModule[moduleId];
        else delete lastKnownServerUpdatedAtRef.current[moduleId];
      }

      // RAFRAÎCHISSEMENT D'AFFICHAGE UNIQUEMENT : `synced` contient déjà la
      // version commune propagée sur toutes les matières partagées (celle qui
      // vient d'être enregistrée en base). On le réinjecte dans l'état affiché
      // pour que Gestion montre immédiatement la même version partout, sans
      // fermer/rouvrir l'éditeur. Aucune écriture supplémentaire en base.
      // On ne touche pas à l'état si une édition plus récente est en attente
      // (elle sera enregistrée puis affichée par le prochain cycle).
      // Toujours appliqué, matière par matière : les examens frères reçoivent la
      // version enregistrée ; une saisie faite pendant l'écriture est conservée.
      setExamens((prev) => reconcilierApresSauvegarde(prev, snapshot, synced));

      if (showSuccessToast) {
        setSaved(true);
        toast.success("Examens sauvegardés : les modifications concernent uniquement les nouvelles tentatives. Les copies commencées restent figées.");
        setTimeout(() => setSaved(false), 2500);
      }

      return true;
    } catch (err) {
      console.error("[ExamensEditor] Save failed:", err);
      toast.error("Erreur lors de la sauvegarde");
      return false;
    }
    });

    return persistChainRef.current;
  };

  const handleMatiereChange = (matiereId: string, updated: Matiere) => {
    setExamens(prev => {
      return prev.map((ex) => {
        if (ex.id !== examenSelId) return ex;
        return {
          ...ex,
          matieres: ex.matieres.map((m) =>
            m.id === matiereId ? ({ ...m, ...updated, _editedAt: new Date().toISOString() } as Matiere) : m,
          ),
        };
      });
    });
  };

  // Check for active student responses on the selected exam
  useEffect(() => {
    if (!examenSelId) { setActiveResponsesCount(0); return; }
    const checkActiveResponses = async () => {
      try {
        // Check reponses_apprenants for in-progress or completed responses
        const prefix = `${examenSelId}_`;
        const [repCount, resCount] = await Promise.all([
          countRowsWithExactPrefix("reponses_apprenants", "exercice_id", prefix),
          countRowsWithExactPrefix("apprenant_quiz_results", "quiz_id", prefix),
        ]);
        setActiveResponsesCount(repCount + resCount);
      } catch (err) {
        console.error("[ExamEditor] Error checking active responses:", err);
        setActiveResponsesCount(0);
      }
    };
    checkActiveResponses();
  }, [examenSelId]);


  useEffect(() => {
    const referencesLues: Record<number, string | null> = {};
    loadSavedExamens(true, undefined, false, referencesLues).catch((err) => {
      console.error("[ExamensEditor] Chargement impossible", err);
      toast.error(EXAM_CONTENT_UNAVAILABLE_MESSAGE);
      return null;
    }).then(async (loaded) => {
      if (!loaded) return;
      const loadedExamens: ExamenBlanc[] = loaded as ExamenBlanc[];
      setExamens(loadedExamens);
      lastSavedFingerprintRef.current = JSON.stringify(loadedExamens);
      lastSavedModuleFingerprintsRef.current = loadedExamens.reduce<Record<number, string>>((acc, ex) => {
        acc[getModuleIdForExamId(ex.id)] = JSON.stringify(ex.matieres ?? []);
        return acc;
      }, {});
      // Référence = updated_at lu dans la MÊME requête que le contenu affiché.
      // Pas de seconde lecture : elle pourrait renvoyer une date plus récente
      // que le contenu chargé et autoriser l'écrasement d'une version plus récente.
      lastKnownServerUpdatedAtRef.current = { ...referencesLues };
      initialLoadDoneRef.current = true;
    });
  }, []);

  // Auto-save to backend when admin edits answers/questions
  useEffect(() => {
    if (!initialLoadDoneRef.current) return;

    const currentFingerprint = JSON.stringify(examens);
    if (currentFingerprint === lastSavedFingerprintRef.current) return;

    // RÈGLE : un simple chargement / fusion / rafraîchissement / affichage ne
    // doit JAMAIS réécrire le contenu en base. On n'enregistre que si le
    // contenu réel d'au moins une matière a changé depuis le dernier état connu.
    const hasRealMatiereChange = examens.some((ex) => {
      const moduleId = getModuleIdForExamId(ex.id);
      const known = lastSavedModuleFingerprintsRef.current[moduleId];
      if (known === undefined) return false;
      return known !== JSON.stringify(ex.matieres ?? []);
    });
    if (!hasRealMatiereChange) {
      lastSavedFingerprintRef.current = currentFingerprint;
      return;
    }

    pendingExamSaveRef.current = examens;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      setAutoSaving(true);
      const attentes = saveWaitersRef.current.splice(0);
      const ok = await persistExamens(examens, true);
      attentes.forEach((f) => f(ok));
      pendingExamSaveRef.current = null;
      setAutoSaving(false);
      if (!ok) {
        // persistExamens already shows a toast.error on failure, but make it
        // impossible to miss: the admin must always know if a save failed.
        console.error("[ExamensEditor] Auto-save FAILED — the edit was NOT persisted to the database.");
      }
    }, 800);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [examens]);

  // Flush pending debounced save on browser close
  useEffect(() => {
    const flushPendingExamSave = () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      const pending = pendingExamSaveRef.current;
      if (pending) {
        persistExamens(pending, false);
        pendingExamSaveRef.current = null;
      }
    };

    window.addEventListener("beforeunload", flushPendingExamSave);
    return () => window.removeEventListener("beforeunload", flushPendingExamSave);
  }, []);

  const handleSaveAll = async () => {
    setSaving(true);
    const ok = await persistExamens(examens, true);
    resoudreAttentes(ok);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-background overflow-auto">
      <div className="max-w-[1800px] mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            Retour
          </Button>
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              Éditeur d'examens blancs
            </h2>
            <p className="text-xs text-muted-foreground">Modifiez les questions, réponses, points et durées</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {autoSaving && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              Sauvegarde auto...
            </span>
          )}
          <Button size="sm" onClick={handleSaveAll} className="gap-2" disabled={saving}>
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : saved ? (
              <CheckCircle2 className="w-4 h-4 text-primary" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saving ? "Sauvegarde..." : saved ? "Sauvegardé !" : "Sauvegarder tout"}
          </Button>
        </div>
      </div>

      <div className="space-y-6">
        {/* Barre de sélection des examens - en haut */}
        <div className="space-y-3">
          <div className="flex gap-1">
            {(["tous", "TAXI", "VTC"] as const).map(t => (
              <Button
                key={t}
                size="sm"
                variant={typeFiltre === t ? "default" : "outline"}
                onClick={() => setTypeFiltre(t)}
                className="text-xs"
              >
                {t === "tous" ? "Tous" : t}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {examensFiltres.map(ex => {
              const isBilan = ex.id.startsWith("bilan-");
              return (
                <button
                  key={ex.id}
                  onClick={() => setExamenSelId(ex.id)}
                  className={`text-left p-3 rounded-lg border transition-all min-w-[180px] max-w-[220px] ${
                    examenSelId === ex.id
                      ? "border-primary bg-primary/10 font-semibold"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1">
                      <Badge
                        variant={ex?.type === "TAXI" ? "default" : "secondary"}
                        className="text-xs"
                      >
                        {ex?.type}
                      </Badge>
                      {isBilan && (
                        <Badge className="text-xs bg-primary text-primary-foreground">BILAN</Badge>
                      )}
                    </div>
                    {!isBilan && <span className="text-xs text-muted-foreground">N°{ex.numero}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-1">{ex.titre}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {ex.matieres.reduce((acc, m) => acc + m.questions.length, 0)} questions · {isBilan ? "sans chrono" : `${ex.matieres.reduce((acc, m) => acc + m.duree, 0)}min`}
                  </p>
                  {(() => {
                    const rapport = anomaliesParExamen[ex.id];
                    if (!rapport) return null;
                    const enAnomalie = rapport.matieresEnAnomalie > 0 || !!rapport.totalAnomalie;
                    return enAnomalie ? (
                      <>
                        <p className="mt-1 text-[11px] font-semibold text-destructive">
                          ⚠️ Examen incomplet / anomalie détectée ({rapport.matieresEnAnomalie} matière{rapport.matieresEnAnomalie > 1 ? "s" : ""})
                        </p>
                        {rapport.totalAnomalie && (
                          <p className="mt-0.5 text-[11px] font-semibold text-destructive">
                            🔴 {rapport.totalAnomalie}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-600">✓ Examen conforme</p>
                    );
                  })()}
                  {onPauseToggle && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onPauseToggle(ex.id); }}
                      className={`mt-2 w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                        pausedExamIds?.has(ex.id)
                          ? "bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200"
                          : "bg-muted/50 text-muted-foreground border border-border hover:bg-muted"
                      }`}
                    >
                      {pausedExamIds?.has(ex.id) ? (
                        <><Play className="w-3 h-3" /> Reprendre</>
                      ) : (
                        <><Pause className="w-3 h-3" /> Pause</>
                      )}
                    </button>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Éditeur de l'examen sélectionné - pleine largeur */}
        <div>
          {!examenSel ? (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground border-2 border-dashed rounded-lg">
              <Layers className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">Sélectionnez un examen dans la liste pour l'éditer</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-base">{examenSel.titre}</h3>
                <Badge variant={examenSel?.type === "TAXI" ? "default" : "secondary"}>
                  {examenSel?.type} — N°{examenSel.numero}
                </Badge>
               </div>

              {isLocked && (
                <div className="flex items-start gap-3 p-4 rounded-lg bg-destructive/10 border border-destructive/30">
                  <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-destructive">
                      {activeResponsesCount} réponse(s) élève(s) détectée(s) sur cet examen
                    </p>
                    <p className="text-xs text-destructive/80 mt-1">
                      Les copies V2 commencées conservent leur version figée. Toute modification enregistrée crée une nouvelle version
                      réservée aux futures tentatives ; elle ne recalcule ni les réponses, ni les corrections, ni les notes existantes.
                      Les anciennes copies legacy sans snapshot restent en revue manuelle et ne doivent jamais être reconstruites depuis ce contenu.
                    </p>
                  </div>
                </div>
              )}

              {(() => {
                const rapport = anomaliesParExamen[examenSel.id];
                if (!rapport?.totalAnomalie) return null;
                const manques = examenSel.matieres.flatMap((m) =>
                  getCorrectionsMatiere(m).map((c) => ({ matiere: m.nom ?? m.id, correction: c })),
                );
                return (
                  <div className="space-y-1">
                    <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30">
                      <p className="text-sm font-semibold text-destructive">
                        🔴 {rapport.totalAnomalie}
                      </p>
                    </div>
                    {manques.length > 0 && (
                      <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800">
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">✅ À CORRIGER</p>
                        <ul className="mt-1 space-y-0.5">
                          {manques.map((mq, i) => (
                            <li key={i} className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              {mq.matiere} : {mq.correction.label}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })()}

              {examenSel.matieres.map(m => (
                <MatiereEditor
                  key={m.id}
                  matiere={m}
                  examTitre={`${examenSel.type} — Examen Blanc N°${examenSel.numero}`}
                  examId={examenSel.id}
                  onChange={updated => handleMatiereChange(m.id, updated)}
                  locked={isLocked}
                  anomalies={anomaliesParExamen[examenSel.id]?.parMatiere?.[m.id]}
                  attendreSauvegarde={attendreSauvegarde}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

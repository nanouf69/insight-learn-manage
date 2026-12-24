import { MonChoixPratique } from "@/components/cours-en-ligne/MonChoixPratique";
import { PresenceFormationVtc } from '@/components/cours-en-ligne/PresenceFormationVtc';
import { projeterParcoursSessionFC, type InscriptionFC } from '@/lib/parcoursSessionFC';
import { moduleEmargementPresentiel } from '@/lib/moduleEmargementPresentiel';
import { requestExamExit } from '@/components/cours-en-ligne/ExamExitGuard';
import { useState, useEffect, useCallback, memo, useRef, useMemo } from "react";
import { useNavigate, Navigate, useLocation } from "react-router-dom";
import MonDossierFormation from "@/components/cours-en-ligne/MonDossierFormation";
import PrerequisAdministratifs from "@/components/cours-en-ligne/PrerequisAdministratifs";
import { lireEtatPrerequis, documentsASignaler, masquerFormulairesIntroduction, EVENEMENT_PREREQUIS, verifierSignaturesPrerequis, LIBELLES_PREREQUIS } from "@/lib/prerequisAdministratifs";
import MessagesSuiviPedagogique from "@/components/cours-en-ligne/MessagesSuiviPedagogique";
import { ChangementMotDePasseObligatoire } from "@/components/cours-en-ligne/ChangementMotDePasseObligatoire";
import { isElearningType } from "@/lib/dossierFormation";
import { chargerDernierModulePedagogique, contourModulePedagogique } from '@/lib/dernierModulePedagogique';

// Évite tout va-et-vient infini si un admin est renvoyé ici par erreur :
// on ne tente le retour vers la page d'origine qu'une seule fois par chargement.
let adminRetourOrigineDejaTente = false;

const lireDestinationRetour = (state: unknown): string => {
  const from = (state as { from?: string } | null)?.from;
  if (
    from &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    !from.startsWith("/cours-public") &&
    !from.startsWith("/login")
  ) {
    return from;
  }
  return "/";
};
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LogOut, Target, RotateCcw, ChevronRight, KeyRound, Loader2, AlertTriangle, BookOpen, GraduationCap, TrendingUp, Clock, ArrowRight, Sparkles, CheckCircle2, Lock, Chrome, Smartphone, Tablet, Monitor, UserRound } from "lucide-react";
import { WelcomeBanner } from "@/components/cours-en-ligne/motivation/WelcomeBanner";
import { XPBar } from "@/components/cours-en-ligne/motivation/XPBar";
import { BadgeGrid } from "@/components/cours-en-ligne/motivation/BadgeGrid";
import { buildBadges, calculateXP } from "@/components/cours-en-ligne/motivation/badges-data";
import { toast } from "sonner";
import ModuleDetailView from "@/components/cours-en-ligne/ModuleDetailView";
import ModuleChangeNotificationsBanner from "@/components/cours-en-ligne/ModuleChangeNotificationsBanner";
import BilanFinFormationFCVtc from "@/components/cours-en-ligne/BilanFinFormationFCVtc";
import ExamensBlancsPage from "@/components/cours-en-ligne/ExamensBlancsPage";
import NotesView from "@/components/cours-en-ligne/NotesView";
import StudentHoursTracker from "@/components/cours-en-ligne/StudentHoursTracker";
import { ModulesProgressionEleve, useActivitesTermineesEleve } from "@/components/cours-en-ligne/ModulesProgressionEleve";
import { resolveFormationId, normalizeFormationKey, normalizeModuleIdForDashboard, modulesAttribuesDashboard, modulesExigesDashboard, equipementsTaxiAjoute, DASHBOARD_PARENT_TO_CHILDREN } from "@/lib/parcoursModulesDashboard";
import { progressionModulesEleve } from "@/lib/progressionModulesEleve";
import { compterQuizModule } from "@/lib/moduleQuizCounter";
import { exosSoumisDuModule as exosSoumisDuModuleDashboard } from "@/lib/moduleProgressionReadModel";
import { creerActualisationProgression } from "@/lib/actualisationProgressionEleve";
import { avecEtatServeur, chargerEtatCompletionServeur, type EtatCompletionServeur } from "@/lib/etatCompletionServeur";
import { chargerPreuvesQuizModules, chargerQuestionsServeurModules, chargerReponsesQuizOrigine, projeterProgressionConfirmee } from '@/lib/moduleProgressionReadModel';
import { etatServeurQuizModule, listesQuizModule, moduleConfirmeServeur, type ListesQuiz } from '@/lib/quizStatutListes';
import QuizStatutListes from '@/components/cours-en-ligne/QuizStatutListes';
import { getPendingAnswers } from '@/lib/answerPersistence';
import { exceptionModulesEleve } from "@/lib/exceptionsModulesEleve";
import { activitesModuleEleve, libelleJeux, jeuxRestants, type EtatActivitesModuleEleve } from "@/lib/activitesModuleEleve";
import StudentLogin from "@/components/cours-en-ligne/StudentLogin";
import { useConnexionEleveConfirmee } from "@/hooks/useConnexionEleveConfirmee";
import { FORMATIONS, MODULES_DATA, expandModulesAutorises, type FormationId } from "@/components/cours-en-ligne/formations-data";
import { useLiveExamens } from "@/components/cours-en-ligne/useLiveExamens";
import { buildMatiereLookupKeys, selectLatestAttemptRows } from "@/components/cours-en-ligne/examens-blancs-utils";
import { excludeResultPlaceholders, mergePassageSiblingRows } from "@/components/cours-en-ligne/exam-helpers";
import { isAfterExamReset, latestExamResetCutoffs } from "@/lib/examResetCutoff";
import { supabase } from "@/integrations/supabase/client";
import { safeDateParse } from "@/lib/safeDateParse";
import { sendAdminNotification } from "@/lib/sendAdminNotification";
import { useConnexionTracking } from "@/hooks/useConnexionTracking";
import { usePresenceCheck } from "@/hooks/usePresenceCheck";
import { useInactivityAlert } from "@/hooks/useInactivityAlert";
import { useSessionKeepAlive } from "@/hooks/useSessionKeepAlive";
import { PresenceCheckModal } from "@/components/cours-en-ligne/PresenceCheckModal";
import { IdentityConfirmModal } from "@/components/cours-en-ligne/IdentityConfirmModal";
import { ApprenantChatWidget } from "@/components/chat/ApprenantChatWidget";
import { AlerteStockageNavigateur } from "@/components/cours-en-ligne/AlerteStockageNavigateur";
import { EmargementFCModal, isFormationContinue } from "@/components/cours-en-ligne/EmargementFCModal";
import { SignaturesManquantesDialog, useCreneauxEmargement } from "@/components/cours-en-ligne/SignaturesManquantes";
import { isPresentielType, getExpectedEmargements, type CreneauKey } from "@/lib/agendaSlots";
import { calculerAccesCours } from "@/lib/accesCoursFenetre";
import { lireExtensionAcces } from '@/lib/crmActionsEleve';
import { useQuery } from '@tanstack/react-query';
import { getExpectedPratiqueEmargements } from "@/lib/pratiqueEmargements";
import { maintenantParis } from "@/lib/heureParis";
import { lireFenetresEmargement, fenetresDues, delaiProchaineFenetre, horaireFenetre } from '@/lib/emargementFenetres';
import { choisirFeuilleDue, clesTraitees, cleAuthentification, SuiviOuvertureEmargement } from "@/lib/emargementDu";
import { useAuth } from "@/contexts/AuthContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { setAnswerSaveOwnership, flushOwnAnswerSavesBeforeLogout } from "@/lib/answerPersistence";
import { MesFormations } from "@/components/cours-en-ligne/MesFormations";
import { flushToutesFilesAvantDeconnexion, MESSAGE_DECONNEXION_SUSPENDUE, messageDeconnexionSuspendue } from "@/lib/flushAvantDeconnexion";
import { isLearnerPreviewReadOnly, setLearnerPreviewReadOnly } from "@/lib/learnerPreviewGuard";
import { applyPratiqueUnlockElearning, computeServerCompletedModuleIds, computeUnlockState, getLearnerModuleDisplayState, isModuleLocked as computeIsModuleLocked } from "@/lib/moduleUnlockLogic";
import { appliquerDerogationsModules, lireDerogationsModules } from '@/lib/moduleAccessDerogation';
import { modeExamenBlancStrict } from '@/lib/confirmationPresentielEB';
import {
  fetchModuleCompletions,
  isCompletionDone,
} from "@/lib/moduleCompletion";


import SignalementForm from "@/components/cours-en-ligne/SignalementForm";
const StableModuleDetailView = memo(ModuleDetailView);

const getConnectedDeviceDetails = (userAgent: string | null | undefined) => {
  const ua = userAgent || "";
  const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua));
  const isTablet = isIPad || /Tablet|SM-T|Lenovo TB|Nexus 7|Nexus 9|Android(?!.*Mobile)/i.test(ua);
  const isPhone = !isTablet && /iPhone|Android.*Mobile|Mobile/i.test(ua);

  const os = /iPhone|iPad/.test(ua) || isIPad
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X|Macintosh/.test(ua)
        ? "Mac"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "inconnu";

  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua) && !/Edg\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "navigateur";

  if (isTablet) return { type: "tablette", label: `Tablette ${os}`, browser, Icon: Tablet };
  if (isPhone) return { type: "téléphone", label: `Téléphone ${os}`, browser, Icon: Smartphone };
  return { type: "ordinateur", label: `Ordinateur ${os}`, browser, Icon: Monitor };
};

// ===== LABELS & ORDER synchronized with modules-config.ts =====
const FORMATION_DISPLAY_LABELS: Partial<Record<FormationId, Record<number, string>>> = {
  "vtc": {
    1: "1.INTRODUCTION PRÉSENTIEL",
    2: "2.COURS ET EXERCICES VTC",
    25: "2.COURS ET EXERCICES VTC",
    14: "2.COURS ET EXERCICES VTC",
    15: "2.COURS ET EXERCICES VTC",
    16: "2.COURS ET EXERCICES VTC",
    17: "2.COURS ET EXERCICES VTC",
    18: "2.COURS ET EXERCICES VTC",
    19: "2.COURS ET EXERCICES VTC",
    3: "3.FORMULES",
    4: "4.BILAN EXERCICES VTC",
    35: "5.EXAMENS BLANCS VTC",
    5: "6.BILAN EXAMEN VTC",
    60: "7.SOURCES JURIDIQUES VTC",
    70: "8.FICHES RÉVISIONS VTC",
    8: "9.PRATIQUE VTC",
    83: "10.FEUILLES D'ÉMARGEMENT SIGNÉES VTC",
    50: "11.FIN DE FORMATION VTC",
  },
  "vtc-cours-du-soir": {
    1: "1.INTRODUCTION PRÉSENTIEL",
    2: "2.COURS ET EXERCICES VTC",
    25: "2.COURS ET EXERCICES VTC",
    14: "2.COURS ET EXERCICES VTC",
    15: "2.COURS ET EXERCICES VTC",
    16: "2.COURS ET EXERCICES VTC",
    17: "2.COURS ET EXERCICES VTC",
    18: "2.COURS ET EXERCICES VTC",
    19: "2.COURS ET EXERCICES VTC",
    3: "3.FORMULES",
    4: "4.BILAN EXERCICES VTC",
    35: "5.EXAMENS BLANCS VTC",
    5: "6.BILAN EXAMEN VTC",
    60: "7.SOURCES JURIDIQUES VTC",
    70: "8.FICHES RÉVISIONS VTC",
    8: "9.PRATIQUE VTC",
    83: "10.FEUILLES D'ÉMARGEMENT SIGNÉES VTC",
    50: "11.FIN DE FORMATION VTC",
  },
  "vtc-elearning": {
    26: "1.INTRODUCTION E-LEARNING",
    2: "2.COURS ET EXERCICES VTC",
    25: "2.COURS ET EXERCICES VTC",
    14: "2.COURS ET EXERCICES VTC",
    15: "2.COURS ET EXERCICES VTC",
    16: "2.COURS ET EXERCICES VTC",
    17: "2.COURS ET EXERCICES VTC",
    18: "2.COURS ET EXERCICES VTC",
    19: "2.COURS ET EXERCICES VTC",
    3: "3.FORMULES",
    4: "4.BILAN EXERCICES VTC",
    35: "5.EXAMENS BLANCS VTC",
    5: "6.BILAN EXAMEN VTC",
    60: "7.SOURCES JURIDIQUES VTC",
    70: "8.FICHES RÉVISIONS VTC",
    8: "9.PRATIQUE VTC",
    50: "10.FIN DE FORMATION VTC",
  },
  "taxi": {
    1: "1.INTRODUCTION PRÉSENTIEL",
    10: "2.COURS ET EXERCICES TAXI",
    39: "2.COURS ET EXERCICES TAXI",
    20: "2.COURS ET EXERCICES TAXI",
    21: "2.COURS ET EXERCICES TAXI",
    22: "2.COURS ET EXERCICES TAXI",
    23: "2.COURS ET EXERCICES TAXI",
    24: "2.COURS ET EXERCICES TAXI",
    7: "3.CONNAISSANCES DE LA VILLE TAXI",
    64: "4.ÉQUIPEMENTS TAXI",
    12: "5.CAS PRATIQUE TAXI",
    3: "🔓 FORMULES (libre accès)",
    9: "6.BILAN EXERCICES TAXI",
    13: "7.CONTRÔLE DE CONNAISSANCES TAXI",
    11: "8.BILAN EXAMEN TAXI",
    36: "9.EXAMENS BLANCS TAXI",
    61: "10.SOURCES JURIDIQUES TAXI",
    71: "11.FICHES RÉVISIONS TAXI",
    6: "12.PRATIQUE TAXI",
    84: "13.FEUILLES D'ÉMARGEMENT SIGNÉES TAXI",
    51: "14.FIN DE FORMATION TAXI",
  },
  "taxi-elearning": {
    26: "1.INTRODUCTION E-LEARNING",
    10: "2.COURS ET EXERCICES TAXI",
    39: "2.COURS ET EXERCICES TAXI",
    20: "2.COURS ET EXERCICES TAXI",
    21: "2.COURS ET EXERCICES TAXI",
    22: "2.COURS ET EXERCICES TAXI",
    23: "2.COURS ET EXERCICES TAXI",
    24: "2.COURS ET EXERCICES TAXI",
    7: "3.CONNAISSANCES DE LA VILLE TAXI",
    64: "4.ÉQUIPEMENTS TAXI",
    12: "5.CAS PRATIQUE TAXI",
    3: "6.FORMULES",
    9: "7.BILAN EXERCICES TAXI",
    13: "8.CONTRÔLE DE CONNAISSANCES TAXI",
    11: "9.BILAN EXAMEN TAXI",
    36: "10.EXAMENS BLANCS TAXI",
    61: "11.SOURCES JURIDIQUES TAXI",
    71: "12.FICHES RÉVISIONS TAXI",
    6: "13.PRATIQUE TAXI",
    51: "14.FIN DE FORMATION TAXI",
  },
  "taxi-pour-vtc": {
    31: "1.INTRODUCTION TA",
    40: "2.COURS ET EXERCICES TA",
    7: "3.CONNAISSANCES DE LA VILLE TAXI",
    64: "4.ÉQUIPEMENTS TAXI",
    12: "5.CAS PRATIQUE TAXI",
    3: "🔓 FORMULES (libre accès)",
    27: "6.BILAN EXERCICES TA",
    13: "7.CONTRÔLE DE CONNAISSANCES TAXI",
    28: "8.BILAN EXAMEN TA",
    37: "9.EXAMENS BLANCS TA",
    62: "10.SOURCES JURIDIQUES TA",
    72: "11.FICHES RÉVISIONS TA",
    6: "12.PRATIQUE TAXI",
    84: "13.FEUILLES D'ÉMARGEMENT SIGNÉES TAXI",
    52: "14.FIN DE FORMATION TA",
  },
  "taxi-pour-vtc-elearning": {
    32: "1.INTRODUCTION TA E-LEARNING",
    40: "2.COURS ET EXERCICES TA",
    7: "3.CONNAISSANCES DE LA VILLE TAXI",
    64: "4.ÉQUIPEMENTS TAXI",
    12: "5.CAS PRATIQUE TAXI",
    3: "6.FORMULES",
    27: "7.BILAN EXERCICES TA",
    13: "8.CONTRÔLE DE CONNAISSANCES TAXI",
    28: "9.BILAN EXAMEN TA",
    37: "10.EXAMENS BLANCS TA",
    62: "11.SOURCES JURIDIQUES TA",
    72: "12.FICHES RÉVISIONS TA",
    6: "13.PRATIQUE TAXI",
    52: "14.FIN DE FORMATION TA",
  },
  "vtc-pour-taxi": {
    33: "1.INTRODUCTION VA",
    34: "1.INTRODUCTION VA E-LEARNING",
    41: "2.COURS ET EXERCICES VA",
    3: "3.FORMULES",
    29: "4.BILAN EXERCICES VA",
    30: "5.BILAN EXAMEN VA",
    38: "6.EXAMENS BLANCS VA",
    63: "7.SOURCES JURIDIQUES VA",
    73: "8.FICHES RÉVISIONS VA",
    8: "9.PRATIQUE VTC",
    83: "10.FEUILLES D'ÉMARGEMENT SIGNÉES VTC",
    53: "11.FIN DE FORMATION VA",
  },
  "continue-vtc": {
    81: "1.BILAN EXERCICES FORMATION CONTINUE VTC",
    5: "2.BILAN EXAMEN VTC",
    87: "3.📋 BILAN FIN DE FORMATION CONTINUE VTC",
    83: "4.FEUILLES D'ÉMARGEMENT VTC",
    85: "5.INFORMATIONS FINANCEUR VTC",
    88: "6.🪪 DEMANDE DE CARTE PROFESSIONNELLE VTC",
  },
  "continue-taxi": {
    82: "1.BILAN EXERCICES FORMATION CONTINUE TAXI",
    11: "2.BILAN EXAMEN TAXI",
    92: "3.COURS FC TAXI (PDF)",
    84: "4.FEUILLES D'ÉMARGEMENT TAXI",
    86: "5.INFORMATIONS FINANCEUR TAXI",
    93: "6.🪪 DEMANDE DE CARTE PROFESSIONNELLE TAXI",
    94: "7.💶 REMBOURSEMENT FORMATION CONTINUE TAXI",
    95: "8.📝 QCM 100 QUESTIONS FC TAXI",
    96: "9.🗺️ QUIZZ VILLE DE LYON",
    51: "10.📋 FIN DE FORMATION TAXI",
  },

  "mobilite-taxi": {
    90: "1.COURS MOBILITÉ TAXI",
    84: "2.FEUILLES D'ÉMARGEMENT SIGNÉES TAXI",
    86: "3.INFORMATIONS FINANCEUR TAXI",
  },
};

// Reverse map: parent module → list of child module IDs
const PARENT_TO_CHILDREN = DASHBOARD_PARENT_TO_CHILDREN;

/**
 * Compute the set of truly fully-completed module IDs.
 * For parent modules (2, 10): ALL child sub-modules must have at least one fully-done row.
 * For simple modules: at least one fully-done row suffices.
 * For intro modules (1, 26, 31, 32, 33, 34): require explicit score OR fully completed details.
 */
const computeFullyCompletedModuleIds = (completionRows: any[]): Set<number> => {
  // NOTE: on ne re-vérifie plus la présence d'un score/détails pour les modules
  // Introduction : toute ligne `apprenant_module_completion` existante = module terminé.
  // (Éviter de "perdre" une complétion historique qui redemanderait à l'apprenant de refaire le module.)

  return computeServerCompletedModuleIds(
    completionRows.filter(row => row.status != null || isModuleCompletionFullyDone(row)),
    PARENT_TO_CHILDREN,
    normalizeModuleIdForDashboard,
  );
};

const getCompletionAnsweredCount = (completion: any): number => {
  if (!completion) return 0;
  const details = Array.isArray(completion?.details) ? completion.details : null;
  if (!details || details.length === 0) return 1;

  return details.filter((detail: any) => {
    const answer = detail?.reponseEleve;
    return answer !== null && answer !== undefined && `${answer}`.trim() !== "";
  }).length;
};

const hasModuleCompletionProgress = (completion: any) => {
  if (!completion) return false;
  return getCompletionAnsweredCount(completion) > 0;
};

const isModuleCompletionFullyDone = (completion: any) => {
  if (!completion) return false;
  // SOURCE OF TRUTH: server-side terminal state (status = 'completed').
  if (isCompletionDone(completion)) return true;
  // Any row that carries an explicit status is governed ONLY by that status:
  // `completed_at` alone (now written on intermediate autosaves too) never
  // means "module terminé".
  if (completion.status != null) return false;
  // Legacy heuristic (rows written before the `status` column existed).
  return isLegacyCompletionDone(completion);
};

/** Legacy heuristic kept ONLY to detect rows that must be auto-repaired. */
const isLegacyCompletionDone = (completion: any) => {
  if (!completion) return false;
  // A module is fully done if it has a recorded score (validation was clicked)
  // OR if all question details have been answered
  if (completion.score_max != null && completion.score_max > 0 && completion.score_obtenu != null) {
    return true;
  }
  const details = Array.isArray(completion?.details) ? completion.details : null;
  if (!details || details.length === 0) return true;
  return getCompletionAnsweredCount(completion) === details.length;
};


const normalizeLabelText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const inferSubjectNumberFromExerciseTitle = (title: string): number | null => {
  const normalizedTitle = normalizeLabelText(title);

  if (normalizedTitle.includes("t3p")) return 1;
  if (normalizedTitle.includes("gestion")) return 2;
  if (normalizedTitle.includes("securite")) return 3;
  if (normalizedTitle.includes("francais")) return 4;
  if (normalizedTitle.includes("anglais")) return 5;
  if (normalizedTitle.includes("developpement commercial")) return 6;
  if (normalizedTitle.includes("reglementation nationale")) return 6;
  if (normalizedTitle.includes("reglementation locale")) return 7;
  if (normalizedTitle.includes("reglementation specifique")) return 7;
  if (normalizedTitle.includes("reglementation vtc")) return 7;

  return null;
};

const withTimeout = <T,>(promiseLike: PromiseLike<T>, timeoutMs: number, timeoutMessage: string): Promise<T> => {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);

    Promise.resolve(promiseLike)
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
};

// Short label for each standard subject number (cours/exercices modules)
const SUBJECT_QUIZ_LABELS: Record<number, string> = {
  1: "T3P",
  2: "Gestion",
  3: "Sécurité Routière",
  4: "Français",
  5: "Anglais",
  6: "Dév. Commercial / Réglem. Nationale",
  7: "Réglem. Spécifique / Réglem. Locale",
};

// Short label for each bilan quiz number
const BILAN_QUIZ_LABELS: Record<number, string> = {
  1: "T3P",
  2: "Gestion",
  3: "Sécurité Routière",
  4: "Réglem. Nationale",
  5: "Réglem. Locale",
  6: "Dév. Commercial",
  7: "Réglem. Spécifique",
};

// Infer sequential quiz number for bilan modules from exercise title
const inferBilanQuizNumber = (title: string): number | null => {
  const normalizedTitle = normalizeLabelText(title);

  // Bilan Exercices titles: "Bilan T3P", "Bilan Gestion", "Bilan Sécurité Routière", etc.
  if (normalizedTitle.includes("bilan t3p")) return 1;
  if (normalizedTitle.includes("bilan gestion")) return 2;
  if (normalizedTitle.includes("bilan securite")) return 3;
  if (normalizedTitle.includes("bilan reglementation nationale + specifique") || normalizedTitle.includes("bilan reglementation nationale +")) return 4;
  if (normalizedTitle.includes("bilan reglementation locale")) return 5;
  if (normalizedTitle.includes("bilan developpement")) return 6;
  if (normalizedTitle.includes("bilan reglementation specifique")) return 7;
  if (normalizedTitle.includes("bilan reglementation nationale")) return 4;

  // Bilan Examen titles: "📝 A - Transport Public", "📝 B - Gestion", etc.
  const letterMatch = normalizedTitle.match(/^(?:\u{1f4dd}\s*)?([a-g])(?:\(.*?\))?\s*-/u);
  if (letterMatch) {
    const letterMap: Record<string, number> = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 };
    return letterMap[letterMatch[1]] || null;
  }

  return null;
};

const BILAN_EXERCISE_MODULE_IDS = new Set([4, 5, 9, 11, 27, 28, 29, 30, 81, 82]);

const getPointLabelFromExerciseTitle = (title: string, moduleId?: number): string | null => {
  if (!title) return null;

  // For bilan modules, use bilan-specific numbering with label (e.g. "1. T3P")
  if (moduleId != null && BILAN_EXERCISE_MODULE_IDS.has(moduleId)) {
    const bilanNum = inferBilanQuizNumber(title);
    if (bilanNum) {
      const label = BILAN_QUIZ_LABELS[bilanNum] || "";
      return label ? `${bilanNum}. ${label}` : `${bilanNum}`;
    }
    return null;
  }

  // Standard cours/exercices mapping
  const subjectNum = inferSubjectNumberFromExerciseTitle(title);
  if (subjectNum) {
    const partMatch = title.match(/partie\s*(\d+)/i);
    const partNum = partMatch ? Number(partMatch[1]) : 1;
    const safePartNum = Number.isFinite(partNum) && partNum > 0 ? partNum : 1;
    const subjectName = SUBJECT_QUIZ_LABELS[subjectNum] || "";
    return subjectName ? `${subjectNum}.${safePartNum} ${subjectName}` : `${subjectNum}.${safePartNum}`;
  }

  // Fallback: try bilan quiz number
  const bilanNum = inferBilanQuizNumber(title);
  if (bilanNum) return `${bilanNum}`;

  return null;
};

const getCompletionPointLabels = (completion: any, moduleId?: number): string[] => {
  const details = Array.isArray(completion?.details) ? completion.details : null;
  if (!details || details.length === 0) return [];

  const pointLabels = new Set<string>();

  details.forEach((detail: any) => {
    const answer = detail?.reponseEleve;
    if (answer === null || answer === undefined || `${answer}`.trim() === "") return;

    const exerciseTitle = typeof detail?.exerciceTitre === "string" ? detail.exerciceTitre : "";
    const pointLabel = getPointLabelFromExerciseTitle(exerciseTitle, moduleId);
    if (pointLabel) pointLabels.add(pointLabel);
  });

  return Array.from(pointLabels).sort((a, b) => {
    const aNum = parseInt(a, 10) || 0;
    const bNum = parseInt(b, 10) || 0;
    if (aNum !== bNum) return aNum - bNum;
    const aPartMatch = a.match(/\.(\d+)/);
    const bPartMatch = b.match(/\.(\d+)/);
    return (aPartMatch ? Number(aPartMatch[1]) : 0) - (bPartMatch ? Number(bPartMatch[1]) : 0);
  });
};

const getModuleDisplayName = (formationId: FormationId, moduleId: number, fallback: string) =>
  FORMATION_DISPLAY_LABELS[formationId]?.[moduleId] || fallback;

// Module IDs that should open ExamensBlancsPage (bilans)
// All bilan examen modules (5, 11, 28, 30) now use ModuleDetailView directly
const BILAN_MODULE_IDS: Record<number, string> = {};

// Examens blancs module IDs → forced type filter
const EXAMEN_BLANC_MODULE_IDS: Record<number, "TAXI" | "VTC" | "TA" | "VA"> = {
  35: "VTC",
  36: "TAXI",
  37: "TA",
  38: "VA",
};

interface ApprenantInfo {
  id?: string;
  nom: string;
  prenom: string;
  type_apprenant: string | null;
  formation_choisie: string | null;
  date_debut_cours_en_ligne: string | null;
  date_fin_cours_en_ligne: string | null;
  date_debut_formation?: string | null;
  date_fin_formation?: string | null;
  creneau_horaire?: string | null;
  modules_autorises: number[] | null;
  email?: string | null;
  telephone?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
  date_naissance?: string | null;
  date_examen_theorique?: string | null;
  resultat_examen?: string | null;
}

interface SessionAccessWindow {
  date_debut: string;
  date_fin: string;
  session_nom: string | null;
}

const lireParcoursSessionFC = async (dossier: ApprenantInfo): Promise<ApprenantInfo> => {
  if (!dossier.id) return dossier;
  const { data, error } = await supabase.from('session_apprenants')
    .select('date_debut, date_fin, date_fin_personnalisee, liste_attente, emargements_exclus, statut_suivi, sessions(nom, types_apprenant, type_session, statut, date_debut, date_fin)')
    .eq('apprenant_id', dossier.id);
  if (error) throw error;
  return projeterParcoursSessionFC(dossier, (data ?? []) as InscriptionFC[]);
};

const dateOnly = (value: unknown): string | null =>
  typeof value === "string" && value.length >= 10 ? value.slice(0, 10) : null;

const parseAccessDate = (value: unknown): Date | null => {
  const valueDateOnly = dateOnly(value);
  return valueDateOnly ? safeDateParse(valueDateOnly) : null;
};

const getEarliestDate = (dates: Date[]): Date | null =>
  dates.length > 0 ? dates.reduce((earliest, date) => (date < earliest ? date : earliest), dates[0]) : null;

const getLatestDate = (dates: Date[]): Date | null =>
  dates.length > 0 ? dates.reduce((latest, date) => (date > latest ? date : latest), dates[0]) : null;

const fetchSessionAccessWindow = async (apprenantId?: string | null): Promise<SessionAccessWindow | null> => {
  if (!apprenantId) return null;

  const { data, error } = await supabase
    .from("session_apprenants")
    .select("date_debut, date_fin, sessions(id, nom, type_session, date_debut, date_fin)")
    .eq("apprenant_id", apprenantId);

  if (error || !data) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const rows = (data as any[])
    .map((row) => {
      const session = Array.isArray(row.sessions) ? row.sessions[0] : row.sessions;
      const label = `${session?.nom || ""} ${session?.type_session || ""}`.toLowerCase();
      const isOnlineOnly = /e-?learning|elearning|en\s*ligne/.test(label);
      const isPresentielSession = !isOnlineOnly && /pr[eé]sentiel|pratique|th[eé]orie|session|vtc|taxi|\bta\b|\bva\b/.test(label);
      const start = dateOnly(row.date_debut) || dateOnly(session?.date_debut);
      const end = dateOnly(row.date_fin) || dateOnly(session?.date_fin) || start;
      return start && end && isPresentielSession
        ? { date_debut: start, date_fin: end, session_nom: session?.nom || null }
        : null;
    })
    .filter(Boolean) as SessionAccessWindow[];

  return rows
    .filter((row) => safeDateParse(row.date_fin) >= today)
    .sort((a, b) => safeDateParse(a.date_debut).getTime() - safeDateParse(b.date_debut).getTime())[0] || null;
};

interface CoursPublicProps {
  embedded?: boolean;
  apprenantOverride?: ApprenantInfo | null;
}

/**
 * Coordonnées modifiables par l'élève à tout moment,
 * y compris lorsque son dossier est déjà validé.
 */
const MesCoordonneesDialog = ({
  apprenant,
  onUpdated,
}: {
  apprenant: ApprenantInfo;
  onUpdated: (values: {
    email: string;
    telephone: string;
    adresse: string;
    code_postal: string;
    ville: string;
  }) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [adresse, setAdresse] = useState("");
  const [codePostal, setCodePostal] = useState("");
  const [ville, setVille] = useState("");

  useEffect(() => {
    if (!open) return;
    setEmail((apprenant as any)?.email || "");
    setTelephone((apprenant as any)?.telephone || "");
    setAdresse((apprenant as any)?.adresse || "");
    setCodePostal((apprenant as any)?.code_postal || "");
    setVille((apprenant as any)?.ville || "");
  }, [open, apprenant]);

  const handleSave = async () => {
    if (!email.trim() && !telephone.trim()) {
      toast.error("Indiquez au moins un email ou un téléphone");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error("Adresse email invalide");
      return;
    }
    setSaving(true);
    try {
      const { error } = await (supabase as any).rpc("update_own_apprenant_coordonnees", {
        _apprenant_id: apprenant.id,
        _email: email,
        _telephone: telephone,
        _adresse: adresse,
        _code_postal: codePostal,
        _ville: ville,
      });
      if (error) {
        console.error("[MesCoordonnees] update error", error);
        toast.error("Vos coordonnées n'ont pas pu être enregistrées");
        return;
      }
      onUpdated({
        email: email.trim(),
        telephone: telephone.trim(),
        adresse: adresse.trim(),
        code_postal: codePostal.trim(),
        ville: ville.trim(),
      });
      toast.success("✅ Coordonnées mises à jour");
      setOpen(false);
      sendAdminNotification({
        type_document: "modification-coordonnees",
        nom: apprenant.nom,
        prenom: apprenant.prenom,
        email: email.trim(),
        telephone: telephone.trim(),
        donnees: {
          adresse: adresse.trim(),
          code_postal: codePostal.trim(),
          ville: ville.trim(),
        },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="text-xs">
          <UserRound className="w-3.5 h-3.5 mr-1" />
          Mes coordonnées
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Modifier mes coordonnées</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <p className="text-xs text-muted-foreground">
            Vous pouvez corriger vos coordonnées à tout moment, même si votre dossier est déjà validé.
            Le centre est prévenu automatiquement.
          </p>
          <div>
            <label className="text-sm font-medium mb-1 block">Email</label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="votre@email.fr" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Téléphone</label>
            <Input value={telephone} onChange={(e) => setTelephone(e.target.value)} placeholder="06 12 34 56 78" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Adresse</label>
            <Input value={adresse} onChange={(e) => setAdresse(e.target.value)} placeholder="12 rue des Lilas" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Code postal</label>
            <Input value={codePostal} onChange={(e) => setCodePostal(e.target.value)} placeholder="69000" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Ville</label>
            <Input value={ville} onChange={(e) => setVille(e.target.value)} placeholder="Lyon" />
          </div>
          <Button className="w-full" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
            Enregistrer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};


const ChangePasswordDialog = () => {
  const [open, setOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = async () => {
    if (newPw.length < 6) {
      toast.error("Le nouveau mot de passe doit contenir au moins 6 caractères");
      return;
    }
    if (newPw !== confirmPw) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) {
        toast.error(error.message);
      } else {
        toast.success("Mot de passe modifié avec succès !");
        setOpen(false);
        setCurrentPw("");
        setNewPw("");
        setConfirmPw("");
      }
    } catch {
      toast.error("Erreur lors du changement de mot de passe");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="text-xs">
          <KeyRound className="w-3.5 h-3.5 mr-1" />
          Changer le mot de passe
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Changer votre mot de passe</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <label className="text-sm font-medium mb-1 block">Nouveau mot de passe</label>
            <Input type="password" placeholder="Minimum 6 caractères" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Confirmer le mot de passe</label>
            <Input type="password" placeholder="Retapez le mot de passe" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
          </div>
          <Button className="w-full" onClick={handleChange} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
            Enregistrer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// SIGNED_IN est aussi réémis au retour d'onglet : seule une nouvelle session
// impose une nouvelle confirmation. Rien n'est enregistré hors de React.
function useLoginIdentityConfirmation(embedded: boolean) {
  const [confirmed, setConfirmed] = useState(false);
  const sessionKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (embedded) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        sessionKeyRef.current = null;
        setConfirmed(false);
        return;
      }
      if (!session || !["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED"].includes(event)) return;

      let sessionId: string | null = null;
      try {
        const payload = session.access_token.split(".")[1];
        if (payload) {
          const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
          if (typeof claims.session_id === "string") sessionId = claims.session_id;
        }
      } catch {
        // Repli en mémoire uniquement ; un renouvellement met la référence à jour.
      }
      const key = `${session.user.id}:${sessionId ?? session.access_token}`;
      if (event === "SIGNED_IN" && key !== sessionKeyRef.current) {
        setConfirmed(false);
      }
      sessionKeyRef.current = key;
    });
    return () => data.subscription.unsubscribe();
  }, [embedded]);

  return [confirmed, setConfirmed] as const;
}

const CoursPublic = ({ embedded, apprenantOverride }: CoursPublicProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading, profile, signOut, signOutLocalVerifie } = useAuth();
  const lastKnownUserIdRef = useRef<string | null>(null);
  if (user?.id) lastKnownUserIdRef.current = user.id;
  const effectiveUserId = user?.id || lastKnownUserIdRef.current;
  const connexionEleve = useConnexionEleveConfirmee({ embedded: !!embedded, userId: user?.id, authLoading });
  const [apprenantLoading, setApprenantLoading] = useState(false);
  // True once the DB progression has actually been fetched. Locks are NEVER
  // computed from an empty/optimistic progression before this is true.
  const [completionsLoaded, setCompletionsLoaded] = useState(false);
  const [completionsOwner, setCompletionsOwner] = useState<string | null>(null);
  const [completionsError, setCompletionsError] = useState(false);
  const emptyRetryRef = useRef(0);
  const completionsLoadedRef = useRef(false);
  const [completionsReloadToken, setCompletionsReloadToken] = useState(0);

  const [apprenant, setApprenant] = useState<ApprenantInfo | null>(null);
  const derogationsModules = useQuery({
    queryKey: ['module-access-derogations', apprenant?.id, user?.id],
    enabled: !!apprenant?.id && !!user?.id,
    retry: 2,
    queryFn: () => {
      if (!apprenant?.id) throw new Error('Dossier indisponible');
      return lireDerogationsModules(apprenant.id);
    },
  });
  const extensionAcces = useQuery({
    queryKey: ['extension-acces', apprenant?.id, user?.id],
    enabled: !embedded && !!apprenant?.id && !!user?.id,
    retry: false,
    queryFn: () => { if (!apprenant?.id) throw new Error('Dossier indisponible'); return lireExtensionAcces(apprenant.id); },
  });
  const seuilProgressionMemory = useRef<{ owner: string; total: number; termines: number } | null>(null);
  const [apprenantFetchError, setApprenantFetchError] = useState<string | null>(null);
  const [fetchNonce, setFetchNonce] = useState(0);
  const [selectedModule, setSelectedModule] = useState<{ id: number; nom: string } | null>(null);
  // Liste « Modules à réviser » fermée par défaut : ouverte seulement si l'élève le demande.
  const [voirModulesAReviser, setVoirModulesAReviser] = useState(false);
  const [selectedExerciseTarget, setSelectedExerciseTarget] = useState<string | null>(null);
  const [deepLinkChecked, setDeepLinkChecked] = useState(false);
  const [selectedFormation, setSelectedFormation] = useState<FormationId | null>(null);
  const [activeTab, setActiveTab] = useState<"accueil" | "examens" | "notes" | "signaler">("accueil");
  const [completedModuleIds, setCompletedModuleIds] = useState<Set<number>>(new Set());
  const [moduleScores, setModuleScores] = useState<Record<number, { score_obtenu: number | null; score_max: number | null }>>({});
  // Liste réelle des quiz de chaque module (contenu serveur), lecture seule — affichage uniquement.
  // Quiz attendus = un élément PAR QUIZ réel du module (même compte que la page du module).
  const [preuvesQuizDashboard, setPreuvesQuizDashboard] = useState<{ owner: string; proofs: any[] } | null>(null);
  // Lignes d'origine du compte (brouillons compris) ; rows null = lecture en erreur (jamais « non répondu »).
  const [reponsesQuizDashboard, setReponsesQuizDashboard] = useState<{ owner: string; rows: any[] | null } | null>(null);
  // Questions serveur par quiz (contenu module_editor_state) : une remise n'est « confirmée » que si elle les couvre toutes.
  // undefined = en cours, null = lecture en erreur (listes « non vérifiables », jamais un succès).
  const [questionsServeurDashboard, setQuestionsServeurDashboard] = useState<Map<number, Map<string, string[]>> | null | undefined>(undefined);
  useEffect(() => {
    let annule = false;
    chargerQuestionsServeurModules()
      .then((m) => { if (!annule) setQuestionsServeurDashboard(m); })
      .catch((e) => { console.error("[CoursPublic] questions serveur illisibles", e); if (!annule) setQuestionsServeurDashboard(null); });
    return () => { annule = true; };
  }, [apprenant?.id]);
  const [quizAttendusParModule, setQuizAttendusParModule] = useState<Record<number, Array<{ id: string; label: string; questionIds: string[] }>>>({});
  useEffect(() => {
    let annule = false;
    (async () => {
      const { data, error } = await supabase.from("module_editor_state").select("module_id, module_data, deleted_exercices");
      if (annule || error || !data) return;
      const res: Record<number, Array<{ id: string; label: string; questionIds: string[] }>> = {};
      for (const row of data as any[]) {
        const mid = normalizeModuleIdForDashboard(Number(row.module_id));
        const supprimes = new Set((Array.isArray(row.deleted_exercices) ? row.deleted_exercices : []).map((x: any) => String(x)));
        const exos = Array.isArray(row.module_data?.exercices) ? row.module_data.exercices : [];
        const liste = res[mid] ? [...res[mid]] : [];
        const vus = new Set(liste.map((q) => q.id));
        for (const e of exos) {
          if (!e || e.actif === false || supprimes.has(String(e.id))) continue;
          if (!Array.isArray(e.questions) || e.questions.length === 0) continue;
          const id = String(e.id);
          if (vus.has(id)) continue;
          vus.add(id);
          const titre = String(e.titre || "");
          // Questions actives du quiz : le quiz ne compte « fait » que si toutes ont une réponse.
          const questionIds = e.questions
            .filter((q: any) => q && q.actif !== false)
            .map((q: any) => String(q.id));
          liste.push({ id, label: getPointLabelFromExerciseTitle(titre, mid) || titre || `Quiz ${id}`, questionIds });
        }
        // Libellés identiques (ex. Anglais Part 1 à 4) : numérotés .1, .2, .3… pour les distinguer.
        const parLabel = new Map<string, number>();
        liste.forEach((q) => parLabel.set(q.label, (parLabel.get(q.label) ?? 0) + 1));
        const rang = new Map<string, number>();
        liste.forEach((q) => {
          if ((parLabel.get(q.label) ?? 0) < 2) return;
          const n = (rang.get(q.label) ?? 0) + 1;
          rang.set(q.label, n);
          const m = q.label.match(/^(\d+)(?:\.\d+)?\s*(.*)$/);
          q.label = m ? `${m[1]}.${n} ${m[2]}`.trim() : `${q.label} (${n})`;
        });
        if (liste.length > 0) res[mid] = liste;
      }
      setQuizAttendusParModule(res);
    })();
    return () => { annule = true; };
  }, []);
  const [moduleCompletionsForNotes, setModuleCompletionsForNotes] = useState<Array<{ id: string; module_id: number; score_obtenu: number | null; score_max: number | null; completed_at: string; details: any; status?: string | null; progress?: number | null }>>([]);
  const [examBlancRows, setExamBlancRows] = useState<any[]>([]);
  const [examResetRows, setExamResetRows] = useState<any[]>([]);
  useEffect(() => {
    if (!apprenant?.id) return;
    let annule = false;
    supabase.from("core_exam_resets").select("exam_id, cutoff_at").eq("apprenant_id", apprenant.id)
      .then(({ data }) => { if (!annule && data) setExamResetRows(data as any[]); });
    return () => { annule = true; };
  }, [apprenant?.id]);
  // Liste ACTUELLE des examens blancs enregistrés (jamais une liste figée du code).
  const { examens: examensActuels } = useLiveExamens();
  // Examen blanc « réalisé » = TOUTES ses matières remises dans la dernière tentative
  // (même règle que la liste du module 35). Affichage uniquement, lecture seule.
  const examBlancCompletedIds = useMemo(() => {
    const cutoffs = latestExamResetCutoffs(examResetRows);
    const rows = mergePassageSiblingRows(excludeResultPlaceholders(examBlancRows.filter((r: any) =>
      isAfterExamReset(r?.completed_at ?? r?.created_at, cutoffs[String(r?.quiz_id ?? "")]),
    )));
    const parQuiz = new Map<string, any[]>();
    rows.forEach((r: any) => {
      if (!r?.quiz_id) return;
      if (!parQuiz.has(r.quiz_id)) parQuiz.set(r.quiz_id, []);
      parQuiz.get(r.quiz_id)!.push(r);
    });
    const ids = new Set<string>();
    parQuiz.forEach((list, quizId) => {
      const def = examensActuels.find((e: any) => e.id === quizId);
      const matieres = ((def?.matieres || []) as any[]).filter(Boolean);
      if (matieres.length === 0) return;
      const cles = new Set<string>();
      selectLatestAttemptRows(list).forEach((r: any) => buildMatiereLookupKeys(r?.matiere_id, r?.matiere_nom).forEach((k) => cles.add(k)));
      const remises = matieres.filter((m: any) => buildMatiereLookupKeys(m.id, m.nom).some((k) => cles.has(k))).length;
      if (remises >= matieres.length) ids.add(quizId);
    });
    return ids;
  }, [examBlancRows, examResetRows, examensActuels]);
  const [lastModuleId, setLastModuleId] = useState<{owner:string;id:number|null}|null>(null);
  const [isInExam, setIsInExam] = useState(false);
  const [emargementFCStatus, setEmargementFCStatus] = useState<"checking" | "needed" | "signed" | "skipped" | "n/a" | "erreur">("checking");
  const [emargementCreneau, setEmargementCreneau] = useState<CreneauKey | null>(null);
  const [emargementDate, setEmargementDate] = useState<string | null>(null);
  const [emargementMode, setEmargementMode] = useState<"fc" | "presentiel">("fc");
  const [emargementPratiquePending, setEmargementPratiquePending] = useState(false);
  const [emargementExtraCreneaux, setEmargementExtraCreneaux] = useState<CreneauKey[]>([]);
  const [emargementIsPratique, setEmargementIsPratique] = useState(false);
  const [emargementApprenantId, setEmargementApprenantId] = useState<string | null>(null);
  const [emargementRefreshTick, setEmargementRefreshTick] = useState(0);
  const [emargementEnRetard, setEmargementEnRetard] = useState(0);
  const [emargementHorairesReels, setEmargementHorairesReels] = useState<Partial<Record<CreneauKey, string>>>({});
  const [emargementProchaineOuverture, setEmargementProchaineOuverture] = useState<number | null>(null);
  const [forceDisconnecting, setForceDisconnecting] = useState(false);
  // Confirmation d'identité (déclarée tôt : l'ouverture auto de l'émargement en dépend).
  const [identityConfirmed, setIdentityConfirmed] = useLoginIdentityConfirmation(!!embedded);
  const [sessionAccessWindow, setSessionAccessWindow] = useState<SessionAccessWindow | null>(null);
  const emargementStatusRef = useRef(emargementFCStatus);
  const lastQuizActivityAtRef = useRef(0);

  useEffect(() => {
    emargementStatusRef.current = emargementFCStatus;
  }, [emargementFCStatus]);

  const handleExamStateChange = useCallback((inExam: boolean) => {
    setIsInExam(inExam);
  }, []);

  const isStudentSession = !embedded && !!effectiveUserId && !!apprenant?.id;
  // Prérequis administratifs (nouveaux comptes uniquement) : décision serveur, rafraîchie au focus et après chaque formulaire.
  const parcoursVersion = (apprenant as any)?.parcours_version as string | null | undefined;
  const prerequisQuery = useQuery({
    queryKey: ["prerequis-administratifs", apprenant?.id],
    enabled: !!apprenant?.id && !!parcoursVersion,
    queryFn: async () => { await verifierSignaturesPrerequis(); return lireEtatPrerequis(apprenant!.id); },
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    const r = () => { void prerequisQuery.refetch(); };
    window.addEventListener(EVENEMENT_PREREQUIS, r);
    return () => window.removeEventListener(EVENEMENT_PREREQUIS, r);
  }, [prerequisQuery.refetch]);
  // Signalement seul (11/12/2026) : les documents manquants ne ferment jamais l'accès ; l'écran ne s'ouvre que sur demande de l'élève.
  const documentsManquants = documentsASignaler(parcoursVersion, prerequisQuery.data);
  const [documentsOuverts, setDocumentsOuverts] = useState(false);

  // Verrou central « Vue apprenant » armé DÈS LE RENDU (avant tout effet
  // enfant) : en aperçu admin/formateur, aucune écriture liée à l'élève
  // (réponses, tentatives, notes, progression, chronomètres, temps, documents,
  // suivi des heures) ne peut partir, même si elle est appelée par erreur.
  if (isLearnerPreviewReadOnly() !== !!embedded) {
    setLearnerPreviewReadOnly(!!embedded);
  }

  // Rattachement de propriété des sauvegardes de réponses : en aperçu
  // (admin/formateur consultant la vue d'un apprenant), aucune réponse n'est
  // mise en file ni envoyée sous le compte connecté.
  useEffect(() => {
    setAnswerSaveOwnership({
      apprenantId: embedded ? null : apprenant?.id ?? null,
      previewReadOnly: !!embedded,
    });
    return () => setAnswerSaveOwnership({ apprenantId: null, previewReadOnly: false });
  }, [embedded, apprenant?.id]);

  const { trackModuleActivity, markActivity, connexionId, endConnexion, alreadyConnected, otherSessionInfo, forceDisconnectOthers } = useConnexionTracking({
    apprenantId: !embedded && apprenant?.id ? apprenant.id : null,
    userId: effectiveUserId || null,
    enabled: isStudentSession,
  });

  useSessionKeepAlive(isStudentSession, isInExam);

  const forceDisconnectImplRef = useRef<() => Promise<void>>(async () => {});
  const handleForceDisconnect = useCallback(async () => {
    try {
      await forceDisconnectImplRef.current();
    } catch (e) {
      console.error("[CoursPublic] handleForceDisconnect error", e);
    }
  }, []);

  const {
    showModal: showPresenceModal,
    countdownDeadline: presenceDeadline,
    disconnectReason,
    confirmPresence,
  } = usePresenceCheck({
    apprenantId: !embedded && apprenant?.id ? apprenant.id : null,
    userId: effectiveUserId || null,
    connexionId,
    enabled: isStudentSession,
    onForceDisconnect: handleForceDisconnect,
    isInExam,
  });

  const {
    showInactivityModal,
    inactivityDeadline,
    confirmActivity,
  } = useInactivityAlert({
    enabled: isStudentSession,
    onDisconnect: handleForceDisconnect,
    pauseDuringExam: isInExam,
  });

  const fetchAttemptRef = useRef(0);
  const completionsRequestRef = useRef(0);
  const lastFetchedUserIdRef = useRef<string | null>(null);
  const adminRedirectedRef = useRef(false);
  useEffect(() => {
    if (!user || embedded) {
      setApprenantLoading(false);
      return;
    }

    if (profile?.role === "admin") {
      setApprenantLoading(false);
      setApprenant(null);
      setApprenantFetchError(null);
      if (!adminRedirectedRef.current) {
        adminRedirectedRef.current = true;
        const destination = adminRetourOrigineDejaTente
          ? "/"
          : lireDestinationRetour(location.state);
        if (destination !== "/") adminRetourOrigineDejaTente = true;
        navigate(destination, { replace: true });
      }
      return;
    }

    adminRedirectedRef.current = false;

    if (lastFetchedUserIdRef.current !== user.id) {
      lastFetchedUserIdRef.current = user.id;
      fetchAttemptRef.current = 0;
    }

    fetchAttemptRef.current += 1;
    const currentAttempt = fetchAttemptRef.current;
    const onlineStatus = typeof navigator !== "undefined" && navigator.onLine === false
      ? " (Aucune connexion internet détectée)"
      : "";

    if (currentAttempt > 8) {
      console.warn("CoursPublic: too many fetch attempts, stopping");
      setApprenantLoading(false);
      setApprenantFetchError(
        `Connexion instable détectée après ${currentAttempt} tentatives${onlineStatus}. Vérifiez votre connexion internet (Wi-Fi / 4G), puis cliquez sur Réessayer.`
      );
      return;
    }

    let cancelled = false;
    // Anti-flicker: only show the spinner for the *first* attempt or a manual retry.
    // Subsequent automatic re-runs (caused by profile/session re-resolution while
    // the network is failing) keep the existing error banner visible instead of
    // swapping it back to a spinner every few hundred ms.
    if (currentAttempt === 1) {
      setApprenantLoading(true);
      setApprenantFetchError(null);
    }

    const fetchApprenant = async () => {
      try {
        const { data, error: fetchError } = await withTimeout(
          supabase
            .from("apprenants")
            .select("id, nom, prenom, type_apprenant, formation_choisie, date_debut_cours_en_ligne, date_fin_cours_en_ligne, date_debut_formation, date_fin_formation, creneau_horaire, modules_autorises, email, telephone, adresse, code_postal, ville, date_naissance, date_examen_theorique, resultat_examen, parcours_version")
            .eq("auth_user_id", user.id)
            .maybeSingle(),
          12000,
          "Temps d'attente dépassé pendant le chargement du dossier apprenant.",
        );

        if (cancelled) return;

        if (fetchError) {
          console.error("CoursPublic: fetch apprenant error", fetchError.message);
          const code = (fetchError as any).code ? ` [code ${(fetchError as any).code}]` : "";
          setApprenantFetchError(
            `Impossible de charger vos modules${onlineStatus}. Raison : ${fetchError.message || "erreur inconnue"}${code}. Cliquez sur Réessayer.`
          );
          return;
        }

        if (data) {
          const projection = await lireParcoursSessionFC(data as ApprenantInfo);
          if (cancelled) return;
          setApprenant(projection);
          fetchSessionAccessWindow(data.id).then((window) => {
            if (!cancelled) setSessionAccessWindow(window);
          });
          const formationId = resolveFormationId(projection.type_apprenant, projection.formation_choisie, projection.modules_autorises);
          setSelectedFormation(formationId);
          setApprenantFetchError(null);
          fetchAttemptRef.current = 0;
        } else {
          const { data: isAdmin, error: roleError } = await withTimeout(
            supabase.rpc("has_role", {
              _user_id: user.id,
              _role: "admin",
            }),
            5000,
            "Temps d'attente dépassé pendant la vérification du profil.",
          ).catch((error) => {
            console.warn("CoursPublic: role check skipped", error);
            return { data: false, error: null };
          });

          if (!cancelled && !roleError && isAdmin === true) {
            setApprenantLoading(false);
            const destination = adminRetourOrigineDejaTente
              ? "/"
              : lireDestinationRetour(location.state);
            if (destination !== "/") adminRetourOrigineDejaTente = true;
            navigate(destination, { replace: true });
            return;
          }

          setApprenant(null);
          setSessionAccessWindow(null);
          setSelectedFormation(null);
          setApprenantFetchError("Compte apprenant introuvable. Réessayez ou contactez le centre.");
        }
      } catch (err: unknown) {
        if (cancelled) return;
        console.error("CoursPublic: unexpected error", err);

        const errorMessage = err instanceof Error ? err.message : String(err);
        if (errorMessage.includes("Temps d'attente dépassé")) {
          setApprenantFetchError(
            `Le chargement du dossier prend trop de temps (>12s)${onlineStatus}. Raison probable : connexion lente, serveur saturé ou Wi-Fi instable. Cliquez sur Réessayer.`
          );
          return;
        }

        if (errorMessage.toLowerCase().includes("failed to fetch") || errorMessage.toLowerCase().includes("networkerror")) {
          setApprenantFetchError(
            `Connexion réseau impossible${onlineStatus}. Raison : ${errorMessage}. Vérifiez votre Wi-Fi / 4G puis cliquez sur Réessayer.`
          );
          return;
        }

        setApprenantFetchError(
          `Une erreur inattendue est survenue${onlineStatus}. Raison : ${errorMessage || "inconnue"}. Cliquez sur Réessayer.`
        );
      } finally {
        if (!cancelled) setApprenantLoading(false);
      }
    };

    void fetchApprenant();

    return () => {
      cancelled = true;
    };
  }, [user?.id, embedded, navigate, fetchNonce, profile?.role]);

  // Use apprenantOverride when provided (admin preview of specific student)
  useEffect(() => {
    if (!apprenantOverride) return;

    let cancelled = false;
    const applyApprenant = async (value: ApprenantInfo) => {
      const projection = await lireParcoursSessionFC(value);
      if (cancelled) return;
      setApprenant(projection);
      fetchSessionAccessWindow(value.id).then((window) => {
        if (!cancelled) setSessionAccessWindow(window);
      });
      const formationId = resolveFormationId(projection.type_apprenant, projection.formation_choisie, projection.modules_autorises);
      setSelectedFormation(formationId);
    };

    void applyApprenant(apprenantOverride).catch(() => { if (!cancelled) setApprenantFetchError('Lecture de votre inscription impossible.'); });

    // In embedded preview, force-refresh latest DB state to avoid stale search result snapshot
    if (!embedded || !apprenantOverride.id) return;

    const refreshApprenant = async () => {
      const { data, error } = await supabase
        .from("apprenants")
        .select("id, nom, prenom, type_apprenant, formation_choisie, date_debut_cours_en_ligne, date_fin_cours_en_ligne, date_debut_formation, date_fin_formation, creneau_horaire, modules_autorises, email, telephone, adresse, code_postal, ville, date_naissance, date_examen_theorique, resultat_examen, parcours_version")
        .eq("id", apprenantOverride.id)
        .maybeSingle();

      if (cancelled || error || !data) return;
      await applyApprenant(data as ApprenantInfo);
    };

    void refreshApprenant().catch(() => { if (!cancelled) setApprenantFetchError('Lecture de votre inscription impossible.'); });

    return () => {
      cancelled = true;
    };
  }, [apprenantOverride, embedded]);

  // Fetch completed modules + exam blanc results + last module
  useEffect(() => {
    if (!apprenant?.id) return;
    const requestId = ++completionsRequestRef.current;
    let cancelled = false;
    const fetchCompletions = async () => {
      const [completionsResult, { data: examData }, etatsServeur, preuvesQuiz, reponsesQuizOrigine] = await Promise.all([
        // Source of truth: DB progression, with retries so a transient failure
        // never yields an empty progression (which re-locked validated modules).
        fetchModuleCompletions(apprenant.id),
        supabase
          .from("apprenant_quiz_results" as any)
          .select("id, quiz_id, matiere_id, matiere_nom, note_sur_20, score_obtenu, score_max, tentative, completed_at, created_at, details")
          .eq("apprenant_id", apprenant.id)
          .eq("quiz_type", "examen_blanc"),
        // Verdict serveur unique ; erreur de lecture = progression non affichée (jamais un faux terminé).
        chargerEtatCompletionServeur(apprenant.id).catch((e) => { console.error("[CoursPublic] état serveur indisponible", e); return null as Map<number, EtatCompletionServeur> | null; }),
        chargerPreuvesQuizModules(apprenant.id),
        chargerReponsesQuizOrigine(apprenant.id).catch((e) => { console.error("[CoursPublic] réponses quiz illisibles", e); return null; }),
      ]);

      // Liste vide = peut-être une lecture faite avant que la connexion soit prête
      // (le serveur renvoie alors 0 ligne, sans erreur). On relit jusqu'à 3 fois
      // (1 s, 3 s, 6 s) en restant sur « Chargement… ». Lecture seule.
      if (
        completionsResult.ok &&
        (completionsResult.rows as any[]).length === 0 &&
        emptyRetryRef.current < 3 &&
        !cancelled && requestId === completionsRequestRef.current
      ) {
        const delay = [1000, 3000, 6000][emptyRetryRef.current];
        emptyRetryRef.current += 1;
        setTimeout(() => {
          if (!cancelled && requestId === completionsRequestRef.current) {
            setCompletionsReloadToken((t) => t + 1);
          }
        }, delay);
        return;
      }
      if (completionsResult.ok && etatsServeur && !cancelled && requestId === completionsRequestRef.current) {
        const completionRows = projeterProgressionConfirmee(completionsResult.rows, apprenant.id, etatsServeur, preuvesQuiz);
        // Lecture seule : le tableau de bord n'écrit jamais de statut (serveur seule autorité).

        setCompletedModuleIds(computeFullyCompletedModuleIds(completionRows));

        const scores: Record<number, { score_obtenu: number | null; score_max: number | null }> = {};
        completionRows.forEach((d) => {
          const normalizedId = normalizeModuleIdForDashboard(Number(d.module_id));
          scores[normalizedId] = { score_obtenu: d.score_obtenu, score_max: d.score_max };
        });
        setModuleScores(scores);
        setModuleCompletionsForNotes(completionRows as any);
        setPreuvesQuizDashboard({ owner: apprenant.id, proofs: preuvesQuiz as any[] });
        setReponsesQuizDashboard({ owner: apprenant.id, rows: reponsesQuizOrigine as any[] | null });
        setCompletionsOwner(apprenant.id ?? null);
        setCompletionsError(false);
        setCompletionsLoaded(true);
      } else if (!cancelled && requestId === completionsRequestRef.current) {
        console.error("[CoursPublic] Impossible de charger la progression — verrouillage conservé");
        setCompletionsError(true);
      }


      if (examData && !cancelled && requestId === completionsRequestRef.current) {
        setExamBlancRows(examData as any[]);
      }

    };
    fetchCompletions().catch(() => {
      if (!cancelled && requestId === completionsRequestRef.current) setCompletionsError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [apprenant?.id, completionsReloadToken, user?.id]);

  useEffect(()=>{
    if(!apprenant?.id||!selectedFormation){setLastModuleId(null);return;}
    let alive=true;
    const owner=apprenant.id;
    setLastModuleId(null);
    const ids=modulesAttribuesDashboard(selectedFormation,apprenant.modules_autorises,owner).map(m=>m.id);
    void chargerDernierModulePedagogique(owner,ids).then(id=>{if(alive)setLastModuleId({owner,id});}).catch(()=>{if(alive)setLastModuleId(null);});
    return()=>{alive=false;};
  },[apprenant?.id,selectedFormation,completionsReloadToken,selectedModule?.id]);

  // Relire la progression quand la connexion arrive ou se renouvelle
  // (sinon une première lecture faite trop tôt n'était jamais refaite).
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") {
        if (!completionsLoadedRef.current) {
          emptyRetryRef.current = 0;
          setCompletionsReloadToken((t) => t + 1);
        }
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => { completionsLoadedRef.current = completionsLoaded; }, [completionsLoaded]);

  // Module ouvert : relecture différée à la fermeture (voir actualisationProgressionEleve).
  const moduleOuvertRef = useRef(false);
  const actualisationRef = useRef<ReturnType<typeof creerActualisationProgression> | null>(null);
  useEffect(() => {
    moduleOuvertRef.current = !!selectedModule;
    if (!selectedModule) actualisationRef.current?.moduleFerme();
  }, [selectedModule]);

  // Same server evidence as CRM/EDOF; coalesce bursts, never mutate learner proofs.
  useEffect(() => {
    if (!apprenant?.id) return;
    const actualisation = creerActualisationProgression({
      moduleOuvert: () => moduleOuvertRef.current,
      relire: () => setCompletionsReloadToken(t => t + 1),
    });
    actualisationRef.current = actualisation;
    const refresh = actualisation.demander;
    const channel = supabase.channel(`learner-module-proof-${apprenant.id}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "apprenant_module_completion", filter: `apprenant_id=eq.${apprenant.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "reponses_apprenants", filter: `apprenant_id=eq.${apprenant.id}` }, refresh)
      .subscribe(status => { if (status === 'SUBSCRIBED') refresh(); });
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      actualisation.annuler();
      if (actualisationRef.current === actualisation) actualisationRef.current = null;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [apprenant?.id, user?.id]);

  // Vérifier si une signature d'émargement est requise pour le créneau en cours
  // - Formation continue : matin / aprem (selon l'heure)
  // - Présentiel : matin / aprem / soir (selon l'agenda du jour)
  useEffect(() => {
    // Jamais pendant un examen. Dans un module (ex. lien direct dès la connexion), une
    // seule lecture à l'ouverture : bandeau non bloquant, pas de rafraîchissement 60 s,
    // la fenêtre de signature s'ouvre seule en revenant à l'accueil.
    if (isInExam || emargementStatusRef.current === "skipped") {
      return;
    }

    if (embedded || !user || !apprenant?.id) {
      setEmargementFCStatus("n/a");
      setEmargementCreneau(null);
      setEmargementDate(null);
      return;
    }

    const isFC = isFormationContinue(apprenant.type_apprenant, apprenant.formation_choisie);
    const isPres = !isFC && isPresentielType(apprenant.type_apprenant, apprenant.formation_choisie, apprenant.creneau_horaire);

    let cancelled = false;
    // Rafraîchissement : une feuille déjà due reste affichée pendant la relecture.
    setEmargementFCStatus((st) => (st === "needed" ? st : "checking"));
    const mode: "fc" | "presentiel" = isFC ? "fc" : "presentiel";
    setEmargementMode(mode);

    const check = async () => {
      const todayStr = maintenantParis().dateISO;

      // Server-owned real slots include the next day for a window opening before midnight.
      const fenetres = await lireFenetresEmargement(apprenant.id);
      if (cancelled) return;
      const baseExpected = fenetresDues(fenetres, false);
      const pratiqueExpected = fenetresDues(fenetres, true);
      let prochainDelai = delaiProchaineFenetre(fenetres);
      setEmargementProchaineOuverture(prochainDelai === null ? null : Date.now() + prochainDelai);

      // Dossiers liés par l'Admin (émargement seulement, ex. dossier présentiel sans compte) :
      // la feuille PRATIQUE à signer de ce dossier est proposée, signée sous SON identifiant.
      const { data: liens, error: liensErr } = await supabase
        .from("emargement_dossiers_lies" as any)
        .select("apprenant_id")
        .eq("auth_user_id", user.id);
      if (liensErr) throw liensErr;
      for (const lien of ((liens as any[]) || [])) {
        const lieId = String(lien?.apprenant_id || "");
        if (!lieId || lieId === apprenant.id) continue;
        const lieFenetres = await lireFenetresEmargement(lieId);
        const lieExpected = fenetresDues(lieFenetres, true);
        const lieDelai = delaiProchaineFenetre(lieFenetres);
        if (lieDelai !== null) prochainDelai = prochainDelai === null ? lieDelai : Math.min(prochainDelai, lieDelai);
        setEmargementProchaineOuverture(prochainDelai === null ? null : Date.now() + prochainDelai);
        if (cancelled) return;
        if (lieExpected.length === 0) continue;
        const { data: lieSigned, error: lieErr } = await supabase
          .from("emargements_fc" as any)
          .select("date_emargement, demi_journee, signature_data_url, absent").filter("masque", "eq", false)
          .eq("apprenant_id", lieId);
        if (cancelled) return;
        if (lieErr) throw lieErr;
        const { next: lieNext, dues: pending } = choisirFeuilleDue(lieExpected, clesTraitees((lieSigned as any[]) || []), todayStr);
        if (!lieNext) continue;
        setEmargementApprenantId(lieId);
        setEmargementIsPratique(true);
        setEmargementPratiquePending(true);
        setEmargementExtraCreneaux(pending.filter((e) => e.date === lieNext.date && e.creneau !== lieNext.creneau).map((e) => e.creneau));
        setEmargementCreneau(lieNext.creneau);
        setEmargementDate(lieNext.date);
        setEmargementHorairesReels(Object.fromEntries(lieFenetres.filter(f => f.date_cours === lieNext.date).map(f => [f.creneau, horaireFenetre(f)])));
        setEmargementFCStatus("needed");
        return;
      }
      setEmargementApprenantId(null);

      const merged = new Map<string, { date: string; creneau: CreneauKey }>();
      for (const e of [...baseExpected, ...pratiqueExpected]) merged.set(`${e.date}|${e.creneau}`, e);
      const expected = Array.from(merged.values()).sort((a, b) =>
        a.date === b.date ? (a.creneau === "matin" ? -1 : 1) : a.date.localeCompare(b.date),
      );

      setEmargementPratiquePending(pratiqueExpected.length > 0);

      if (expected.length === 0) {
        setEmargementFCStatus("n/a");
        setEmargementCreneau(null);
        setEmargementDate(null);
        return;
      }


      // Récupère les créneaux déjà signés (ou déclarés absents) sur la plage
      const fromISO = expected[0].date;
      const toISO = expected[expected.length - 1].date;
      const { data: signedData, error: signedError } = await supabase
        .from("emargements_fc" as any)
        .select("date_emargement, demi_journee, signature_data_url, absent").filter("masque", "eq", false)
        .eq("apprenant_id", apprenant.id)
        .gte("date_emargement", fromISO)
        .lte("date_emargement", toISO);
      if (cancelled) return;
      if (signedError) throw signedError;
      const signedSet = clesTraitees((signedData || []) as any[]);
      // Créneau à signer : AUJOURD'HUI (heure de Paris) d'abord, puis les créneaux passés non signés.
      const { next, enRetard } = choisirFeuilleDue(expected, signedSet, todayStr);
      if (!next) {
        setEmargementCreneau(null);
        setEmargementDate(null);
        setEmargementExtraCreneaux([]);
        setEmargementFCStatus("signed");
        return;
      }
      // Formation pratique : signature unique pour matin + après-midi de la journée
      const pratiqueSameDay = pratiqueExpected.filter((e) => e.date === next.date);
      const isPratiqueDay = pratiqueSameDay.some((e) => e.creneau === next.creneau);
      setEmargementIsPratique(isPratiqueDay);
      setEmargementExtraCreneaux(
        isPratiqueDay
          ? pratiqueSameDay
              .filter((e) => e.creneau !== next.creneau && !signedSet.has(`${e.date}|${e.creneau}`))
              .map((e) => e.creneau)
          : [],
      );
      setEmargementEnRetard(enRetard);
      setEmargementCreneau(next.creneau);
      setEmargementDate(next.date);
      setEmargementHorairesReels(Object.fromEntries(fenetres.filter(f => f.date_cours === next.date).map(f => [f.creneau, horaireFenetre(f)])));
      setEmargementFCStatus("needed");
    };
    // Lecture impossible ≠ « rien à signer » : on le signale à l'élève (jamais marqué signé).
    check().catch(() => { if (!cancelled) { setEmargementFCStatus("erreur"); setEmargementCreneau(null); } });
    return () => {
      cancelled = true;
    };
  }, [embedded, user?.id, apprenant?.id, apprenant?.type_apprenant, apprenant?.formation_choisie, apprenant?.creneau_horaire, apprenant?.date_debut_formation, apprenant?.date_fin_formation, emargementRefreshTick, selectedModule, isInExam]);

  useEffect(() => {
    if (embedded || !user || !apprenant?.id || isInExam || emargementStatusRef.current === "skipped") return;
    const refresh = () => {
      if (emargementStatusRef.current !== "skipped" && !(emargementStatusRef.current === "needed" && signatureModalOuverteRef.current)) {
        setEmargementRefreshTick((t) => t + 1);
      }
    };
    const timer = emargementProchaineOuverture === null ? null : window.setTimeout(refresh, Math.max(100, Math.min(2147483647, emargementProchaineOuverture - Date.now() + 100)));
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', visible);
    return () => { if (timer !== null) window.clearTimeout(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible); };
  }, [embedded, user?.id, apprenant?.id, isInExam, emargementProchaineOuverture, showPresenceModal, showInactivityModal]);

  // Ouverture automatique de la feuille due : une fois par connexion et par créneau
  // (nouvelle connexion ou nouveau créneau ouvert = nouvelle présentation). Jamais bloquant.
  const emargementSuiviRef = useRef(new SuiviOuvertureEmargement());
  const cleAuth = cleAuthentification(user as any);
  useEffect(() => {
    const cle = emargementFCStatus === "needed" && emargementCreneau ? `${emargementApprenantId || apprenant?.id}|${emargementDate}|${emargementCreneau}` : null;
    if (embedded) return;
    // Jamais pendant la confirmation d'identité ni le conflit de session : la fenêtre
    // d'émargement (modale) bloquerait les clics sur ces écrans prioritaires.
    if (!identityConfirmed || alreadyConnected || showPresenceModal || showInactivityModal) return;
    // Aussi dans un module (reprise directe d'un cours) : des élèves n'ouvrent jamais
    // l'accueil et ne signaient donc jamais. Seul un examen en cours bloque l'ouverture.
    if (emargementSuiviRef.current.doitOuvrir(cleAuth, cle, isInExam)) setShowSignatureModal(true);
  }, [identityConfirmed, alreadyConnected, showPresenceModal, showInactivityModal, cleAuth, embedded, selectedModule, isInExam, emargementFCStatus, emargementCreneau, emargementDate, emargementApprenantId, apprenant?.id]);
  // Nouvelle authentification du même compte (sans remontage) : relire les feuilles dues.
  useEffect(() => { if (cleAuth) setEmargementRefreshTick((t) => t + 1); }, [cleAuth]);
  // Accès persistant « Signer les créneaux manquants » : liste serveur (dossier du compte +
  // dossiers liés par l'administration), relue à la connexion, au retour sur l'onglet et après signature.
  const creneauxEleve = useCreneauxEmargement({ userId: user?.id, apprenantId: apprenant?.id, actif: !embedded && !!user && !!apprenant?.id, cleAuth, rafraichir: emargementRefreshTick });
  const [showCreneauxManquants, setShowCreneauxManquants] = useState(false);


  // Track section navigation (Accueil / Examens / Notes) so the activity report
  // always knows which area of the platform the student was on, even when no
  // module was opened during the session.
  useEffect(() => {
    if (!isStudentSession || !connexionId) return;
    const sectionLabel =
      activeTab === "accueil" ? "Accueil — Liste des modules"
      : activeTab === "examens" ? "Examens blancs"
      : "Notes & Résultats";
    trackModuleActivity(0, sectionLabel, "open_section");
  }, [activeTab, isStudentSession, connexionId, trackModuleActivity]);


  // Activités du registre (jeux) confirmées par le serveur, pour CE compte uniquement.
  const activitesEleve = useActivitesTermineesEleve(apprenant?.id);

  const handleModuleCompleted = useCallback((_moduleId: number) => {
    // A child notification is not server proof. Reread without optimistic completion.
    setCompletionsReloadToken(t => t + 1);
  }, []);

  // Scroll auto en haut lors de l'ouverture d'un module
  useEffect(() => {
    if (selectedModule) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "auto" });
        document.scrollingElement?.scrollTo?.({ top: 0, behavior: "auto" });
      });
    }
  }, [selectedModule?.id]);

  const handleTrackCours = useCallback((moduleId: number, coursTitle: string) => {
    trackModuleActivity(moduleId, coursTitle, "open_cours");
  }, [trackModuleActivity]);

  const handleLearnerQuizActivity = useCallback(() => {
    const now = Date.now();
    if (now - lastQuizActivityAtRef.current < 5_000) return;
    void markActivity().then((updated) => {
      if (updated) lastQuizActivityAtRef.current = Date.now();
    });
  }, [markActivity]);

  const apprenantInfoForModule = useMemo(() => apprenant ? {
    nom: apprenant.nom,
    prenom: apprenant.prenom,
    email: apprenant.email || undefined,
    telephone: apprenant.telephone || undefined,
    adresse: apprenant.adresse || undefined,
    code_postal: apprenant.code_postal || undefined,
    ville: apprenant.ville || undefined,
    date_naissance: apprenant.date_naissance || undefined,
    formation_choisie: apprenant.formation_choisie || null,
  } : null, [
    apprenant?.nom,
    apprenant?.prenom,
    apprenant?.email,
    apprenant?.telephone,
    apprenant?.adresse,
    apprenant?.code_postal,
    apprenant?.ville,
    apprenant?.date_naissance,
    apprenant?.formation_choisie,
  ]);

  const handleBackFromModule = useCallback(async () => {
    setSelectedModule(null);
    actualisationRef.current?.dejaRelue(); // relecture complète juste en dessous
    // Re-fetch completions to pick up any quiz results saved during the module
    if (apprenant?.id) {
      const requestId = ++completionsRequestRef.current;
      const [completionsResult, { data: examData }, etatsServeur, preuvesQuiz, reponsesQuizOrigine] = await Promise.all([
        fetchModuleCompletions(apprenant.id),
        supabase
          .from("apprenant_quiz_results" as any)
          .select("id, quiz_id, matiere_id, matiere_nom, note_sur_20, score_obtenu, score_max, tentative, completed_at, created_at, details")
          .eq("apprenant_id", apprenant.id)
          .eq("quiz_type", "examen_blanc"),
        // Verdict serveur unique ; erreur de lecture = progression non affichée (jamais un faux terminé).
        chargerEtatCompletionServeur(apprenant.id).catch((e) => { console.error("[CoursPublic] état serveur indisponible", e); return null as Map<number, EtatCompletionServeur> | null; }),
        chargerPreuvesQuizModules(apprenant.id),
        chargerReponsesQuizOrigine(apprenant.id).catch((e) => { console.error("[CoursPublic] réponses quiz illisibles", e); return null; }),
      ]);
      if (completionsResult.ok && etatsServeur && requestId === completionsRequestRef.current) {
        const completionRows = projeterProgressionConfirmee(completionsResult.rows, apprenant.id, etatsServeur, preuvesQuiz);
        // Lecture seule : le tableau de bord n'écrit jamais de statut (serveur seule autorité).
        setCompletedModuleIds(computeFullyCompletedModuleIds(completionRows));

        const scores: Record<number, { score_obtenu: number | null; score_max: number | null }> = {};
        completionRows.forEach((d) => {
          const normalizedId = normalizeModuleIdForDashboard(Number(d.module_id));
          scores[normalizedId] = { score_obtenu: d.score_obtenu, score_max: d.score_max };
        });
        setModuleScores(scores);
        setModuleCompletionsForNotes(completionRows as any);
        setPreuvesQuizDashboard({ owner: apprenant.id, proofs: preuvesQuiz as any[] });
        setReponsesQuizDashboard({ owner: apprenant.id, rows: reponsesQuizOrigine as any[] | null });
        setCompletionsOwner(apprenant.id);
        setCompletionsError(false);
        setCompletionsLoaded(true);
      } else if (requestId === completionsRequestRef.current) {
        setCompletionsError(true);
      }

      if (examData && requestId === completionsRequestRef.current) {
        setExamBlancRows(examData as any[]);
      }
    }
  }, [apprenant?.id]);

  const handleRetourModuleRef = useRef(handleBackFromModule);
  handleRetourModuleRef.current = handleBackFromModule;
  const handleRetourModule = useCallback(() => { setSelectedExerciseTarget(null); void handleRetourModuleRef.current(); }, []);

  const handleLogout = useCallback(async (): Promise<boolean> => {
    // Tablette partagée : toutes les files de réponses du compte actif doivent
    // être confirmées par le serveur AVANT la déconnexion. Échec = compte
    // laissé ouvert, files intactes, message clair.
    let flush: { ok: boolean; nonConfirmees?: any[] } = { ok: false };
    try {
      flush = await flushToutesFilesAvantDeconnexion({ userId: user?.id ?? null, apprenantId: apprenant?.id ?? null });
    } catch { flush = { ok: false }; }
    if (!flush.ok) {
      toast.error(messageDeconnexionSuspendue(flush), { duration: 15000 });
      return false;
    }
    await endConnexion();
    if (!(await signOut())) {
      toast.error("Déconnexion impossible : votre compte reste ouvert. Réessayez.", { duration: 15000 });
      return false;
    }
    setApprenant(null);
    setSelectedFormation(null);
    setApprenantFetchError(null);
    setIdentityConfirmed(false);
    lastKnownUserIdRef.current = null;
    fetchAttemptRef.current = 0;
    lastFetchedUserIdRef.current = null;
    return true;
  }, [endConnexion, signOut, user?.id, apprenant?.id]);

  // Bind the force-disconnect implementation used by inactivity/presence hooks
  useEffect(() => {
    forceDisconnectImplRef.current = async () => {
      toast.warning("Déconnexion automatique pour inactivité prolongée (30 min sans activité + 5 min sans réponse).");
      if (await handleLogout()) navigate("/cours-en-ligne", { replace: true });
    };
  }, [handleLogout, navigate]);

  // Identity confirmation modal (shown at EVERY login, for all learners
  // including e-learning). State only, no persistence: reset on logout,
  // so the next login always re-prompts.
  // Règle définitive : une signature manquante ne bloque JAMAIS l'accès.
  // Bandeau « Signature en attente » + bouton qui ouvre la signature.
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const signatureModalOuverteRef = useRef(false);
  signatureModalOuverteRef.current = showSignatureModal;

  const handleConfirmIdentity = useCallback(() => {
    setIdentityConfirmed(true);
  }, []);

  // Refus d'identité : fermeture locale IMMÉDIATE, sans attendre aucun flush ni le serveur.
  // Aucun flush n'est lancé (il échouerait sans session) : files et brouillons restent
  // intacts sur l'appareil, liés au compte, et repartent à la prochaine connexion.
  // La fermeture serveur de connexion est lancée avant signOut, sans être attendue.
  const handleDenyIdentity = useCallback(async (): Promise<{ ok: boolean; synchronisationEnAttente: boolean; detail?: string }> => {
    try { void endConnexion().catch(() => { /* au mieux */ }); } catch { /* au mieux */ }
    const r = await signOutLocalVerifie();
    if (!r.ok) return { ok: false, synchronisationEnAttente: false, detail: r.detail };
    toast.warning("Vous êtes déconnecté. Les réponses éventuellement non synchronisées restent conservées sur cet appareil et seront envoyées à votre prochaine connexion.", { duration: 15000 });
    setIdentityConfirmed(false);
    setApprenant(null);
    setSelectedFormation(null);
    setApprenantFetchError(null);
    lastKnownUserIdRef.current = null;
    fetchAttemptRef.current = 0;
    lastFetchedUserIdRef.current = null;
    return { ok: true, synchronisationEnAttente: true };
  }, [endConnexion, signOutLocalVerifie]);

  const pageContent = useMemo(() => {

  // Admin should never see the learner portal — redirect to dashboard
  if (!embedded && user && profile?.role === "admin") {
    return <Navigate to="/" replace />;
  }


  // NOTE: on ne déclenche PLUS le spinner plein écran quand `user` est là mais
  // `session` est temporairement null (refresh de token Supabase). Sinon l'écran
  // tremble entre le spinner et le bandeau "Chargement du profil…" plusieurs fois
  // par seconde pendant le keep-alive.
  if ((!embedded && authLoading && !(apprenant && selectedModule)) || (apprenantLoading && !selectedModule)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        <p className="text-sm text-muted-foreground">Chargement de votre espace apprenant…</p>
        {apprenantLoading && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              fetchAttemptRef.current = 0;
              setApprenantLoading(false);
              setApprenantFetchError(
                `Chargement interrompu manuellement${typeof navigator !== "undefined" && !navigator.onLine ? " (Aucune connexion internet détectée)" : ""}. Raison probable : connexion lente ou serveur injoignable. Cliquez sur Réessayer.`
              );
            }}
          >
            Arrêter le chargement
          </Button>
        )}
      </div>
    );
  }

  // Jamais de bilan, quiz, examen ou note affiché vide sans connexion confirmée :
  // la page (et ses lectures) n'est montée qu'une fois la connexion valide,
  // puis tout est relu depuis le serveur après reconnexion.
  if (!embedded && !authLoading && apprenant && connexionEleve === "absente") {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <p className="text-sm text-amber-800">
            Session expirée, reconnectez-vous. Vos réponses sont conservées et réapparaîtront après la reconnexion.
          </p>
        </div>
        <StudentLogin onLogin={() => {}} />
      </div>
    );
  }
  if (!embedded && !user && !authLoading && apprenant) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-4 text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        <p className="text-sm text-muted-foreground">Vérification de votre connexion…</p>
      </div>
    );
  }

  // Auth required (unless embedded in admin)
  if (!embedded && !user && !apprenant) {
    return <StudentLogin onLogin={() => {}} />;
  }

  // Authenticated but apprenant profile not yet loaded — show warning banner, NEVER block fully
  if (!embedded && user && !apprenant) {
    if (apprenantLoading) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="text-sm text-muted-foreground">Chargement de votre espace apprenant…</p>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-800">
              {apprenantFetchError || "Chargement du profil en cours…"}{" "}
              <button
                className="underline font-medium"
                onClick={() => {
                  fetchAttemptRef.current = 0;
                  setFetchNonce((value) => value + 1);
                }}
              >
                Réessayer
              </button>
            </p>
          </div>
          <Button size="sm" variant="outline" className="shrink-0 text-xs" onClick={() => void handleLogout()}>
            Se déconnecter
          </Button>
        </div>
        <div className="flex-1 p-4 text-center text-muted-foreground flex items-center justify-center">
          <p>Vos modules se chargeront automatiquement dès que la connexion sera rétablie.</p>
        </div>
      </div>
    );
  }
  if (!embedded && user && apprenant) {
    const now = new Date();
    now.setHours(12, 0, 0, 0);

    // Les accès démarrent le premier jour réel de formation : jamais J-1.
    // Règle partagée avec la convocation (src/lib/accesCoursFenetre.ts).
    const isFC = isFormationContinue(apprenant?.type_apprenant, apprenant?.formation_choisie);
    const acces = calculerAccesCours({
      apprenant: apprenant as any,
      isFC,
      isPresentiel: isPresentielType(apprenant?.type_apprenant, apprenant?.formation_choisie, apprenant?.creneau_horaire),
      fenetreSession: sessionAccessWindow,
      maintenant: now,
    });
    const isAccessAllowed = acces.autorise || extensionAcces.data?.autorise === true;
    const debutEffectif = acces.debut;
    const fin = acces.fin;

    if (!isAccessAllowed) {
      if (extensionAcces.isLoading || extensionAcces.isError) return <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background text-foreground"><p>{extensionAcces.isError ? 'Vérification de votre accès impossible.' : 'Vérification de votre accès…'}</p>{extensionAcces.isError && <Button variant="outline" onClick={() => extensionAcces.refetch()}>Réessayer</Button>}</div>;
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="text-center max-w-md">
            <div className="text-6xl mb-4">🔒</div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Accès non disponible</h1>
            <p className="text-slate-500 mb-4">
              {!debutEffectif || !fin
                ? "Votre accès aux cours en ligne n'a pas encore été configuré. Contactez votre centre de formation."
                : now < debutEffectif
                  ? `Votre accès sera disponible à partir du ${debutEffectif.toLocaleDateString('fr-FR')}.`
                  : `Votre accès a expiré le ${fin.toLocaleDateString('fr-FR')}. Contactez votre centre de formation.`
              }
            </p>
            <Button variant="destructive" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="w-3.5 h-3.5 mr-1" />
              Déconnexion
            </Button>
          </div>
        </div>
      );
    }
  }

  // Émargement obligatoire :
  //  - Formation continue (FC) : matin / après-midi
  //  - Présentiel : matin / après-midi / soir, selon les blocs agenda du jour
  // Bloque l'accès aux cours tant que la signature du créneau n'est pas effectuée.
  const isFC =
    !embedded &&
    !!user &&
    !!apprenant?.id &&
    isFormationContinue(apprenant?.type_apprenant, apprenant?.formation_choisie);

  const isPres =
    !embedded &&
    !!user &&
    !!apprenant?.id &&
    !isFC &&
    isPresentielType(apprenant?.type_apprenant, apprenant?.formation_choisie, apprenant?.creneau_horaire);

  // Écran d'identité avant un NOUVEL examen blanc : présentiel certain uniquement (ambigu ou e-learning = rien).
  const confirmationPresentielEB =
    !embedded && !!user && !!apprenant?.id && !isFC && modeExamenBlancStrict(apprenant) === "presentiel"
      ? { nom: apprenant?.nom ?? null, prenom: apprenant?.prenom ?? null }
      : null;

  // Dernier jour de FC : on n'autorise PAS le bypass "skipped" — toutes les
  // signatures doivent être régularisées avant d'accéder aux cours.
  const isFCLastDay = (() => {
    if (!isFC) return false;
    const endStr = apprenant?.date_fin_formation;
    if (!endStr) return false;
    const end = new Date(endStr.slice(0, 10) + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today.getTime() >= end.getTime();
  })();

  const needsEmargement =
    (isFC || isPres || emargementPratiquePending) &&
    emargementFCStatus !== "signed" &&
    emargementFCStatus !== "n/a" &&
    (isFCLastDay ? emargementFCStatus !== "checking" : emargementFCStatus !== "skipped");


  // Règle définitive (30/09) : une signature manquante ne bloque jamais l'accès.
  // Rappel non bloquant affiché dans l'espace élève (bandeau + bouton Signer).
  const signatureEnAttente = needsEmargement && emargementFCStatus !== "checking" && emargementFCStatus !== "erreur";
  // La liste serveur prime : tout créneau ouvert et vide garde un accès visible, même après
  // fermeture de la fenêtre automatique, dans un module ou au retour d'un examen.
  const nbCreneauxASigner = creneauxEleve.aSigner.length;
  const nbPasses = creneauxEleve.lu ? creneauxEleve.aSigner.filter((c) => c.date < maintenantParis().dateISO).length : emargementEnRetard;
  const erreurFeuilles = creneauxEleve.erreur ?? (emargementFCStatus === "erreur" && (isFC || isPres || emargementPratiquePending) ? "connexion ou serveur indisponible" : null);
  const signatureBloquee = !identityConfirmed || alreadyConnected || showPresenceModal || showInactivityModal || isInExam;
  const bandeauSignature = !embedded && (nbCreneauxASigner > 0 || signatureEnAttente) ? (
    <div data-testid="bandeau-signature-en-attente" className="fixed inset-x-0 bottom-0 z-40 bg-amber-100 border-t border-amber-300 text-amber-900 pb-[env(safe-area-inset-bottom)] shadow-lg">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
        <span>📝 <strong>Signature en attente</strong> — merci de signer votre feuille d'émargement (obligatoire pour votre dossier de formation).{nbPasses > 0 ? ` ${nbPasses} créneau${nbPasses > 1 ? "x" : ""} passé${nbPasses > 1 ? "s" : ""} non signé${nbPasses > 1 ? "s" : ""} : la date du cours est conservée et l'heure réelle de signature est enregistrée.` : ""}</span>
        <Button size="sm" data-testid="bouton-creneaux-manquants" disabled={signatureBloquee} onClick={() => { setShowCreneauxManquants(true); void creneauxEleve.recharger(); }}>Signer les créneaux manquants{nbCreneauxASigner > 0 ? ` (${nbCreneauxASigner})` : ""}</Button>
      </div>
    </div>
  ) : !embedded && erreurFeuilles ? (
    <div data-testid="bandeau-signature-erreur" className="fixed inset-x-0 bottom-0 z-40 bg-amber-100 border-t border-amber-300 text-amber-900 pb-[env(safe-area-inset-bottom)] shadow-lg">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
        <span>⚠️ Impossible de vérifier vos feuilles d'émargement pour le moment : {erreurFeuilles}. Rien n'indique que tout est signé.</span>
        <Button size="sm" variant="outline" onClick={() => { setEmargementRefreshTick((t) => t + 1); void creneauxEleve.recharger(); }}>Réessayer</Button>
      </div>
    </div>
  ) : null;
  const listeCreneauxManquants = showCreneauxManquants && !signatureBloquee && !embedded && user && apprenant?.id ? (
    <SignaturesManquantesDialog
      open
      onClose={() => setShowCreneauxManquants(false)}
      dossiers={creneauxEleve.dossiers}
      erreur={creneauxEleve.erreur}
      chargement={creneauxEleve.chargement}
      lu={creneauxEleve.lu}
      onRecharger={creneauxEleve.recharger}
      onSigne={() => setEmargementRefreshTick((t) => t + 1)}
      userId={effectiveUserId!}
      apprenant={{ nom: apprenant.nom, prenom: apprenant.prenom, type_apprenant: apprenant.type_apprenant, formation_choisie: apprenant.formation_choisie }}
    />
  ) : null;
  const modalSignature = signatureEnAttente && showSignatureModal && !showCreneauxManquants && !isInExam && !showPresenceModal && !showInactivityModal && (embedded || (identityConfirmed && !alreadyConnected)) && emargementFCStatus === "needed" && emargementCreneau ? (
    <EmargementFCModal
      key={`${emargementDate || "today"}|${emargementCreneau}`}
      apprenantId={emargementApprenantId || apprenant!.id!}
      userId={effectiveUserId!}
      apprenantNom={apprenant!.nom}
      apprenantPrenom={apprenant!.prenom}
      creneau={emargementCreneau}
      extraCreneaux={emargementExtraCreneaux}
      pratique={emargementIsPratique}
      horairesReels={emargementHorairesReels}
      mode={emargementMode}
      dateEmargement={emargementDate || undefined}
      required={false}
      onSigned={() => { setShowSignatureModal(false); setEmargementRefreshTick((t) => t + 1); }}
      onSkipped={() => setShowSignatureModal(false)}
    />
  ) : null;

  // Documents à compléter : écran ouvert uniquement à la demande, avec retour permanent aux cours.
  if (apprenant?.id && documentsOuverts) {
    return (
      <PrerequisAdministratifs etat={prerequisQuery.data} erreur={prerequisQuery.isError} chargement={prerequisQuery.isLoading || prerequisQuery.isFetching}
        onRafraichir={() => { void prerequisQuery.refetch(); }} apprenantId={apprenant.id} apprenantType={apprenant.type_apprenant || null} apprenantInfo={apprenantInfoForModule} onFermer={() => setDocumentsOuverts(false)} />
    );
  }

  // Module detail view
  if (selectedModule) {
    const bilanId = BILAN_MODULE_IDS[selectedModule.id];
    const examenBlancType = EXAMEN_BLANC_MODULE_IDS[selectedModule.id];
    if (bilanId) {
      // Bilan modules open ExamensBlancsPage directly
      return (
        <div className="min-h-screen bg-background p-4">
          <Button variant="ghost" size="sm" className="mb-4" onClick={() => requestExamExit(() => setSelectedModule(null))}>
            <ChevronRight className="w-4 h-4 mr-1 rotate-180" /> Retour
          </Button>
          <ExamensBlancsPage
            defaultBilanId={bilanId}
            apprenantId={apprenant?.id || null}
            userId={effectiveUserId || null}
            apprenantType={apprenant?.type_apprenant || null}
            isPresentiel={!["vtc-elearning", "taxi-elearning", "taxi-pour-vtc-elearning"].includes(selectedFormation)}
            onExamStateChange={handleExamStateChange}
            onLearnerActivity={handleLearnerQuizActivity}
          />
        </div>
      );
    }
    if (examenBlancType) {
      // Examens blancs modules open ExamensBlancsPage filtered by type
      return (
        <div className="min-h-screen bg-background p-4">
          <Button variant="ghost" size="sm" className="mb-4" onClick={() => requestExamExit(() => setSelectedModule(null))}>
            <ChevronRight className="w-4 h-4 mr-1 rotate-180" /> Retour
          </Button>
          <ErrorBoundary>
            <ExamensBlancsPage
              apprenantId={apprenant?.id || null}
              userId={effectiveUserId || null}
              apprenantType={examenBlancType}
              isPresentiel={!["vtc-elearning", "taxi-elearning", "taxi-pour-vtc-elearning"].includes(selectedFormation)}
              confirmationPresentiel={confirmationPresentielEB}
              onExamStateChange={handleExamStateChange}
              onLearnerActivity={handleLearnerQuizActivity}
            />
          </ErrorBoundary>
        </div>
      );
    }
    // Module 87 (Bilan fin de formation FC VTC) est désormais rendu comme un module quiz standard via StableModuleDetailView ci-dessous.
    return (
      <div className={`min-h-screen bg-background${bandeauSignature ? " pb-28" : ""}`}>
        {bandeauSignature}
        {modalSignature}
        {listeCreneauxManquants}
        <ErrorBoundary>
          <StableModuleDetailView
            key={`${apprenant?.id ?? "preview"}:${selectedModule.id}`}
            module={selectedModule}
            initialExerciseId={selectedExerciseTarget}
            activitesEtat={completionsLoaded && completionsOwner === apprenant?.id && activitesEleve.pret
              ? activitesModuleEleve(selectedModule.id, modulesAttribuesDashboard(selectedFormation, apprenant?.modules_autorises, apprenant?.id), moduleCompletionsForNotes, activitesEleve.termines, apprenant?.id)
              : null}
            onBack={handleRetourModule}
            studentOnly
            apercuAdmin={!!(embedded && apprenantOverride)}
            apprenantId={apprenant?.id || null}
            onModuleCompleted={handleModuleCompleted}
            apprenantType={apprenant?.type_apprenant || null}
            isPresentiel={!["vtc-elearning", "taxi-elearning", "taxi-pour-vtc-elearning"].includes(selectedFormation)}
            hideFormulaires={apprenant?.email === "demo-vtc@ftransport.fr" || masquerFormulairesIntroduction(parcoursVersion, prerequisQuery.data)}
            onTrackCours={handleTrackCours}
            onLearnerActivity={handleLearnerQuizActivity}
            apprenantInfo={apprenantInfoForModule}
          />
        </ErrorBoundary>
      </div>
    );
  }

  // If embedded (admin preview) and no formation selected, show formation picker
  // If student has no formation mapped, also show picker
  if (!selectedFormation) {
    return (
      <div className={embedded ? "p-6" : "min-h-screen bg-slate-50 flex items-center justify-center p-4"}>
        <div className="max-w-2xl w-full">
          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2">
              {embedded ? "Aperçu apprenant" : `Bienvenue ${apprenant?.prenom || ""}`}
            </h1>
            <p className="text-slate-500">Sélectionnez une formation pour voir les cours</p>
          </div>
          <div className="grid gap-3">
            {FORMATIONS.map((f) => (
              <button
                key={f.id}
                onClick={() => setSelectedFormation(f.id)}
                className="w-full text-left bg-white rounded-xl border border-slate-200 p-5 hover:border-primary/50 hover:shadow-md transition-all flex items-center justify-between group"
              >
                <div>
                  <h2 className="font-semibold text-slate-800 group-hover:text-primary transition-colors">
                    {f.label}
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    {MODULES_DATA.filter((m) => m.formations.includes(f.id)).length} modules
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-primary transition-colors" />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Dashboard
  const formation = FORMATIONS.find((f) => f.id === selectedFormation)!;
  const filteredSourceModules = modulesAttribuesDashboard(selectedFormation, apprenant?.modules_autorises, apprenant?.id);
  const moduleEmargement = moduleEmargementPresentiel(selectedFormation);

  const modules = filteredSourceModules.map((module) => ({
    ...module,
    nom: getModuleDisplayName(selectedFormation, module.id, module.nom),
  }));

  // Ouverture directe d'un module via ?module=<id> (lien envoyé dans les e-mails pratiques)
  if (!deepLinkChecked && !selectedModule && modules.length > 0) {
    setDeepLinkChecked(true);
    const mid = Number(new URLSearchParams(window.location.search).get('module'));
    if (mid) {
      const target = modules.find((m) => m.id === mid);
      if (target) setSelectedModule(target);
    }
  }



  const completionsByModuleId = moduleCompletionsForNotes.reduce<Record<number, any[]>>((acc, completion) => {
    const normalizedId = normalizeModuleIdForDashboard(Number(completion.module_id));
    if (!acc[normalizedId]) acc[normalizedId] = [];
    acc[normalizedId].push(completion);
    return acc;
  }, {});


  const moduleRealizedPointsById = modules.reduce<Record<number, string[]>>((acc, module) => {
    const rows = completionsByModuleId[module.id] || [];
    const pointLabels = new Set<string>();

    rows.forEach((row) => {
      getCompletionPointLabels(row, module.id).forEach((label) => pointLabels.add(label));
    });

    acc[module.id] = Array.from(pointLabels).sort((a, b) => {
      const aNum = parseInt(a, 10) || 0;
      const bNum = parseInt(b, 10) || 0;
      if (aNum !== bNum) return aNum - bNum;
      const aPartMatch = a.match(/\.(\d+)/);
      const bPartMatch = b.match(/\.(\d+)/);
      return (aPartMatch ? Number(aPartMatch[1]) : 0) - (bPartMatch ? Number(bPartMatch[1]) : 0);
    });

    return acc;
  }, {});

  // Completed counters use the validation evidence, not today's edited questions.
  const moduleQuizStatsById = modules.reduce<Record<number, { completedQuizzes: number; totalQuizzes: number; completedLabels: string[]; remainingLabels: string[]; remainingQuizzes?: Array<{ id: string; label: string; missingQuestionIds: string[] }> }>>((acc, module) => {
    const rows = completionsByModuleId[module.id] || [];
    const allLabels = new Set<string>();
    const doneLabels = new Set<string>();
    const exosRepondus = new Set<string>();
    const questionsRepondues = new Map<string, Set<string>>();

    rows.forEach((row) => {
      const details = Array.isArray(row?.details) ? row.details : [];
      details.forEach((detail: any) => {
        const answer = detail?.reponseEleve;
        const repondu = answer !== null && answer !== undefined && `${answer}`.trim() !== "";
        if (repondu && detail?.exerciceId !== undefined && detail?.exerciceId !== null) {
          exosRepondus.add(String(detail.exerciceId));
          if (detail?.questionId !== undefined && detail?.questionId !== null) {
            const cle = String(detail.exerciceId);
            if (!questionsRepondues.has(cle)) questionsRepondues.set(cle, new Set());
            questionsRepondues.get(cle)?.add(String(detail.questionId));
          }
        }
        const exerciseTitle = typeof detail?.exerciceTitre === "string" ? detail.exerciceTitre : "";
        const pointLabel = getPointLabelFromExerciseTitle(exerciseTitle, module.id);
        if (pointLabel) {
          allLabels.add(pointLabel);
          if (repondu) doneLabels.add(pointLabel);
        }
      });
    });

    // Quiz attendus = liste réelle du module, comptée quiz par quiz (comme la page du module).
    const attendus = quizAttendusParModule[module.id];
    if ((attendus && attendus.length > 0) || rows.some((r) => r.status === "completed" && Array.isArray(r.details) && r.details.some((d: any) => d.exerciceId != null && d.questionId != null))) {
      // Même preuve que le serveur : tentatives d'origine soumises du compte + verdict etat_completion_modules.
      const ownerPreuves = apprenant?.id && preuvesQuizDashboard?.owner === apprenant.id ? preuvesQuizDashboard.proofs : [];
      acc[module.id] = compterQuizModule(rows, attendus ?? [], {
        exosSoumis: apprenant?.id ? exosSoumisDuModuleDashboard(ownerPreuves, module.id, apprenant.id) : new Set(),
        preuveServeurComplete: rows.some((r: any) => r.status === "completed" && r.preuve_serveur === true) ? true : null,
      });
      return acc;
    }
    const completedLabelsArr = Array.from(doneLabels).sort();
    const remainingLabelsArr = Array.from(allLabels).filter(l => !doneLabels.has(l)).sort();

    acc[module.id] = {
      completedQuizzes: doneLabels.size,
      totalQuizzes: allLabels.size,
      completedLabels: completedLabelsArr,
      remainingLabels: remainingLabelsArr,
    };
    return acc;
  }, {});

  // Listes nominatives (confirmés / en attente) : mêmes règles que le détail du module.
  const listesQuizParModule: Record<number, ListesQuiz> = {};
  for (const module of modules) {
    const stats: any = moduleQuizStatsById[module.id];
    const requis = stats?.requiredQuizzes as Array<{ id: string; label: string }> | undefined;
    if (!requis?.length || !apprenant?.id) continue;
    if (questionsServeurDashboard === undefined) continue;
    const lignesBrutes = reponsesQuizDashboard?.owner === apprenant.id ? reponsesQuizDashboard.rows : null;
    const lignes = questionsServeurDashboard === null ? null : lignesBrutes;
    // Même verdict strict que le détail du module (moduleConfirmeServeur) : preuve inconnue = non confirmé.
    const etat = (completionsByModuleId[module.id] || []).find((r: any) => moduleConfirmeServeur({ status: r?.status, preuve_complete: r?.preuve_serveur }));
    const attendus = quizAttendusParModule[module.id];
    listesQuizParModule[module.id] = listesQuizModule({
      requis,
      serveur: lignes ? etatServeurQuizModule(lignes, module.id, apprenant.id, questionsServeurDashboard?.get(Number(module.id)) ?? new Map()) : null,
      moduleConfirme: !!etat,
      affichables: attendus?.length ? new Set(attendus.map((q) => String(q.id))) : undefined,
      reponsesLocales: (id) => Object.values(getPendingAnswers(apprenant.id, `module_${module.id}_exo_${id}`) ?? {}).filter((v) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0)).length,
    });
  }

  // Affichage seul : compteur et « Reste » issus des mêmes listes nominatives (preuve serveur).
  const quizAffiche = (id: number) => {
    const base = moduleQuizStatsById[id];
    const l = listesQuizParModule[id];
    if (!base || !l) return base;
    return { ...base, completedQuizzes: l.confirmes.length, totalQuizzes: l.confirmes.length + l.enAttente.length,
      remainingLabels: l.enAttente.map((q) => q.label) };
  };

  // Compute examen blanc stats per module (35=VTC, 36=TAXI, 37=TA, 38=VA)
  const examIdsForType = (type: "VTC" | "TAXI" | "TA" | "VA") =>
    examensActuels.filter(e => e.type === type && !e.id.startsWith("bilan-")).map(e => e.id);
  const EXAMEN_BLANC_EXAM_IDS: Record<number, string[]> = {
    35: examIdsForType("VTC"),
    36: examIdsForType("TAXI"),
    37: examIdsForType("TA"),
    38: examIdsForType("VA"),
  };

  const examBlancStatsById = modules.reduce<Record<number, { completed: number; total: number }>>((acc, module) => {
    const examIds = EXAMEN_BLANC_EXAM_IDS[module.id];
    if (examIds) {
      const completed = examIds.filter(id => examBlancCompletedIds.has(id)).length;
      acc[module.id] = { completed, total: examIds.length };
    }
    return acc;
  }, {});

  // Source unique d'affichage (getLearnerModuleDisplayState) : Terminé serveur
  // monotone, compteurs actuels seulement en complément, jamais en rétrogradation.
  const moduleProgressById = modules.reduce<Record<number, { isDone: boolean; hasProgress: boolean; enValidation: boolean }>>((acc, module) => {
    const rows = completionsByModuleId[module.id] || [];
    const display = getLearnerModuleDisplayState({
      loaded: completionsLoaded,
      serverCompleted: completedModuleIds.has(module.id),
      // completedModuleIds a déjà appliqué le verdict RPC au module parent.
      // Les sous-lignes/compteurs incomplets ne peuvent pas opposer un second veto.
      quizStats: moduleQuizStatsById[module.id],
      examStats: examBlancStatsById[module.id],
      hasProgress: rows.some(hasModuleCompletionProgress),
    });
    acc[module.id] = {
      isDone: display.isDone,
      hasProgress: display.status === "en_cours" || display.status === "validation_en_cours" || display.isDone,
      enValidation: display.status === "validation_en_cours",
    };
    return acc;
  }, {});

  // Module 64 ajouté pour un parcours terminé avant la borne : consultable, hors compteur (aucune régression).
  const idsModulesExiges = new Set(modulesExigesDashboard(selectedFormation, apprenant?.modules_autorises, (moduleCompletionsForNotes ?? []) as any[], apprenant?.date_fin_cours_en_ligne).map((m) => m.id));
  // Verdict RPC complet prioritaire ; registre seulement en l'absence de ce verdict.
  const progressionModules = completionsLoaded && completionsOwner === apprenant?.id && activitesEleve.pret
    ? progressionModulesEleve(modules.filter((m) => idsModulesExiges.has(m.id)).map((m) => ({ id: m.id, nom: m.nom })), (id) => !!moduleProgressById[id]?.isDone, activitesEleve.termines, undefined, apprenant?.id, moduleCompletionsForNotes)
    : null;
  const progressionDisponible = progressionModules?.etat === "ok" ? progressionModules : null;
  const completedCount = progressionDisponible?.termines;
  const remainingIds = new Set(progressionDisponible?.restants.map((m) => m.id) ?? []);
  const remainingModules = progressionDisponible ? modules.filter((m) => remainingIds.has(m.id) || (!idsModulesExiges.has(m.id) && !moduleProgressById[m.id]?.isDone)) : [];
  const doneModules = progressionDisponible ? modules.filter((m) => moduleProgressById[m.id]?.isDone && !remainingIds.has(m.id) && !exceptionModulesEleve(apprenant?.id)?.rubriquesHorsCompteur.includes(m.id)) : [];
  // Jeux du registre par module : même source que le compteur (requis/dispensés/facultatifs), lecture seule.
  const activitesParModule: Record<number, EtatActivitesModuleEleve> = progressionModules
    ? Object.fromEntries(modules.map((m) => [m.id, activitesModuleEleve(m.id, modules, moduleCompletionsForNotes, activitesEleve.termines, apprenant?.id)]))
    : {};
  const inProgressModules = modules.filter((m) => !moduleProgressById[m.id]?.isDone && moduleProgressById[m.id]?.hasProgress);
  const lowModules = remainingModules.filter((m) => !moduleProgressById[m.id]?.hasProgress).slice(0, 3);
  const studentName = apprenant ? `${apprenant.prenom} ${apprenant.nom}` : "Apprenant";

  // Check if a module was the last one the learner was on
  const isLastModule = (id: number) => lastModuleId?.owner===apprenant?.id && lastModuleId?.id===id;

  // E-learning sequential order enforcement
  const ELEARNING_FORMATION_IDS: FormationId[] = ["vtc-elearning", "taxi-elearning", "taxi-pour-vtc-elearning"];
  const isElearning = ELEARNING_FORMATION_IDS.includes(selectedFormation);

  const normalizedTypeApprenant = normalizeFormationKey(apprenant?.type_apprenant);
  const normalizedFormationChoisie = normalizeFormationKey(apprenant?.formation_choisie);

  // Introduction module IDs (first module of each formation)
  const INTRO_MODULE_IDS = new Set([1, 26, 31, 32, 33, 34]);

  // Modules always unlocked even in e-learning (no sequential gate)
  const ALWAYS_UNLOCKED_IDS = new Set([70, 71, 72, 73, ...(equipementsTaxiAjoute(selectedFormation, apprenant?.modules_autorises) ? [64] : [])]);

  // Module Pratique (VTC = 8, TAXI = 6) : débloqué pour tous les apprenants
  // e-learning (accord du responsable, 13/10/2026), sans attendre les modules
  // précédents.
  const PRATIQUE_MODULE_IDS = new Set([6, 8]);

  const unlockState = computeUnlockState({
    modules,
    completedModuleIds,
    moduleQuizStatsById,
    examBlancStatsById,
    isElearning,
    introModuleIds: INTRO_MODULE_IDS,
    alwaysUnlockedIds: ALWAYS_UNLOCKED_IDS,
  });
  const { effectivelyCompletedIds, unlockedModuleIds } = unlockState;
  appliquerDerogationsModules(unlockState, modules, derogationsModules.data ?? []);

  // Règle générale e-learning (accord du responsable, 13/10/2026) : le module
  // Pratique est débloqué pour tous les apprenants e-learning, sans modifier
  // leur progression enregistrée ni la règle séquentielle des autres modules.
  applyPratiqueUnlockElearning(
    unlockedModuleIds,
    modules,
    isElearning,
    PRATIQUE_MODULE_IDS,
  );

  // Check if the Introduction (first module) is completed.
  // Fallback : toute ligne `apprenant_module_completion` avec un `completed_at`
  // pour le module d'intro (ou son ID brut) suffit — évite d'afficher à tort
  // le rappel "à refaire" aux apprenants qui l'ont déjà validé.
  const firstModuleId = modules[0]?.id;
  const hasAnyIntroCompletionRow = moduleCompletionsForNotes.some((row) => {
    const mid = Number(row?.module_id);
    return (
      row?.status === "completed" &&
      (mid === firstModuleId || INTRO_MODULE_IDS.has(mid))
    );
  });
  const introCompleted =
    modules.length > 0 &&
    (effectivelyCompletedIds.has(firstModuleId) || hasAnyIntroCompletionRow);


  // Rappel automatique : pour les formations en présentiel, si aujourd'hui = dernier vendredi
  // de la période de formation, on affiche un rappel bloquant si l'Introduction n'est pas faite.
  const isPresLearner = !isFormationContinue(apprenant?.type_apprenant, apprenant?.formation_choisie)
    && isPresentielType(apprenant?.type_apprenant, apprenant?.formation_choisie, apprenant?.creneau_horaire);
  const showLastFridayIntroReminder = (() => {
    if (!isPresLearner || introCompleted || modules.length === 0) return false;
    const startStr = apprenant?.date_debut_formation;
    const endStr = apprenant?.date_fin_formation;
    if (!startStr || !endStr) return false;
    const start = new Date(startStr + "T00:00:00");
    const end = new Date(endStr + "T00:00:00");
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return false;
    // Trouver le dernier vendredi (jour 5) dans [start, end]
    const lastFriday = new Date(end);
    while (lastFriday >= start && lastFriday.getDay() !== 5) {
      lastFriday.setDate(lastFriday.getDate() - 1);
    }
    if (lastFriday < start) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today.getTime() === lastFriday.getTime();
  })();

  // Never decide locks before the server progression has been retrieved.
  const isModuleLocked = (modId: number) =>
    !completionsLoaded || computeIsModuleLocked(modId, unlockState);


  // Introduction modules: once completed, they cannot be re-opened (E-LEARNING ONLY)
  const isIntroLocked = (modId: number) => isElearning && INTRO_MODULE_IDS.has(modId) && effectivelyCompletedIds.has(modId)
    && !derogationsModules.data?.includes(modId);


  return (
    <div className={`${embedded ? "" : "min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-50"}${bandeauSignature ? " pb-28" : ""}`}>
       {bandeauSignature}
       {modalSignature}
       {listeCreneauxManquants}
       {/* Top navbar */}
       <nav className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white shadow-lg">
         <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-3">
           <div className="flex flex-wrap items-center gap-1">
             {(["accueil", "examens", "notes", "signaler"] as const).map((tab) => (
               <button
                 key={tab}
                 className={`px-4 py-2 text-sm rounded-lg transition-all ${activeTab === tab ? "font-bold text-white bg-white/15 shadow-inner" : "hover:bg-white/10 text-slate-400 hover:text-white"}`}
                onClick={() => { if (tab !== activeTab) requestExamExit(() => setActiveTab(tab)); }}
               >
                 {tab === "accueil" ? "🏠 Accueil" : tab === "examens" ? "📝 Examens" : tab === "notes" ? "📊 Notes" : "Signaler une remarque ou un bug"}
               </button>
             ))}
             <a
               href="/"
               className="px-4 py-2 text-sm rounded-lg transition-all hover:bg-white/10 text-slate-400 hover:text-white flex items-center gap-1"
             >
               ← Retour
             </a>
           </div>
          {!embedded && (
            <div className="flex items-center gap-2">
              {apprenant && (
                <MesCoordonneesDialog
                  apprenant={apprenant}
                  onUpdated={(values) => setApprenant((prev) => (prev ? { ...prev, ...values } as any : prev))}
                />
              )}
              <ChangePasswordDialog />
              <Button variant="destructive" size="sm" className="text-xs" onClick={() => requestExamExit(() => void handleLogout())}>
                <LogOut className="w-3.5 h-3.5 mr-1" />
                Déconnexion
              </Button>
            </div>
          )}
        </div>
      </nav>

      {/* Recommandation navigateur */}
      <div className="bg-amber-50 border-b border-amber-200 dark:bg-amber-950/20 dark:border-amber-900/30">
        <div className="max-w-6xl mx-auto px-4 py-2 flex items-center gap-2 text-amber-800 dark:text-amber-200 text-sm">
          <Chrome className="w-4 h-4 shrink-0" />
          <span className="font-medium">Conseil :</span>
          <span>Si vous rencontrez des bugs ou des problèmes d'affichage, nous vous recommandons d'utiliser <strong>Google Chrome</strong> pour une expérience optimale.</span>
        </div>
      </div>

      <div className={activeTab === "examens" ? "max-w-[1760px] mx-auto px-4 py-8" : "max-w-6xl mx-auto px-4 py-8"}>
        {activeTab === "signaler" && <SignalementForm />}
        {/* Notes tab */}
        {activeTab === "notes" && apprenant?.id && (
          <NotesView apprenantId={apprenant.id} studentName={studentName} moduleCompletionsSeed={moduleCompletionsForNotes.filter((r) => r.status === "completed") as any} />
        )}

        {/* Examens tab - Examens Blancs */}
        {activeTab === "examens" && (
          <ErrorBoundary
            fallback={
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground">
                Une erreur est survenue dans la section Examens blancs. Rechargez la page ou réessayez dans quelques instants.
              </div>
            }
          >
            <ExamensBlancsPage
              apprenantId={apprenant?.id || null}
              userId={effectiveUserId || null}
              apprenantType={apprenant?.type_apprenant || null}
              isPresentiel={!["vtc-elearning", "taxi-elearning", "taxi-pour-vtc-elearning"].includes(selectedFormation)}
              confirmationPresentiel={confirmationPresentielEB}
              onExamStateChange={handleExamStateChange}
              onLearnerActivity={handleLearnerQuizActivity}
            />
          </ErrorBoundary>
        )}

        {/* Accueil tab */}
        {activeTab === "accueil" && (
          <>
            {(!completionsLoaded || completionsError) && (
              <div className="mx-auto max-w-6xl px-4 pt-4">
                {completionsError ? (
                  <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex flex-wrap items-center justify-between gap-3">
                    <span>Impossible de charger votre progression — réessayer</span>
                    <Button size="sm" variant="outline" onClick={() => { setCompletionsError(false); setCompletionsReloadToken((t) => t + 1); }}>
                      Réessayer
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground animate-pulse">
                    Chargement…
                  </div>
                )}
              </div>
            )}

            {/* Gamification: Welcome Banner + XP + Badges + Quiz — jamais avant la progression serveur */}
            {completionsLoaded && (() => {
              const effectiveDoneIds = new Set(doneModules.map((m) => m.id));
              const xp = calculateXP(effectiveDoneIds, moduleScores);
              const badges = buildBadges(effectiveDoneIds, progressionDisponible?.total ?? modules.length, moduleScores);
              // Estimate streak (simplified: always show 1 if user is active today)
              const streak = completedCount ? Math.min(completedCount, 7) : 0;
              return (
                <>
                  <WelcomeBanner
                    prenom={apprenant?.prenom || "Apprenant"}
                    formationLabel={formation.label}
                    xp={xp}
                    xpToday={0}
                    streak={streak}
                    progression={progressionModules}
                  />
                  {showLastFridayIntroReminder && (
                    <div className="mt-4 rounded-xl border-4 border-red-500 bg-red-50 p-5 shadow-lg animate-pulse">
                      <div className="flex items-start gap-3">
                        <span className="text-3xl">⚠️</span>
                        <div className="flex-1">
                          <div className="text-lg font-bold text-red-800 mb-1">
                            Dernier jour de formation — Module Introduction obligatoire
                          </div>
                          <div className="text-sm text-red-900 mb-3">
                            C'est le <strong>dernier vendredi</strong> de votre formation présentielle et
                            vous n'avez pas encore terminé le module <strong>« {modules[0]?.nom || "Introduction"} »</strong>.
                            Merci de le compléter aujourd'hui avant la fin de la formation.
                          </div>
                          <Button
                            className="bg-red-600 hover:bg-red-700 text-white"
                            onClick={() => setSelectedModule(modules[0])}
                          >
                            👉 Ouvrir le module Introduction maintenant
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                   <XPBar xp={xp} moduleScores={moduleScores} />
                   <BadgeGrid badges={badges} />
                   {apprenant?.id && <ModuleChangeNotificationsBanner apprenantId={apprenant.id} />}
                   {apprenant?.id && <MonChoixPratique apprenantId={apprenant.id} />}
                   <ModulesProgressionEleve
                     progression={progressionModules}
                     estVerrouille={(id) => isModuleLocked(id)}
                     onOuvrir={(id) => { const m = modules.find((x) => x.id === id); if (m) setSelectedModule(m); }}
                   />
                   <StudentHoursTracker
                     apprenantId={apprenant?.id}
                     typeApprenant={apprenant?.type_apprenant}
                     dateDebutFormation={apprenant?.date_debut_formation}
                     dateFinFormation={apprenant?.date_fin_formation}
                     dateDebutCoursEnLigne={apprenant?.date_debut_cours_en_ligne}
                     dateFinCoursEnLigne={apprenant?.date_fin_cours_en_ligne}
                     dateExamenTheorique={apprenant?.date_examen_theorique}
                      resultatExamen={apprenant?.resultat_examen}
                      modulesCompleted={completedCount}
                      modulesTotal={progressionDisponible?.total}
                      formationChoisie={apprenant?.formation_choisie}
                      progressionMemory={seuilProgressionMemory}
                   />
                   <PresenceFormationVtc apprenantId={apprenant?.id} typeApprenant={apprenant?.type_apprenant} formationChoisie={apprenant?.formation_choisie} />
                 </>
               );
            })()}

            {/* Étape 2 sécurité : inactive tant qu'aucune demande n'est enregistrée */}
            {isStudentSession && (
              <ChangementMotDePasseObligatoire surTableauDeBord={!selectedModule} apercu={!!embedded} />
            )}

            {/* Documents manquants : simple signalement, jamais un blocage */}
            {isStudentSession && !selectedModule && documentsManquants.length > 0 && (
              <div role="status" data-testid="documents-a-signaler" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-semibold">Documents à compléter ou à signer</p>
                <p className="mt-1">{documentsManquants.map((d) => LIBELLES_PREREQUIS[d.type]).join(" · ")}. Vos cours restent accessibles.</p>
                <Button size="sm" variant="outline" className="mt-2" onClick={() => setDocumentsOuverts(true)}>Compléter mes documents</Button>
              </div>
            )}

            {/* Suivi pédagogique : message automatique après 2 échecs sur le même exercice (plateforme seulement) */}
            {isStudentSession && !selectedModule && apprenant?.id && <MessagesSuiviPedagogique apprenantId={apprenant.id} />}

            {/* Plusieurs formations sur le même compte : bascule explicite ; rien pour un élève à une seule formation */}
            {isStudentSession && !embedded && !selectedModule && apprenant?.id && (
              <MesFormations apprenantId={apprenant.id} avantBascule={() => flushOwnAnswerSavesBeforeLogout()} />
            )}

            {/* E-learning : « Mon dossier de formation » remplace « Modules à réviser » */}
            {apprenant?.id && isElearningType(apprenant?.type_apprenant) && (
              <MonDossierFormation
                apprenantId={apprenant.id}
                onOpenIntro={() => { if (modules[0]) setSelectedModule(modules[0]); }}
              />
            )}

            {/* Modules à revoir */}
            {completionsLoaded && !isElearningType(apprenant?.type_apprenant) && lowModules.length > 0 && (
              <div className="mb-4">
                <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-muted-foreground" aria-expanded={voirModulesAReviser} onClick={() => setVoirModulesAReviser(v => !v)}>
                  <Target className="w-3.5 h-3.5" />
                  {voirModulesAReviser ? "Masquer les modules à réviser" : "Voir les modules à réviser"}
                </Button>
              </div>
            )}
            {voirModulesAReviser && completionsLoaded && !isElearningType(apprenant?.type_apprenant) && lowModules.length > 0 && (
              <Card className="border-0 shadow-sm mb-8 overflow-hidden">
                <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 px-6 py-3 border-b">
                  <h3 className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                    <Target className="w-4 h-4" />
                    Modules à réviser en priorité
                  </h3>
                </div>
                <CardContent className="p-4 space-y-2">
                  {lowModules.map((mod) => {
                    const locked = isModuleLocked(mod.id);
                    return (
                    <div key={mod.id} className={`flex items-center justify-between p-3 rounded-xl transition-colors ${locked ? "bg-muted/20 opacity-60" : "bg-muted/30 hover:bg-muted/50"}`}>
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm ${locked ? "bg-muted text-muted-foreground" : "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"}`}>
                          {locked ? <Lock className="w-4 h-4" /> : mod.id}
                        </div>
                        <div>
                          <p className="font-medium text-sm text-foreground">{mod.nom}</p>
                          <p className="text-xs text-muted-foreground">
                            {locked ? (INTRO_MODULE_IDS.has(modules[0]?.id) && !introCompleted ? "🔒 Terminez l'Introduction d'abord" : "🔒 Terminez le module précédent") : "Progression : 0%"}
                          </p>
                        </div>
                      </div>
                      {!locked && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs gap-1.5 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300"
                        onClick={() => { trackModuleActivity(mod.id, mod.nom); setSelectedModule(mod); }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Réviser
                      </Button>
                      )}
                    </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {moduleEmargement && (
              <section className="mb-6 border-y border-border py-4">
                <Button variant="outline" className="h-auto w-full justify-start gap-3 whitespace-normal py-4 text-lg" onClick={() => setSelectedModule(moduleEmargement)}>
                  <BookOpen className="h-6 w-6 shrink-0" />
                  Feuilles d’émargement
                  <ChevronRight className="ml-auto h-5 w-5 shrink-0" />
                </Button>
              </section>
            )}
            {/* Header modules/quiz + déconnexion */}
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary" />
                Mes modules et quiz
              </h2>
              <Button
                variant="outline"
                size="sm"
                className="text-xs gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void handleLogout()}
              >
                <LogOut className="w-3.5 h-3.5" />
                Se déconnecter
              </Button>
            </div>

            {/* Modules grid: À faire + Réalisés — jamais affichée avant la progression serveur */}
            {!progressionDisponible ? (
              <Card className="border-0 shadow-sm p-8 text-center">
                <p className="text-muted-foreground text-sm">{completionsError || progressionModules?.etat === "indisponible" ? "Impossible de charger votre progression — réessayer" : "Chargement…"}</p>
              </Card>
            ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {/* À faire */}
              <div className="space-y-3">
                <h2 className="text-lg font-bold text-foreground">
                  À faire ({remainingModules.length})
                </h2>
                <div className="grid gap-3">
                  {remainingModules.length === 0 && (
                    <Card className="border-0 shadow-sm p-8 text-center">
                      <p className="text-muted-foreground text-sm">🎉 Tous les modules sont terminés !</p>
                    </Card>
                  )}
                  {remainingModules.map((mod, idx) => {
                    const locked = isModuleLocked(mod.id);
                    const lastMod = isLastModule(mod.id);
                    return (
                    <Card
                      key={mod.id}
                      className={`shadow-sm transition-all duration-300 overflow-hidden ${contourModulePedagogique(lastMod)} ${locked ? "opacity-60 cursor-not-allowed" : "hover:shadow-lg cursor-pointer group"}`}
                      onClick={() => { if (!locked) { setSelectedExerciseTarget(null); trackModuleActivity(mod.id, mod.nom); setSelectedModule(mod); } }}
                    >
                      <CardContent className="p-0">
                        <div className="flex items-center gap-4 p-4">
                          <div className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${locked ? "bg-muted border-muted" : "bg-gradient-to-br from-primary/10 to-primary/5 border-primary/10 group-hover:from-primary/20 group-hover:to-primary/10"}`}>
                            {locked
                              ? <Lock className="w-4 h-4 text-muted-foreground" />
                              : <span className="text-sm font-bold text-primary">{idx + 1}</span>
                            }
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className={`font-bold text-sm transition-colors ${locked ? "text-muted-foreground" : "text-foreground group-hover:text-primary"}`}>
                              {mod.nom}
                              {lastMod && !locked && (
                                <Badge className="ml-2 text-[10px] px-1.5 py-0 bg-primary text-primary-foreground border-primary">
                                  ▶ Reprendre
                                </Badge>
                              )}
                              {moduleProgressById[mod.id]?.enValidation && (
                                <Badge variant="secondary" className="ml-2 text-[10px] px-1.5 py-0">
                                  ⏳ Validation en cours
                                </Badge>
                              )}
                              {!moduleProgressById[mod.id]?.enValidation && (
                                <Badge variant="destructive" className="ml-2 text-[10px] px-1.5 py-0" data-testid={`badge-a-terminer-${mod.id}`}>
                                  À terminer
                                </Badge>
                              )}
                            </h3>
                            <p className="text-xs text-destructive">
                              {locked ? (INTRO_MODULE_IDS.has(modules[0]?.id) && !introCompleted ? "🔒 Terminez l'Introduction pour débloquer" : "🔒 Terminez le module précédent pour débloquer") : (
                                examBlancStatsById[mod.id]
                                  ? (examBlancStatsById[mod.id].completed > 0
                                    ? `📊 ${examBlancStatsById[mod.id].completed}/${examBlancStatsById[mod.id].total} examens blancs réalisés`
                                    : mod.description)
                                  : activitesParModule[mod.id] && activitesParModule[mod.id].etat !== "aucune"
                                    ? (quizAffiche(mod.id)?.totalQuizzes > 0
                                      ? `📊 Quiz : ${quizAffiche(mod.id).completedQuizzes}/${quizAffiche(mod.id).totalQuizzes} terminé${quizAffiche(mod.id).completedQuizzes > 1 ? "s" : ""}${quizAffiche(mod.id).remainingLabels.length ? ` — Reste : ${quizAffiche(mod.id).remainingLabels.join(", ")}` : ""}`
                                      : mod.description)
                                  : quizAffiche(mod.id)?.totalQuizzes > 0 && quizAffiche(mod.id)?.completedQuizzes > 0
                                    ? `📊 ${quizAffiche(mod.id).completedQuizzes}/${quizAffiche(mod.id).totalQuizzes} quiz complétés — Reste : ${quizAffiche(mod.id).remainingLabels.join(", ") || "aucun"}`
                                    : mod.description
                              )}
                            </p>
                            {!idsModulesExiges.has(mod.id) && <p className="text-xs text-muted-foreground">Consultation facultative — sans effet sur les jalons acquis</p>}
                            {(listesQuizParModule[mod.id]?.enAttente.length ?? 0) > 0 && (
                              <details open className="mt-2 text-xs" onClick={event => event.stopPropagation()}>
                                <summary className="cursor-pointer font-semibold text-destructive">Quiz et questions à terminer</summary>
                                <QuizStatutListes listes={listesQuizParModule[mod.id]} desactive={locked} testId={`quiz-listes-${mod.id}`}
                                  onOuvrir={(id) => { setSelectedExerciseTarget(id); trackModuleActivity(mod.id, mod.nom); setSelectedModule(mod); }} />
                              </details>
                            )}
                            {!locked && activitesParModule[mod.id] && libelleJeux(activitesParModule[mod.id]) && (
                              <div className="mt-1.5 rounded-md border border-primary/30 bg-primary/5 px-2 py-1.5 text-xs" data-testid={`jeux-statut-${mod.id}`}>
                                <p className="font-semibold text-primary">🗺️ {libelleJeux(activitesParModule[mod.id])}</p>
                                {activitesParModule[mod.id].etat === "ok" && (activitesParModule[mod.id] as any).restantes.length > 0 && (
                                  <p className="text-foreground mt-0.5">À faire : {(activitesParModule[mod.id] as any).restantes.map((a: any) => a.titre).join(" · ")} — ouvrez le module pour jouer</p>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="shrink-0 flex items-center gap-2">
                            {!locked && examBlancStatsById[mod.id] && examBlancStatsById[mod.id].completed > 0 && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 border-amber-200 bg-amber-50 dark:bg-amber-950/30">
                                {examBlancStatsById[mod.id].completed}/{examBlancStatsById[mod.id].total}
                              </Badge>
                            )}
                            {!locked && !examBlancStatsById[mod.id] && quizAffiche(mod.id)?.completedQuizzes > 0 && quizAffiche(mod.id)?.totalQuizzes > 0 && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 border-amber-200 bg-amber-50 dark:bg-amber-950/30">
                                {quizAffiche(mod.id).completedQuizzes}/{quizAffiche(mod.id).totalQuizzes}
                              </Badge>
                            )}
                            {locked ? (
                              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                                <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                              </div>
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-primary/5 group-hover:bg-primary group-hover:text-white flex items-center justify-center transition-all duration-300">
                                <ArrowRight className="w-4 h-4 text-primary group-hover:text-white transition-colors" />
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    );
                  })}
                </div>
              </div>

              {/* Réalisés */}
              <div className="space-y-3">
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  Réalisés ({doneModules.length})
                </h2>
                <div className="grid gap-3">
                  {doneModules.length === 0 && (
                    <Card className="border-0 shadow-sm p-8 text-center">
                      <p className="text-muted-foreground text-sm">Aucun module terminé pour l'instant</p>
                    </Card>
                  )}
                  {doneModules.map((mod) => {
                    const introLockedDone = isIntroLocked(mod.id);
                    const lastMod = isLastModule(mod.id);
                    return (
                    <Card
                      key={mod.id}
                      className={`shadow-sm transition-all duration-300 overflow-hidden ${contourModulePedagogique(lastMod)} ${introLockedDone ? "opacity-70 cursor-not-allowed" : "hover:shadow-md cursor-pointer group"}`}
                      onClick={() => { if (!introLockedDone) { trackModuleActivity(mod.id, mod.nom); setSelectedModule(mod); } }}
                    >
                      <CardContent className="p-0">
                        <div className="flex items-center gap-4 p-4">
                          <div className="shrink-0 w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center">
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className={`font-bold text-sm transition-colors ${introLockedDone ? "text-muted-foreground" : "text-foreground group-hover:text-emerald-600"}`}>
                              {mod.nom}
                              {lastMod && !introLockedDone && (
                                <Badge variant="outline" className="ml-2 text-[10px] px-1.5 py-0 text-emerald-600 border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30">
                                  Dernier consulté — Revoir
                                </Badge>
                              )}
                            </h3>
                            <p className="text-xs text-emerald-600">
                              {introLockedDone ? "✅ Terminé — Accès verrouillé" : "✅ Terminé"}
                              {!introLockedDone && examBlancStatsById[mod.id] && (
                                <span className="ml-2 font-semibold">
                                  — {examBlancStatsById[mod.id].completed}/{examBlancStatsById[mod.id].total} examens blancs réalisés
                                </span>
                              )}
                              {!introLockedDone && !examBlancStatsById[mod.id] && quizAffiche(mod.id)?.totalQuizzes > 0 && (
                                <span className="ml-2 font-semibold">
                                  — {quizAffiche(mod.id).completedQuizzes}/{quizAffiche(mod.id).totalQuizzes} quiz complétés
                                </span>
                              )}
                              {!introLockedDone && !examBlancStatsById[mod.id] && moduleRealizedPointsById[mod.id]?.length > 0 && !(moduleQuizStatsById[mod.id]?.totalQuizzes > 0) && (
                                <span className="ml-2 font-semibold">
                                  — Point{moduleRealizedPointsById[mod.id].length > 1 ? "s" : ""} réalisé{moduleRealizedPointsById[mod.id].length > 1 ? "s" : ""} : {moduleRealizedPointsById[mod.id].join(", ")}
                                </span>
                              )}
                              {!introLockedDone && moduleScores[mod.id]?.score_obtenu != null && moduleScores[mod.id]?.score_max != null && (
                                <span className="ml-2 font-semibold">
                                  — Score de bonnes réponses : {moduleScores[mod.id].score_obtenu}/{moduleScores[mod.id].score_max} ({Math.round((moduleScores[mod.id].score_obtenu! / moduleScores[mod.id].score_max!) * 100)}%)
                                </span>
                              )}
                            </p>
                            {!introLockedDone && activitesParModule[mod.id]?.etat === "ok" && (activitesParModule[mod.id] as any).facultatives.length > 0 && (
                              <p className="text-xs text-muted-foreground mt-0.5" data-testid={`jeux-facultatifs-${mod.id}`}>
                                🗺️ Jeux facultatifs — sans effet sur votre progression : {(activitesParModule[mod.id] as any).facultatives.map((a: any) => `${a.titre}${a.termine ? " (fait)" : ""}`).join(" · ")}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0">
                            {introLockedDone ? (
                              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                                <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                              </div>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-emerald-600 border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30">
                                Revoir
                              </Badge>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    );
                  })}
                </div>
              </div>
            </div>
            )}
          </>
        )}
      </div>

      {/* Presence verification modal (non-blocking overlay) */}
      <PresenceCheckModal
        show={showPresenceModal || showInactivityModal}
        countdownDeadline={showInactivityModal ? inactivityDeadline : presenceDeadline}
        disconnectReason={disconnectReason}
        onConfirm={showInactivityModal ? confirmActivity : confirmPresence}
      />

      {/* Identity confirmation modal (post-login) */}
      {!embedded && apprenant?.id && !identityConfirmed && (
        <IdentityConfirmModal
          show
          apprenantId={apprenant.id}
          prenom={apprenant.prenom || ""}
          nom={apprenant.nom || ""}
          onConfirm={handleConfirmIdentity}
          onDeny={handleDenyIdentity}
        />
      )}

      {/* Blocked: another active session for this account */}
      {!embedded && alreadyConnected && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-card border-2 border-destructive rounded-xl shadow-2xl p-6 max-w-md w-full text-center space-y-4">
            {(() => {
              const device = getConnectedDeviceDetails(otherSessionInfo?.user_agent);
              const DeviceIcon = device.Icon;
              return (
                <>
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                    <DeviceIcon className="h-7 w-7 text-destructive" />
                  </div>
                  <div className="flex items-center justify-center gap-3 flex-wrap">
                    <h2 className="text-xl font-bold text-destructive">Vous êtes déjà connecté</h2>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-destructive text-destructive hover:bg-destructive/10"
                      disabled={forceDisconnecting}
                      onClick={async () => {
                        setForceDisconnecting(true);
                        try {
                          await forceDisconnectOthers();
                          toast.success("Autre session fermée. Vous pouvez continuer ici.");
                        } catch (e) {
                          console.error("Force disconnect error:", e);
                          toast.error("Impossible de forcer la déconnexion. Veuillez réessayer.");
                        } finally {
                          setForceDisconnecting(false);
                        }
                      }}
                    >
                      {forceDisconnecting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                      Forcer la déconnexion
                    </Button>
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    Votre compte est déjà ouvert sur un autre appareil : {device.label}.
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Pour continuer ici, fermez ou déconnectez-vous d'abord sur {device.type === "tablette" ? "la tablette" : device.type === "téléphone" ? "le téléphone" : "l'autre appareil"} où votre cours est déjà ouvert.
                  </p>
                  <div className="text-left text-xs bg-muted rounded-md p-3 space-y-1">
                    <p className="font-semibold text-foreground">Appareil déjà connecté :</p>
                    <p><span className="text-muted-foreground">Type :</span> {device.label}</p>
                    <p><span className="text-muted-foreground">Navigateur :</span> {device.browser}</p>
                    {otherSessionInfo?.ip_address && (
                      <p><span className="text-muted-foreground">Adresse IP :</span> {otherSessionInfo.ip_address}</p>
                    )}
                    {otherSessionInfo?.last_seen_at && (
                      <p><span className="text-muted-foreground">Dernière activité :</span> {new Date(otherSessionInfo.last_seen_at).toLocaleString("fr-FR")}</p>
                    )}
                    {otherSessionInfo?.started_at && (
                      <p><span className="text-muted-foreground">Connecté depuis :</span> {new Date(otherSessionInfo.started_at).toLocaleString("fr-FR")}</p>
                    )}
                  </div>
                </>
              );
            })()}
            <button
              type="button"
              className="w-full rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              onClick={async () => {
                // Même barrière que la sortie principale : aucune déconnexion tant qu'une file du compte n'est pas confirmée.
                let flush: { ok: boolean; nonConfirmees?: any[] } = { ok: false };
                try { flush = await flushToutesFilesAvantDeconnexion({ userId: user?.id ?? null, apprenantId: apprenant?.id ?? null }); } catch { flush = { ok: false }; }
                if (!flush.ok) {
                  toast.error(messageDeconnexionSuspendue(flush), { duration: 15000 });
                  return;
                }
                let fermee = false;
                try { const { error } = await supabase.auth.signOut({ scope: "local" }); fermee = !error; } catch { fermee = false; }
                if (!fermee) {
                  toast.error("Déconnexion impossible : votre compte reste ouvert. Réessayez.", { duration: 15000 });
                  return;
                }
                window.location.href = "/login";
              }}
            >
              Se déconnecter
            </button>
          </div>
        </div>
      )}

      {/* Chat: ask a question to the centre */}
      {!embedded && <AlerteStockageNavigateur />}
      {!embedded && apprenant?.id && (
        <ApprenantChatWidget apprenantId={apprenant.id} apprenantNom={`${apprenant.prenom || ""} ${apprenant.nom || ""}`.trim()} />
      )}
    </div>
  );
  }, [
    connexionEleve,
    activeTab,
    apprenant,
    apprenantFetchError,
    apprenantInfoForModule,
    apprenantLoading,
    authLoading,
    completedModuleIds,
    confirmActivity,
    confirmPresence,
    disconnectReason,
    embedded,
    effectiveUserId,
    emargementCreneau,
    emargementDate,
    emargementHorairesReels,
    emargementFCStatus,
    emargementMode,
    examBlancCompletedIds,
    handleBackFromModule,
    handleExamStateChange,
    handleLogout,
    handleConfirmIdentity,
    handleDenyIdentity,
    identityConfirmed,
    showSignatureModal,
    emargementExtraCreneaux,
    emargementPratiquePending,
    handleModuleCompleted,
    handleTrackCours,
    handleLearnerQuizActivity,
    inactivityDeadline,
    lastModuleId,
    moduleCompletionsForNotes,
    moduleScores,
    presenceDeadline,
    profile?.role,
    selectedFormation,
    selectedModule,
    selectedExerciseTarget,
    sessionAccessWindow,
    showInactivityModal,
    showPresenceModal,
    trackModuleActivity,
    alreadyConnected,
    otherSessionInfo,
    user,
  ]);

  return pageContent;
};

export default CoursPublic;

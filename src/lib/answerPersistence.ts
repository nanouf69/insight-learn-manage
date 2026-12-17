/**
 * Persistance fiable des réponses apprenants.
 *
 * Objectif : une réponse cochée par un apprenant ne doit JAMAIS être perdue,
 * quel que soit le contexte (changement de question/module, fermeture d'onglet,
 * déconnexion, perte de réseau, changement d'appareil…).
 *
 * Principe :
 *  1. Chaque sauvegarde est mise dans une file d'attente DURABLE (localStorage).
 *  2. Un worker vide la file séquentiellement vers l'Edge Function
 *     `upsert-reponse-apprenant`, avec retries et backoff.
 *  3. La file survit à un rechargement de page : au démarrage suivant, les
 *     sauvegardes non confirmées sont renvoyées automatiquement.
 *  4. Tant qu'une sauvegarde n'est pas confirmée par le serveur, l'état exposé
 *     est `saving` puis `error` — jamais `saved`. L'UI ne doit donc jamais
 *     laisser croire à l'apprenant que sa réponse est enregistrée.
 *  5. Chaque réponse est aussi journalisée question par question (table
 *     `reponses_apprenants_journal`, append-only) : apprenant, module, quiz,
 *     question, valeur choisie, tentative, date/heure.
 *
 * Le localStorage n'est utilisé QUE comme file d'attente de secours : il n'est
 * jamais la source de vérité, la base l'est toujours.
 */

const QUEUE_KEY = "answer_save_queue_v1";
const ITEM_PREFIX = 'answer_save_item_v2:';
const ACK_PREFIX = 'answer_save_ack_v2:';
let lastReadIds = new Set<string>();
let queueReadFailed = false;
let legacyQueueUnreadable = false;
let lastReadableQueue: QueueItem[] = [];
let unreadableItemKeys = new Set<string>();
/**
 * Dernier numéro d'écriture SERVEUR connu, par (apprenant, exercice).
 * C'est le serveur — jamais l'horloge de l'appareil — qui décide de l'ordre des
 * écritures : une réponse composée hors connexion emporte le numéro qu'elle
 * connaissait, et le serveur refuse de lui laisser écraser une réponse plus
 * récente enregistrée entre-temps (autre onglet, autre appareil).
 */
import { setLearnerPreviewReadOnly, isLearnerPreviewReadOnly } from "@/lib/learnerPreviewGuard";
import { assurerSessionFraiche, invaliderRenouvellementSession } from "@/lib/sessionExpiree";


/** Codec désactivé : aucun stockage durablement marqué ni lecteur complet n'est activé.
 * La file conserve la saisie exacte ; les refus définitifs ne sont pas débloqués.
 */
export function corpsTransport(payload: AnswerSavePayload, operationId: string): string {
  return JSON.stringify({ ...payload, operation_id: operationId });
}

const SEQ_KEY = "answer_write_seq_v1";

const seqKeyFor = (apprenantId: string, exerciceId: string) => `${apprenantId}__${exerciceId}`;

// Miroir mémoire des numéros d'écriture : si le navigateur refuse d'écrire
// (stockage plein, navigation privée, tablette restreinte), le numéro connu
// reste disponible pendant la session au lieu de retomber à 0 (envois ignorés).
const memorySeqMap: Record<string, number> = {};

function readSeqMap(): Record<string, number> {
  let stored: Record<string, number> = {};
  try {
    const raw = localStorage.getItem(SEQ_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, number>;
  } catch {
    /* lecture impossible : miroir mémoire seul */
  }
  const merged: Record<string, number> = { ...stored };
  for (const [k, v] of Object.entries(memorySeqMap)) {
    if (!Number.isFinite(merged[k]) || merged[k] < v) merged[k] = v;
  }
  return merged;
}

export const __testResetMemorySeq = () => { for (const k of Object.keys(memorySeqMap)) delete memorySeqMap[k]; };

function getKnownWriteSeq(apprenantId: string, exerciceId: string): number {
  const value = readSeqMap()[seqKeyFor(apprenantId, exerciceId)];
  return Number.isFinite(value) ? Number(value) : 0;
}

function rememberWriteSeq(apprenantId: string, exerciceId: string, seq: number): void {
  if (!Number.isFinite(seq)) return;
  try {
    const map = readSeqMap();
    const key = seqKeyFor(apprenantId, exerciceId);
    if ((map[key] ?? 0) >= seq) return;
    map[key] = seq;
    localStorage.setItem(SEQ_KEY, JSON.stringify(map));
  } catch {
    // Écriture refusée par le navigateur : le numéro reste connu en mémoire.
    const key = seqKeyFor(apprenantId, exerciceId);
    if (!((memorySeqMap[key] ?? 0) >= seq)) memorySeqMap[key] = seq;
    /* le serveur reste de toute façon l'arbitre : au pire, base_seq reste bas */
  }
}
// POINT 7 — AUCUNE suppression silencieuse : il n'existe plus de plafond du
// nombre de réponses en attente. Si le stockage du navigateur sature, la file
// bascule en mémoire et une alerte est remontée : rien n'est jamais effacé
// pour faire de la place. Une réponse ne quitte la file qu'après confirmation
// d'enregistrement par le serveur.

export type AnswerSaveState = "idle" | "saving" | "saved" | "error";

export interface AnswerJournalEvent {
  event_id?: string;
  question_id: string;
  valeur: unknown;
  tentative?: number;
  client_saved_at?: string;
}

export interface AnswerSavePayload {
  apprenant_id: string;
  user_id?: string;
  module_id?: number | null;
  /**
   * Nombre total de questions actives du module. Permet au serveur de forcer
   * la validation du module dès que toutes les réponses sont enregistrées.
   */
  module_total_questions?: number | null;
  exercice_id: string;
  exercice_type: string;
  reponses: Record<string, unknown>;
  completed?: boolean;
  score?: number | null;
  updated_at?: string;
  /** Dernier numéro d'écriture serveur connu au moment de la saisie. */
  base_seq?: number;
  events?: AnswerJournalEvent[];
}

interface QueueItem {
  id: string;
  payload: AnswerSavePayload;
  queued_at: string;
  attempts: number;
  /**
   * Compte authentifié propriétaire de la sauvegarde au moment de la mise en
   * file. La file vit dans le localStorage du NAVIGATEUR : sur un poste
   * partagé, un élément laissé par l'apprenant A ne doit jamais être renvoyé
   * avec le jeton de l'apprenant B (ni d'un admin) — le serveur répondrait
   * 403 auth_user_id_mismatch en boucle. L'élément est simplement mis de côté
   * jusqu'au retour de son propriétaire : rien n'est supprimé.
   */
  owner_user_id?: string | null;
  /** Refusé par le serveur (403) : conservé, mais plus renvoyé en boucle. */
  blocked?: boolean;
  rejection?: AnswerSaveRejection;
  retry_after?: number;
  /**
   * Comptes auxquels le serveur a déjà refusé cet élément (403). Utile pour les
   * éléments anciens, mis en file avant l'enregistrement du propriétaire : sur
   * une tablette partagée, ils ne sont plus retentés en boucle par chaque
   * apprenant successif (ils restent en file pour leur propriétaire).
   */
  refused_user_ids?: string[];
  /** Numéro confirmé par l'envoi en cours, utilisé pour chaîner les réponses composées pendant cet envoi. */
  confirmed_write_seq?: number;
  /** Événements dont le serveur a confirmé la journalisation dans cette opération. */
  confirmed_event_ids?: string[];
  /** Nouvel identifiant d'opération après une recomposition sans conflit. */
  rebase_operation_id?: string;
  /** Déjà débloqué une fois pour le transport sans U+0000 (aucune boucle). */
  transport_nul_reessai?: boolean;
  /**
   * Élément bloqué rendu obsolète par une sauvegarde PLUS RÉCENTE du même
   * compte/dossier/exercice, confirmée par le serveur et contenant chacune de
   * ses questions. Conservé en file comme trace (jamais renvoyé, jamais
   * supprimé), il ne bloque plus la validation.
   */
  superseded_by?: { operation_id: string; write_seq: number; at: string };
  /**
   * Questions de cet envoi refusé que le serveur a pourtant appliquées : sa
   * réponse (stored_reponses) contient exactement la même valeur. Déjà
   * enregistrées, elles n'ont rien à rejouer.
   */
  confirmees_serveur?: string[];
}

/** Bloqué et encore pertinent : pas couvert par une sauvegarde plus récente confirmée. */
const estBloqueActif = (item: QueueItem): boolean => item.blocked === true && !item.superseded_by;

/**
 * Un élément bloqué est couvert par une sauvegarde confirmée si elle est du
 * même compte/dossier/exercice, mise en file APRÈS lui, et contient chacune de
 * ses questions (sa valeur, plus récente, fait foi). Jamais l'inverse.
 */
export function bloqueCouvertParConfirmation(
  bloque: { payload: { apprenant_id: string; exercice_id: string; reponses?: unknown }; queued_at: string; owner_user_id?: string | null; confirmees_serveur?: string[] },
  confirme: { payload: { apprenant_id: string; exercice_id: string; reponses?: unknown }; queued_at: string; owner_user_id?: string | null },
): boolean {
  if (bloque.payload.apprenant_id !== confirme.payload.apprenant_id) return false;
  if (bloque.payload.exercice_id !== confirme.payload.exercice_id) return false;
  if ((bloque.owner_user_id ?? null) !== (confirme.owner_user_id ?? null)) return false;
  const tB = Date.parse(bloque.queued_at), tC = Date.parse(confirme.queued_at);
  if (!Number.isFinite(tB) || !Number.isFinite(tC) || tC < tB) return false;
  const a = bloque.payload.reponses, b = confirme.payload.reponses;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) || Array.isArray(b)) return false;
  const cles = Object.keys(a as Record<string, unknown>);
  const dejaEnregistrees = new Set(bloque.confirmees_serveur ?? []);
  return cles.length > 0 && cles.every((k) => Object.prototype.hasOwnProperty.call(b, k) || dejaEnregistrees.has(k));
}

type Listener = (state: AnswerSaveState, pending: number, pendingAnswers: number) => void;

const listeners = new Set<Listener>();
let state: AnswerSaveState = "idle";
let processing = false;
/** Opération en cours d'envoi normal (jamais doublée par un envoi de fermeture). */
let envoiEnCoursId: string | null = null;
const BEACON_FENETRE_MS = 10_000;
const beaconsEnvoyes = new Map<string, number>();
const beaconCle = (item: QueueItem) => `${item.id}|${String(item.payload.updated_at ?? "")}`;
let authToken: string | null = null;
let authUserId: string | null = null;
let rejectedAuthToken: string | null = null;

/**
 * Dossier apprenant réellement rattaché à la session en cours.
 * `previewReadOnly` = écran de consultation (aperçu admin/formateur de la vue
 * d'un apprenant) : AUCUNE réponse ne doit y être mise en file, car elle
 * appartiendrait au compte consulté et non au compte connecté (le serveur la
 * refuserait avec 403 auth_user_id_mismatch, en boucle).
 */
let sessionApprenantId: string | null = null;
let previewReadOnly = false;
// Le worker global démarre avant que la page sache si elle représente un vrai
// apprenant ou un aperçu admin. Il reste donc suspendu tant que ce contexte
// n'est pas explicitement établi. Cela empêche notamment le renvoi au montage
// d'une ancienne ligne créée par erreur en Vue apprenant.
let ownershipContextReady = false;

export function setAnswerSaveOwnership(options: {
  apprenantId?: string | null;
  previewReadOnly?: boolean;
}): void {
  sessionApprenantId = options.apprenantId ?? null;
  previewReadOnly = options.previewReadOnly === true;
  ownershipContextReady = previewReadOnly || sessionApprenantId !== null;
  // Verrou central partagé par toutes les écritures « Vue apprenant ».
  setLearnerPreviewReadOnly(previewReadOnly);
  // Une fois le véritable dossier de la session apprenant identifié, ses
  // réponses en attente peuvent repartir. Un aperçu ne déclenche jamais cela.
  if (ownershipContextReady && !previewReadOnly && authToken) void processQueue();
}

/** Cette sauvegarde peut-elle légitimement partir sous la session en cours ? */
export function canQueueAnswerSaveFor(apprenantId: string): boolean {
  if (previewReadOnly || isLearnerPreviewReadOnly()) return false;
  // Sécurité fermée par défaut : aucune file n'est créée tant que le dossier
  // réellement lié à la session n'a pas été identifié.
  if (!ownershipContextReady || !sessionApprenantId) return false;
  return sessionApprenantId === apprenantId;
}

/** Le worker peut-il envoyer des réponses dans le contexte courant ? */
const canSynchronizeAnswers = (): boolean =>
  ownershipContextReady &&
  !previewReadOnly &&
  !isLearnerPreviewReadOnly() &&
  !!sessionApprenantId;

const isSendableInCurrentContext = (item: QueueItem): boolean =>
  canSynchronizeAnswers() &&
  item.payload.apprenant_id === sessionApprenantId &&
  isOwnedByCurrentUser(item) &&
  !item.blocked &&
  (item.retry_after ?? 0) <= Date.now();

/**
 * Un élément appartient au compte actuellement connecté (ou provient d'une
 * version antérieure sans propriétaire enregistré : on le renvoie alors comme
 * avant). Les éléments d'un AUTRE compte sont conservés, jamais envoyés.
 */
const isOwnedByCurrentUser = (item: QueueItem): boolean => {
  if (item.owner_user_id) return !authUserId || item.owner_user_id === authUserId;
  // Élément sans propriétaire connu (ancienne version) : envoyable, sauf par un
  // compte auquel le serveur l'a déjà refusé.
  return !authUserId || !(item.refused_user_ids ?? []).includes(authUserId);
};

/**
 * Éléments réellement en attente d'envoi pour la session en cours.
 * Les éléments refusés (403) sont CONSERVÉS en file mais ne comptent plus
 * comme « en attente » : sinon l'indicateur resterait bloqué en erreur alors
 * que les nouvelles réponses s'enregistrent normalement.
 */
const isActivelyPending = (item: QueueItem): boolean =>
  item.payload.apprenant_id === sessionApprenantId && isOwnedByCurrentUser(item) && !item.blocked;


const makeEventId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-4${Math.random().toString(16).slice(2, 5)}-8${Math.random().toString(16).slice(2, 5)}-${Math.random().toString(16).slice(2, 14)}`;
};

/**
 * Miroir mémoire, utilisé UNIQUEMENT si le localStorage refuse d'écrire
 * (stockage saturé). Il garantit qu'aucune réponse en attente n'est perdue
 * pendant la session en cours, sans jamais supprimer d'élément.
 */
let memoryQueue: QueueItem[] | null = null;
let storageSaturated = false;
const saturationListeners = new Set<(saturated: boolean, pending: number) => void>();

const emitSaturation = (pending: number) => {
  saturationListeners.forEach((l) => {
    try {
      l(storageSaturated, pending);
    } catch {
      /* noop */
    }
  });
};

/**
 * Contexte du compactage sûr (compactageReponsesLocales) : uniquement pour un
 * vrai compte élève identifié, jamais en aperçu ni avec un jeton refusé.
 * Les contrôles « encore suivi » lisent la file au moment de l'appel.
 */
export function contexteCompactageReponses(): {
  jeton: string; userId: string; apprenantId: string;
  estActif: (id: string) => boolean;
  exerciceActif: (apprenantId: string, exerciceId: string) => boolean;
} | null {
  if (!canSynchronizeAnswers() || !authToken || authToken === rejectedAuthToken || !authUserId || !sessionApprenantId) return null;
  if (!jetonAppartientA(authToken, authUserId)) return null;
  return {
    jeton: authToken,
    userId: authUserId,
    apprenantId: sessionApprenantId,
    estActif: (id) => id === envoiEnCoursId || readQueue().some((item) => item.id === id),
    exerciceActif: (apprenantId, exerciceId) =>
      readQueue().some((item) => item.payload.apprenant_id === apprenantId && item.payload.exercice_id === exerciceId),
  };
}

/** Le compte et le dossier du compactage en cours sont-ils toujours ceux de la session ? */
export const compactageToujoursValide = (userId: string, apprenantId: string): boolean =>
  canSynchronizeAnswers() && authUserId === userId && sessionApprenantId === apprenantId;

/** Après libération de place : la file gardée en mémoire est réécrite durablement. */
export function repersisterFileApresLiberation(): void {
  if (memoryQueue) writeQueue(memoryQueue);
}

/** Alerte visible quand le stockage local sature (aucune réponse supprimée). */
export const onAnswerStorageSaturation = (
  listener: (saturated: boolean, pending: number) => void,
): (() => void) => {
  saturationListeners.add(listener);
  listener(storageSaturated, readQueue().length);
  return () => saturationListeners.delete(listener);
};

export const isAnswerStorageSaturated = (): boolean => storageSaturated;

/**
 * Refus explicite du serveur (passage déjà terminé, ou compte non propriétaire).
 * L'apprenant doit le voir IMMÉDIATEMENT : on n'affiche jamais « enregistré »
 * pour une réponse que la base n'a pas appliquée.
 */
export interface AnswerSaveRejection {
  exerciceId: string;
  /**
   * `frozen` / `forbidden` : refus historiques (passage terminé, compte non
   * propriétaire). `retake_delay` : règle des 48 h. `refused` : tout autre
   * refus fonctionnel explicite du serveur. Dans TOUS ces cas, répéter la même
   * requête ne peut pas la faire réussir : le renvoi automatique s'arrête.
   */
  reason: "frozen" | "forbidden" | "retake_delay" | "refused" | "identity";
  at: string;
  /** Message explicite destiné à l'apprenant (refus définitif). */
  message?: string;
  /** `cloture_vide` : P0530, clôture d'examen blanc sans aucune réponse renseignée. */
  code?: "cloture_vide";
}

let lastRejection: AnswerSaveRejection | null = null;
const rejectionListeners = new Set<(rejection: AnswerSaveRejection | null) => void>();

const emitRejection = () => {
  rejectionListeners.forEach((listener) => {
    try {
      listener(lastRejection);
    } catch {
      /* noop */
    }
  });
};

const notifyAnswerSaveRejected = (
  exerciceId: string,
  reason: AnswerSaveRejection["reason"],
  message?: string,
  code?: AnswerSaveRejection["code"],
) => {
  lastRejection = { exerciceId, reason, at: new Date().toISOString(), message: messageSelonStockage(message), ...(code ? { code } : {}) };
  emitRejection();
};

/** File en mémoire seulement (stockage local refusé) : jamais « conservée » durablement. */
export const MESSAGE_MEMOIRE_SEULE =
  "ATTENTION : le stockage de cet appareil est plein ; votre réponse n'est gardée que tant que cette page reste ouverte. Ne fermez pas et ne rechargez pas la page, prévenez le formateur.";

export function messageSelonStockage(message?: string): string | undefined {
  if (!storageSaturated || !message) return message;
  return `${message.replace(/\s*(Votre|Vos) réponses? (est|sont|restent?) (affichées? et )?conservées? sur cet appareil\.?/gi, "")} ${MESSAGE_MEMOIRE_SEULE}`.trim();
}

export const onAnswerSaveRejected = (
  listener: (rejection: AnswerSaveRejection | null) => void,
): (() => void) => {
  rejectionListeners.add(listener);
  listener(lastRejection);
  return () => rejectionListeners.delete(listener);
};

export const clearAnswerSaveRejection = (): void => {
  if (!lastRejection) return;
  lastRejection = null;
  emitRejection();
};

/**
 * Refus DÉFINITIFS du serveur, mémorisés par compte + dossier + exercice.
 * Jamais par exercice seul : sur une tablette partagée, le refus de l'élève A
 * ne bloque ni n'est montré à l'élève B. Levé par une sauvegarde confirmée du
 * même couple, et effacé au changement de compte. Ne touche jamais la file.
 */
const definitiveRejections = new Map<string, AnswerSaveRejection>();
const rejectionKey = (userId: string | null | undefined, apprenantId: string, exerciceId: string) =>
  `${userId ?? ""}|${apprenantId}|${exerciceId}`;

function recordDefinitiveRejection(
  userId: string | null | undefined,
  apprenantId: string,
  exerciceId: string,
  reason: AnswerSaveRejection["reason"],
  message?: string,
  code?: AnswerSaveRejection["code"],
) {
  if (!userId || reason === "frozen") return;
  definitiveRejections.set(rejectionKey(userId, apprenantId, exerciceId), {
    exerciceId, reason, at: new Date().toISOString(), message, ...(code ? { code } : {}),
  });
}

/** Refus définitif connu pour le compte ACTIF, ce dossier et cet exercice (lecture seule). */
export const getAnswerSaveRejectionFor = (
  apprenantId: string | null | undefined,
  exerciceId: string,
): AnswerSaveRejection | null => {
  if (!authUserId || !apprenantId) return null;
  return definitiveRejections.get(rejectionKey(authUserId, apprenantId, exerciceId)) ?? readQueue().find(item =>
    item.payload.apprenant_id === apprenantId && item.payload.exercice_id === exerciceId && isOwnedByCurrentUser(item) && estBloqueActif(item) && item.rejection
  )?.rejection ?? null;
};

/** Tests uniquement : enregistre/réinitialise un refus sans réseau. */
export const __testRecordDefinitiveRejection = recordDefinitiveRejection;
export const __testConfirmSave = (userId: string, apprenantId: string, exerciceId: string) =>
  definitiveRejections.delete(rejectionKey(userId, apprenantId, exerciceId));

function readQueue(): QueueItem[] {
  if (memoryQueue) return memoryQueue;
  queueReadFailed = false;
  legacyQueueUnreadable = false;
  unreadableItemKeys = new Set<string>();
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const merged = new Map<string, QueueItem>();
    const add = (value: unknown, legacy: boolean) => {
      if (!estObjet(value) || typeof value.id !== 'string' || typeof value.queued_at !== 'string' ||
          !estObjet(value.payload) || typeof value.payload.apprenant_id !== 'string' || typeof value.payload.exercice_id !== 'string') {
        queueReadFailed = true;
        if (legacy) legacyQueueUnreadable = true;
        return;
      }
      merged.set(value.id, value as unknown as QueueItem);
    };
    // A damaged legacy array must never hide independent durable operations.
    // Keep its exact bytes, and refuse any claim that the whole queue is saved.
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error('File illisible');
        for (const item of parsed) add(item, true);
      } catch { queueReadFailed = true; legacyQueueUnreadable = true; }
    }
    // Per-operation records prevent two tabs replacing the whole legacy array.
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(ITEM_PREFIX)) {
        try {
          const value = JSON.parse(localStorage.getItem(key) ?? 'null');
          const valid = estObjet(value) && typeof value.id === 'string' && typeof value.queued_at === 'string' &&
            estObjet(value.payload) && typeof value.payload.apprenant_id === 'string' && typeof value.payload.exercice_id === 'string';
          if (!valid) unreadableItemKeys.add(key);
          add(value, false);
        } catch { queueReadFailed = true; unreadableItemKeys.add(key); }
      }
    }
    const items = [...merged.values()].filter(item => !localStorage.getItem(ACK_PREFIX + item.id));
    lastReadIds = new Set(items.map(item => item.id));
    lastReadableQueue = items.sort((a, b) => a.queued_at.localeCompare(b.queued_at));
    return lastReadableQueue;
  } catch {
    queueReadFailed = true;
    legacyQueueUnreadable = true;
    return lastReadableQueue;
  }
}

const writeQueue = (items: QueueItem[]) => {
  try {
    const kept = new Set(items.map(item => item.id));
    // First persist successors; only then mark originals superseded/acknowledged.
    // A quota exception in the middle must leave the old durable operation active.
    for (const item of items) {
      const key = ITEM_PREFIX + item.id;
      if (!unreadableItemKeys.has(key)) localStorage.setItem(key, JSON.stringify(item));
    }
    for (const id of lastReadIds) if (!kept.has(id)) localStorage.setItem(ACK_PREFIX + id, '1');
    if (!legacyQueueUnreadable) localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    lastReadableQueue = items;
    // Écriture réussie : le miroir mémoire n'est plus nécessaire.
    memoryQueue = null;
    if (storageSaturated) {
      storageSaturated = false;
      emitSaturation(items.length);
    }
  } catch {
    // Stockage saturé : on CONSERVE tout en mémoire et on alerte.
    // Aucune réponse n'est supprimée pour libérer de la place.
    memoryQueue = items;
    if (!storageSaturated) {
      storageSaturated = true;
      emitSaturation(items.length);
    }
  }
};

const emit = () => {
  const activeQueue = readQueue().filter(isActivelyPending);
  const pending = activeQueue.length;
  const pendingAnswers = countPendingAnswers(activeQueue);
  listeners.forEach((l) => {
    try {
      l(queueReadFailed ? 'error' : state, pending, pendingAnswers);
    } catch {
      /* noop */
    }
  });
};

const setState = (next: AnswerSaveState) => {
  state = queueReadFailed && next === 'saved' ? 'error' : next;
  emit();
};

/** Permet à l'UI de suivre l'état réel de l'enregistrement. */
export function subscribeAnswerSaveState(listener: Listener): () => void {
  listeners.add(listener);
  const activeQueue = readQueue().filter(isActivelyPending);
  listener(queueReadFailed ? 'error' : state, activeQueue.length, countPendingAnswers(activeQueue));
  return () => listeners.delete(listener);
}

export function getPendingAnswerSaves(): number {
  return readQueue().filter(isActivelyPending).length;
}

/** Réponses conservées mais refusées par le serveur (403) — jamais supprimées. */
export function getBlockedAnswerSaves(): number {
  return readQueue().filter((item) => item.blocked === true).length;
}

/**
 * ÉTAPE 3 (lecture seule) — écritures encore en attente POUR UN PASSAGE précis.
 * Ne modifie ni la file, ni les réponses, ni l'ordre d'envoi.
 */
export function getPendingAnswerSavesFor(apprenantId: string, exerciceId: string): number {
  return readQueue().filter(
    (item) =>
      item.payload.apprenant_id === apprenantId &&
      item.payload.exercice_id === exerciceId &&
      isActivelyPending(item),
  ).length;
}

/** ÉTAPE 3 (lecture seule) — écritures conservées mais refusées pour ce passage. */
/**
 * Amorce le dernier numéro d'écriture serveur connu, à partir d'une LECTURE
 * serveur de la ligne qui sert de base à l'écran (ex. révision « refaire les
 * fausses » rouverte sur un autre appareil ou après un nettoyage du
 * navigateur). Sans cela, base_seq restait 0 : toute réponse était ignorée
 * (skipped) puis bloquée, et la validation affichait « Réessayer » sans fin.
 * Monotone : ne fait jamais reculer un numéro déjà connu.
 */
export function primeKnownWriteSeq(apprenantId: string, exerciceId: string, seq: unknown): void {
  const n = Number(seq);
  if (!apprenantId || !exerciceId || !Number.isFinite(n) || n <= 0) return;
  rememberWriteSeq(apprenantId, exerciceId, n);
}

export function getBlockedAnswerSavesFor(apprenantId: string, exerciceId: string): number {
  return readQueue().filter(
    (item) =>
      item.payload.apprenant_id === apprenantId &&
      item.payload.exercice_id === exerciceId &&
      isOwnedByCurrentUser(item) &&
      estBloqueActif(item),
  ).length;
}

/** ÉTAPE 3 (lecture seule) — dernier numéro d'ordre confirmé par le serveur. */
export function getConfirmedWriteSeq(apprenantId: string, exerciceId: string): number {
  return getKnownWriteSeq(apprenantId, exerciceId);
}


export function getPendingAnswers(
  apprenantId: string,
  exerciceId: string
): Record<string, unknown> | null {
  // Appareil partagé : on n'expose JAMAIS les réponses en attente d'un autre
  // compte. Elles restent en file pour leur propriétaire, sans être affichées
  // ni renvoyées sous une autre session.
  const matches = readQueue().filter(
    (item) =>
      item.payload.apprenant_id === apprenantId &&
      item.payload.exercice_id === exerciceId &&
      isOwnedByCurrentUser(item)
  );
  return matches.length > 0
    ? matches.reduce<Record<string, unknown>>(
        (merged, item) => ({ ...merged, ...(item.payload.reponses ?? {}) }),
        {}
      )
    : null;
}

/** Read-only proof for targeted submission; includes blocked and in-flight batches. */
export function getAnswerQueueProof(apprenantId: string, exerciceId: string) {
  return readQueue().filter(q => q.payload.apprenant_id === apprenantId && q.payload.exercice_id === exerciceId && isOwnedByCurrentUser(q))
    .map(q => ({ reponses: q.payload.reponses, events: q.payload.events ?? [], completed: q.payload.completed === true }));
}

/** Account-scoped identities only, to restore a first offline revision before its row exists. */
export function getPendingAnswerExerciseIdsFor(apprenantId: string): string[] {
  return [...new Set(readQueue().filter(item => item.payload.apprenant_id === apprenantId && isOwnedByCurrentUser(item)).map(item => item.payload.exercice_id))];
}

/** Une valeur est « réellement saisie » (≠ vide) ? */
export function isMeaningfulAnswerValue(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim().length > 0;
  return value !== null && value !== undefined;
}

/** Nombre informatif de réponses contenues dans les opérations encore actives. */
function countPendingAnswers(items: QueueItem[]): number {
  const answers = new Set<string>();
  for (const item of items) {
    for (const [questionId, value] of Object.entries(item.payload.reponses ?? {})) {
      if (isMeaningfulAnswerValue(value)) {
        answers.add(`${item.payload.apprenant_id}__${item.payload.exercice_id}__${questionId}`);
      }
    }
  }
  return answers.size;
}

/**
 * RÈGLE GÉNÉRALE DE CONSERVATION (tous les quiz de l'application) :
 * une réponse réellement saisie ne peut jamais être masquée ni remplacée par
 * une valeur vide, ni par une valeur serveur plus ancienne qu'une réponse
 * locale encore en attente d'envoi.
 *
 * Aucune donnée n'est modifiée en base : c'est une règle de LECTURE.
 */
export function mergeSavedAndPendingAnswers(
  saved: Record<string, unknown> | null | undefined,
  apprenantId: string,
  exerciceId: string
): Record<string, unknown> {
  const base: Record<string, unknown> = { ...(saved ?? {}) };
  const pending = getPendingAnswers(apprenantId, exerciceId);
  if (pending) {
    for (const [key, value] of Object.entries(pending)) {
      // La réponse locale est plus récente : elle gagne, sauf si elle est vide
      // alors qu'une réponse non vide existe déjà côté serveur.
      if (isMeaningfulAnswerValue(value) || !isMeaningfulAnswerValue(base[key])) {
        base[key] = value;
      }
    }
  }
  return base;
}


const sortValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = sortValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }
  return value;
};

export function answersAreEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(sortValue(left ?? {})) === JSON.stringify(sortValue(right ?? {}));
}

const estObjet = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * Une recomposition n'est autorisée que si la version candidate contient
 * EXACTEMENT toutes les réponses de la version antérieure. Elle peut ajouter
 * des réponses et avancer la progression, mais ne change jamais une réponse,
 * l'ordre des questions ou une validation déjà enregistrée.
 */
/**
 * Signature d'écrivain des états de révision (un seul champ JSON réécrit à
 * chaque clic). Après un accusé perdu (délai dépassé alors que le serveur avait
 * appliqué l'écriture), la version serveur vient de CE même onglet : la version
 * locale plus récente la remplace légitimement. Un autre appareil/onglet garde
 * la protection anti-écrasement existante.
 */
const ECRIVAIN_ID = (() => {
  try {
    const k = "ftransport_answer_writer_v1";
    const ex = sessionStorage.getItem(k);
    if (ex) return ex;
    const v = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(k, v);
    return v;
  } catch {
    return `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
})();
let ecrivainCompteur = Date.now();
export function tamponnerEcrivainRevision<T>(reponses: T): T {
  if (!estObjet(reponses) || !estObjet((reponses as any).revisionState)) return reponses;
  ecrivainCompteur = Math.max(ecrivainCompteur + 1, Date.now());
  return { ...(reponses as any), revisionState: { ...(reponses as any).revisionState, _ecrivain: { id: ECRIVAIN_ID, n: ecrivainCompteur } } };
}
export function revisionEcriteParCetOnglet(candidate: unknown, stored: unknown, ecrivain = ECRIVAIN_ID): boolean {
  if (!estObjet(candidate) || !estObjet(stored)) return false;
  const c = (candidate as any).revisionState, st = (stored as any).revisionState;
  if (!estObjet(c) || !estObjet(st)) return false;
  const ce = c._ecrivain, se = st._ecrivain;
  if (!estObjet(ce) || !estObjet(se) || ce.id !== ecrivain || se.id !== ecrivain) return false;
  if (!(Number(se.n) <= Number(ce.n))) return false;
  if (st.examenId && c.examenId !== st.examenId) return false;
  const so = Array.isArray(st.questionOrder) ? st.questionOrder : [];
  if (so.length > 0 && JSON.stringify(so) !== JSON.stringify(c.questionOrder ?? [])) return false;
  // Une réponse déjà enregistrée peut être précisée, jamais retirée.
  const sa = estObjet(st.answers) ? st.answers : {}, ca = estObjet(c.answers) ? c.answers : {};
  const vide = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);
  if (Object.keys(sa).some((k) => !vide(sa[k]) && (!Object.prototype.hasOwnProperty.call(ca, k) || vide(ca[k])))) return false;
  // Une validation déjà enregistrée n'est jamais retirée.
  const cc = new Set(Array.isArray(c.correctedQuestions) ? c.correctedQuestions.map(String) : []);
  return (Array.isArray(st.correctedQuestions) ? st.correctedQuestions.map(String) : []).every((k: string) => cc.has(k));
}

function revisionStateContientSansConflit(candidate: unknown, previous: unknown): boolean {
  if (!estObjet(candidate) || !estObjet(previous)) return false;
  if (previous.examenId && candidate.examenId !== previous.examenId) return false;
  const previousOrder = Array.isArray(previous.questionOrder) ? previous.questionOrder : [];
  const candidateOrder = Array.isArray(candidate.questionOrder) ? candidate.questionOrder : [];
  if (previousOrder.length > 0 && JSON.stringify(previousOrder) !== JSON.stringify(candidateOrder)) return false;
  const previousAnswers = estObjet(previous.answers) ? previous.answers : {};
  const candidateAnswers = estObjet(candidate.answers) ? candidate.answers : {};
  for (const [key, value] of Object.entries(previousAnswers)) {
    if (!Object.prototype.hasOwnProperty.call(candidateAnswers, key) || !answersAreEqual(candidateAnswers[key], value)) return false;
  }
  const previousCorrected = Array.isArray(previous.correctedQuestions) ? previous.correctedQuestions.map(String) : [];
  const candidateCorrected = new Set(Array.isArray(candidate.correctedQuestions) ? candidate.correctedQuestions.map(String) : []);
  if (previousCorrected.some((key) => !candidateCorrected.has(key))) return false;
  const previousCount = Number.isFinite(previous.correctedCount) ? Number(previous.correctedCount) : 0;
  const candidateCount = Number.isFinite(candidate.correctedCount) ? Number(candidate.correctedCount) : 0;
  return candidateCount >= previousCount;
}


// Versions envoyées par CET onglet (sessionStorage : jamais partagé avec un
// autre onglet ni un autre appareil). Si la version serveur qui fait ignorer un
// envoi est exactement une version que cet onglet a déjà envoyée (accusé perdu),
// elle vient de nous : la nouvelle version peut repartir depuis le numéro serveur.
const ENVOYES_KEY = "answer_envoyes_onglet_v1";
const empreinte = (v: unknown): string => {
  const tri = (x: any): any => Array.isArray(x) ? x.map(tri) : (x && typeof x === "object")
    ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, tri(x[k])])) : x;
  try { return JSON.stringify(tri(v)); } catch { return ""; }
};
function lireEnvoyes(): Record<string, string[]> {
  try { return JSON.parse(globalThis.sessionStorage?.getItem(ENVOYES_KEY) || "{}") || {}; } catch { return {}; }
}
export function memoriserEnvoiOnglet(apprenantId: string, exerciceId: string, reponses: unknown): void {
  try {
    const m = lireEnvoyes(); const k = `${apprenantId}__${exerciceId}`; const e = empreinte(reponses);
    if (!e) return;
    m[k] = [...(m[k] ?? []).filter((x) => x !== e), e].slice(-20);
    globalThis.sessionStorage?.setItem(ENVOYES_KEY, JSON.stringify(m));
  } catch { /* stockage indisponible : la protection anti-écrasement reste stricte */ }
}
export function versionServeurEnvoyeeParCetOnglet(apprenantId: string, exerciceId: string, stored: unknown): boolean {
  if (!estObjet(stored)) return false;
  const e = empreinte(stored);
  return !!e && (lireEnvoyes()[`${apprenantId}__${exerciceId}`] ?? []).includes(e);
}

function reponsesContiennentSansConflit(candidate: unknown, previous: unknown, onlyKeys?: string[]): boolean {
  if (!estObjet(candidate) || !estObjet(previous)) return false;
  const keys = onlyKeys ?? Object.keys(previous);
  return keys.every((key) => {
    if (key === "revisionState") return revisionStateContientSansConflit(candidate[key], previous[key]);
    return Object.prototype.hasOwnProperty.call(candidate, key) && answersAreEqual(candidate[key], previous[key]);
  });
}

/**
 * Vide la file du compte connecté avant une déconnexion (tablette partagée :
 * l'apprenant suivant ne pourra pas envoyer ces réponses, elles doivent partir
 * tant que la session de leur propriétaire est encore valide).
 */
export async function flushOwnAnswerSavesBeforeLogout(timeoutMs = 8000): Promise<boolean> {
  if (!canSynchronizeAnswers()) return true;
  // Un ancien envoi bloqué rendu obsolète par une sauvegarde confirmée qui le couvre
  // n'a plus rien à envoyer : il ne retarde ni ne fait échouer la déconnexion.
  const hasOwn = () => readQueue().some(item => item.payload.apprenant_id === sessionApprenantId && isOwnedByCurrentUser(item) && !item.superseded_by);
  if (!hasOwn()) return !queueReadFailed;
  void processQueue();
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (!hasOwn()) return !queueReadFailed;
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (!processing) void processQueue();
  }
  return !hasOwn() && !queueReadFailed;
}

export async function flushAnswerSavesAndWait(
  apprenantId: string,
  exerciceId: string,
  timeoutMs = 20000
): Promise<boolean> {
  if (!canSynchronizeAnswers() || apprenantId !== sessionApprenantId) return false;
  void processQueue();
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const pending = readQueue().some(
      (item) =>
        item.payload.apprenant_id === apprenantId &&
        item.payload.exercice_id === exerciceId &&
        isActivelyPending(item)
    );
    if (queueReadFailed) return false;
    if (!pending) return getBlockedAnswerSavesFor(apprenantId, exerciceId) === 0 && !queueReadFailed;
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (!processing) void processQueue();
  }
  return false;
}

/**
 * Le token JWT courant + l'identifiant du compte connecté, mis à jour par
 * l'application à chaque changement de session.
 */
export function setAnswerSaveAuthToken(token: string | null, userId: string | null = null) {
  const userChanged = userId !== authUserId;
  authToken = token;
  authUserId = userId;
  if (token !== rejectedAuthToken) rejectedAuthToken = null;
  if (userChanged) {
    invaliderRenouvellementSession();
    // Tablette partagée : aucun refus (ni message) d'un compte n'est visible
    // ou bloquant pour le compte suivant. Les éléments en file sont intacts.
    definitiveRejections.clear();
    if (lastRejection) { lastRejection = null; emitRejection(); }
  }
  // Une reconnexion ne prouve pas qu'un refus définitif a disparu : conserver
  // tous les anciens éléments bloqués, sans rejeu automatique ni mutation.
  emit();
  if (token && canSynchronizeAnswers() && readQueue().some(isSendableInCurrentContext)) {
    void processQueue();
  }
}

const endpoint = () => {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  if (!baseUrl) return null;
  return `${baseUrl}/functions/v1/upsert-reponse-apprenant`;
};

const buildHeaders = (): Record<string, string> | null => {
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!apikey) return null;
  const headers: Record<string, string> = {
    apikey,
    "Content-Type": "application/json",
  };
  if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
  return headers;
};

type SendResult = "ok" | "retry" | "rebase" | "blocked" | "paused";
let retrySuccessCount = 0;
/** Nombre (anonyme) de réponses confirmées après au moins un réessai, depuis le chargement. */
export const getRetrySuccessCount = () => retrySuccessCount;

/** Délai maximal d'un envoi au serveur avant abandon + réessai. */
export const ENVOI_DELAI_MS = 15000;
/** Réessai après un délai dépassé : le serveur peut répondre lentement (jusqu'à ~3 min
 *  observés le 17/10) ; on lui laisse plus de temps au lieu d'abandonner puis renvoyer. */
export const ENVOI_DELAI_REESSAI_MS = 60000;
export const delaiEnvoiPour = (attempts: number) => (attempts > 0 ? ENVOI_DELAI_REESSAI_MS : ENVOI_DELAI_MS);
let dernierEnvoiDelaiDepasse = false;

/**
 * ÉTAPE 1 DU PLAN ANTI-PANNE — classification des erreurs serveur.
 *
 * DÉFINITIF : répéter exactement la même requête ne peut pas la faire réussir
 * (règle des 48 h, passage déjà terminé, examen fermé, tentative non
 * autorisée, absence de droits, refus fonctionnel explicite, requête invalide).
 * → aucun renvoi automatique. L'élément reste CONSERVÉ en file (jamais
 *   supprimé) et l'apprenant voit la vraie raison.
 *
 * TEMPORAIRE : réseau, timeout, serveur/base momentanément indisponibles,
 * 5xx sans refus fonctionnel identifié. → conservé en file + réessais espacés.
 */
export const MESSAGE_CLOTURE_VIDE_REFUSEE =
  "Aucune réponse n'est enregistrée pour cette matière : le serveur a refusé de la clôturer vide. Rien n'a été supprimé et aucune note n'a été calculée.";

export function classifyAnswerSaveFailure(
  status: number,
  body: string,
): { definitif: boolean; reason: AnswerSaveRejection["reason"]; message: string; code?: AnswerSaveRejection["code"] } {
  const t = (body ?? "").toLowerCase();

  // Clôture d'examen blanc sans aucune réponse renseignée (garde serveur
  // garde_eb_legacy_cloture_vide, SQLSTATE P0530). Définitif ; code dédié pour
  // que l'écran distingue « temps écoulé sans réponse » d'une vraie divergence.
  if (t.includes("p0530") || t.includes("eb_cloture_vide_refusee") || t.includes("sans aucune réponse enregistrée")) {
    return { definitif: true, reason: "refused", code: "cloture_vide", message: MESSAGE_CLOTURE_VIDE_REFUSEE };
  }

  // Caractère non transmissible (22P05). Le transport est désormais codé ; si le
  // refus subsiste, renvoyer la même requête échouerait toujours : définitif,
  // réponse conservée sur l'appareil, aucune boucle.
  if (/\b22p05\b/.test(t) || t.includes("unsupported unicode escape")) {
    return {
      definitif: true,
      reason: "refused",
      message: "Un caractère de votre réponse n'a pas pu être transmis. Votre réponse est conservée sur cet appareil. Une alerte technique a été envoyée automatiquement.",
    };
  }


  // Règle des 48 h (trigger enforce_exam_retake_delay, SQLSTATE P0471).
  if (
    t.includes("p0471") ||
    (/\b48\s*h(?:eures?)?\b/.test(t) &&
      /nouveau passage|nouvelle tentative|nouvel examen|retake/.test(t) &&
      /interdit|non autoris|attendre|avant|minimum|must wait|not allowed/.test(t))
  ) {
    return {
      definitif: true,
      reason: "retake_delay",
      message:
        "Nouveau passage non autorisé avant 48 h. Vos réponses de ce nouveau passage restent conservées sur cet appareil. Une alerte technique a été envoyée automatiquement.",
    };
  }

  // Session expirée : l'élève doit se reconnecter, réponses conservées.
  if (status === 401 || t.includes("unauthorized") || t.includes("jwt") || t.includes("pgrst303")) {
    return {
      definitif: false,
      reason: "forbidden",
      message:
        "Session expirée, reconnectez-vous. Vos réponses restent affichées et conservées sur cet appareil.",
    };
  }

  // Refus de droits / propriété du dossier.
  if (status === 403 || t.includes("permission denied") || t.includes("row-level security")) {
    return {
      definitif: true,
      reason: "forbidden",
      message:
        "Un problème de synchronisation a été détecté. Vos réponses sont conservées sur cet appareil. Une alerte technique a été envoyée automatiquement.",
    };
  }

  // Autres refus fonctionnels explicites annoncés par le serveur.
  const refusFonctionnel = [
    "tentative non autoris",
    "passage non autoris",
    "non autoris",
    "déjà terminé",
    "deja termine",
    "already finalized",
    "examen fermé",
    "examen ferme",
    "attempt_closed",
    "attempt is closed",
    "snapshot",
    "immutable",
    "violates check constraint",
    "violates foreign key",
  ];
  if (refusFonctionnel.some((k) => t.includes(k))) {
    return {
      definitif: true,
      reason: "refused",
      message:
        "Un problème de synchronisation a été détecté. Vos réponses sont conservées sur cet appareil. Une alerte technique a été envoyée automatiquement.",
    };
  }

  // Certains anciens endpoints renvoyaient 400 pour une panne SQL. Un délai
  // technique ne prouve jamais un refus métier ; préserver les gardes ci-dessus.
  const codeTemporaire = /\b(?:(?:08|40|53|57|58|xx)[a-z0-9]{3}|55p03|pgrst00[a-z0-9])\b/.test(t);
  if (codeTemporaire || status === 408 || status === 429 || status >= 500) {
    return {
      definitif: false,
      reason: "refused",
      message: "Service temporairement indisponible. Vos réponses sont conservées sur cet appareil et seront envoyées automatiquement dès le rétablissement.",
    };
  }

  // Requête invalide : la réémettre à l'identique échouera toujours.
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return {
      definitif: true,
      reason: "refused",
      message:
        "Un problème de synchronisation a été détecté. Vos réponses sont conservées sur cet appareil. Une alerte technique a été envoyée automatiquement.",
    };
  }

  return {
    definitif: false,
    reason: "refused",
    message:
      "Service temporairement indisponible. Vos réponses sont conservées sur cet appareil et seront envoyées automatiquement dès le rétablissement.",
  };
}

/** Délai de réessai : croissance existante (plafond 30 s) + jitter ±30 %. */
export function computeRetryDelay(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(30000, 1000 * 2 ** Math.min(Math.max(attempts, 1), 5));
  const jitter = 1 + (random() - 0.5) * 0.6; // 0,7× à 1,3×
  return Math.max(500, Math.round(base * jitter));
}

/** Le jeton porte-t-il ce compte ? Jeton illisible : on ne bloque pas (le serveur tranche). */
function jetonAppartientA(token: string, userId: string | null): boolean {
  if (!userId) return true;
  try {
    const part = token.split(".")[1];
    if (!part) return true;
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json?.sub !== "string" || json.sub === userId;
  } catch {
    return true;
  }
}

async function sendItem(item: QueueItem): Promise<SendResult> {
  // Dernière barrière immédiatement avant l'Edge Function. Même si un ancien
  // timer ou événement appelle le worker, Vue apprenant ne peut jamais émettre
  // la requête réseau.
  if (!isSendableInCurrentContext(item)) return "blocked";
  if (item.payload.completed) {
    const proprietaire = item.payload.user_id ?? authUserId;
    const conflitMemorise = definitiveRejections.has(rejectionKey(proprietaire, item.payload.apprenant_id, item.payload.exercice_id));
    const conflitEnFile = readQueue().some((other) =>
      other.id !== item.id && estBloqueActif(other) &&
      other.payload.apprenant_id === item.payload.apprenant_id &&
      other.payload.exercice_id === item.payload.exercice_id
    );
    // Une clôture ne doit jamais dépasser une réponse en conflit du même
    // exercice : sinon le serveur figerait la version distante pendant que
    // la version locale non synchronisée deviendrait irrécupérable en écriture.
    if (conflitMemorise || conflitEnFile) return "blocked";
  }
  const url = endpoint();
  // Reconnexion silencieuse : jeton renouvelé s'il expire bientôt.
  // Tablette partagée : pendant l'attente, un autre élève peut s'être
  // connecté. On ne garde le jeton renouvelé que s'il appartient au compte
  // toujours connecté, et on revérifie la propriété avant d'envoyer.
  const compteAvant = authUserId;
  if (authToken) {
    const frais = await assurerSessionFraiche(60);
    if (frais && authUserId === compteAvant && jetonAppartientA(frais, authUserId)) authToken = frais;
  }
  if (authUserId !== compteAvant || !isSendableInCurrentContext(item)) return "retry";
  if (authToken && authUserId && !jetonAppartientA(authToken, authUserId)) return "retry";
  const headers = buildHeaders();
  if (!url || !headers) return "retry";
  const sentToken = authToken;
  // Un envoi qui ne répond jamais ne doit pas figer la file : abandon après
  // ENVOI_DELAI_MS puis réessai (la réponse reste en file, rien n'est perdu).
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const delaiEnvoi = delaiEnvoiPour(item.attempts ?? 0);
  dernierEnvoiDelaiDepasse = false;
  const abandon = controller ? setTimeout(() => controller.abort(), delaiEnvoi) : undefined;
  envoiEnCoursId = item.id;
  try {
    console.info('[answerPersistence] envoi', { operation: item.id, tentative: item.attempts + 1 });
    if (item.payload.exercice_type !== "revision_fausses") memoriserEnvoiOnglet(item.payload.apprenant_id, item.payload.exercice_id, item.payload.reponses);
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: corpsTransport(item.payload, item.id),
      signal: controller?.signal,
    });
    if (authUserId !== compteAvant || item.payload.apprenant_id !== sessionApprenantId) return "paused";
    if (res.ok) {
      const confirmation = await res.json().catch(() => null);
      if (authUserId !== compteAvant || item.payload.apprenant_id !== sessionApprenantId) return 'paused';
      if (confirmation?.success === true && confirmation?.confirmed === true) {
        if (confirmation.frozen === true) {
          const message = "Cette tentative est déjà terminée. Vos réponses locales n'ont pas été appliquées et restent conservées sur cet appareil.";
          item.rejection = { exerciceId: item.payload.exercice_id, reason: 'frozen', message, at: new Date().toISOString() };
          notifyAnswerSaveRejected(item.payload.exercice_id, 'frozen', message);
          return 'blocked';
        }
        const acceptedEventIds = Array.isArray(confirmation.accepted_event_ids)
          ? confirmation.accepted_event_ids.filter((id: unknown): id is string => typeof id === "string")
          : [];
        const accepted = new Set(acceptedEventIds);
        const missingEventIds = (item.payload.events ?? [])
          .map((event) => event.event_id)
          .filter((id): id is string => typeof id === "string" && !accepted.has(id));
        if (missingEventIds.length > 0) {
          // Un succès HTTP ne suffit pas : chaque événement doit avoir été relu
          // comme accepté. Le lot reste intact et sera rejoué idempotemment.
          console.error("[answerPersistence] Accusé de journalisation incomplet", {
            operation: item.id,
            attendus: (item.payload.events ?? []).length,
            confirmes: accepted.size,
          });
          return "retry";
        }
        item.confirmed_event_ids = acceptedEventIds;
        const skipped = Array.isArray(confirmation.skipped_questions) ? confirmation.skipped_questions : [];
        if (skipped.length > 0) {
          // Réparation uniquement si la version locale est une extension stricte
          // de celle du serveur : toutes les réponses serveur sont déjà présentes,
          // identiques, dans le même examen et le même ordre. Sinon, conflit conservé.
          const confirmedSeq = Number(confirmation.write_seq ?? 0);
          if (
            confirmedSeq > 0 &&
            // Comparaison exacte dans la forme non codée réellement transmise.
            (reponsesContiennentSansConflit(item.payload.reponses, confirmation.stored_reponses, skipped) ||
              (skipped.every((k: unknown) => k === "revisionState") &&
                revisionEcriteParCetOnglet(item.payload.reponses, confirmation.stored_reponses)) ||
              (item.payload.exercice_type !== "revision_fausses" && !item.payload.completed &&
                versionServeurEnvoyeeParCetOnglet(item.payload.apprenant_id, item.payload.exercice_id, confirmation.stored_reponses)))
          ) {
            item.payload = { ...item.payload, base_seq: confirmedSeq };
            item.rebase_operation_id = `${item.id}__rebase_${confirmedSeq}_${item.attempts + 1}`;
            return "rebase";
          }
          // Le serveur a déjà une version plus récente et différente. Ne jamais
          // retirer la version locale ni avancer base_seq : aucun écrasement.
          const message = "Une version plus récente existe sur le serveur. Vos réponses locales sont conservées sur cet appareil ; rechargez avant de continuer pour éviter tout écrasement.";
          notifyAnswerSaveRejected(item.payload.exercice_id, "refused", message);
          item.rejection = { exerciceId: item.payload.exercice_id, reason: "refused", message, at: new Date().toISOString() };
          if (estObjet(item.payload.reponses) && estObjet(confirmation.stored_reponses)) {
            const envoye = item.payload.reponses as Record<string, unknown>, stocke = confirmation.stored_reponses as Record<string, unknown>;
            item.confirmees_serveur = Object.keys(envoye).filter((k) => k !== "revisionState" && !skipped.includes(k) &&
              Object.prototype.hasOwnProperty.call(stocke, k) && answersAreEqual(stocke[k] as any, envoye[k] as any));
          }
          recordDefinitiveRejection(item.payload.user_id ?? authUserId, item.payload.apprenant_id, item.payload.exercice_id, "refused", message);
          return "blocked";
        }
        item.confirmed_write_seq = Number(confirmation.write_seq ?? 0);
        console.info('[answerPersistence] accusé serveur', { operation: item.id, tentative: item.attempts + 1, writeSeq: Number(confirmation.write_seq ?? 0) });
        rememberWriteSeq(
          item.payload.apprenant_id,
          item.payload.exercice_id,
          Number(confirmation.write_seq ?? 0),
        );
        if (lastRejection?.reason !== "identity") {
          // Un refus d'identité reste affiché jusqu'au rechargement de la page.
          clearAnswerSaveRejection();
        }
        // Une sauvegarde confirmée lève le refus définitif mémorisé pour CE couple.
        definitiveRejections.delete(rejectionKey(item.payload.user_id ?? authUserId, item.payload.apprenant_id, item.payload.exercice_id));
        // Compteur anonyme : prouve un succès APRÈS réessai (aucune réponse/jeton/personne).
        if ((item.attempts ?? 0) > 0) {
          retrySuccessCount += 1;
          console.info("[answerPersistence] Confirmé par le serveur après réessai", { tentative: (item.attempts ?? 0) + 1, succesApresReessai: retrySuccessCount });
        }
        return "ok";
      }
      return "retry";
    }
    const text = await res.text();
    if (authUserId !== compteAvant || item.payload.apprenant_id !== sessionApprenantId) return 'paused';
    // Corrélation sûre (code SQL/PostgREST + identifiant de requête Edge, jamais
    // de réponse ni de jeton) : un refus 400 doit pouvoir être expliqué après coup.
    let codeServeur: string | undefined;
    let requeteServeur: string | undefined;
    try {
      const corps = JSON.parse(text) as { code?: unknown; request_id?: unknown };
      if (typeof corps?.code === "string") codeServeur = corps.code.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 24) || undefined;
      if (typeof corps?.request_id === "string") requeteServeur = corps.request_id.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64) || undefined;
    } catch { /* corps non JSON : statut seul */ }
    console.error("[answerPersistence] Échec sauvegarde", { operation: item.id, status: res.status, code: codeServeur, request_id: requeteServeur });
    // Expiration : une seule demande de renouvellement, puis renvoi espacé
    // par le worker existant. Une réponse n'est jamais un refus définitif ici.
    if (res.status === 401 || /pgrst303|jwt\s*expired/i.test(text)) {
      const frais = await assurerSessionFraiche(Number.MAX_SAFE_INTEGER);
      if (authUserId !== compteAvant || item.payload.apprenant_id !== sessionApprenantId) return "paused";
      if (frais && frais !== sentToken && jetonAppartientA(frais, authUserId)) { authToken = frais; return "retry"; }
      rejectedAuthToken = sentToken;
      notifyAnswerSaveRejected(item.payload.exercice_id, "forbidden", "Session expirée : reconnectez-vous pour reprendre. Vos réponses restent conservées sur cet appareil.");
      return "paused";
    }
    // Un refus DÉFINITIF n'est jamais renvoyé en boucle : l'élément est
    // conservé (aucune réponse n'est supprimée) et l'apprenant voit la vraie
    // raison. Une erreur TEMPORAIRE reste en file et sera réessayée.
    const verdict = classifyAnswerSaveFailure(res.status, text);
    if (verdict.definitif) {
      notifyAnswerSaveRejected(item.payload.exercice_id, verdict.reason, verdict.message, verdict.code);
      item.rejection = { exerciceId: item.payload.exercice_id, reason: verdict.reason, message: verdict.message, code: verdict.code, at: new Date().toISOString() };
      recordDefinitiveRejection(item.payload.user_id ?? authUserId, item.payload.apprenant_id, item.payload.exercice_id, verdict.reason, verdict.message, verdict.code);
      return "blocked";
    }
    return "retry";
  } catch (e) {
    // Corrélation technique minimale (aucune réponse, jeton ni donnée personnelle) :
    // distingue l'abandon volontaire après ENVOI_DELAI_MS d'une coupure réseau.
    // Dans les deux cas l'élément RESTE en file et sera renvoyé.
    const delaiDepasse = !!controller?.signal.aborted;
    dernierEnvoiDelaiDepasse = delaiDepasse;
    console.error(
      delaiDepasse
        ? `[answerPersistence] Délai d'envoi dépassé (${delaiEnvoi / 1000} s) — réponse conservée en file, nouvel essai`
        : "[answerPersistence] Erreur réseau sauvegarde — réponse conservée en file, nouvel essai",
      { operation: item.id, exercice_id: item.payload.exercice_id, tentative: (item.attempts ?? 0) + 1, enLigne: typeof navigator !== "undefined" ? navigator.onLine : null, enFile: readQueue().length },
      delaiDepasse ? "" : e,
    );
    return "retry";
  } finally {
    if (abandon) clearTimeout(abandon);
    if (envoiEnCoursId === item.id) envoiEnCoursId = null;
  }
}

async function processQueue(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    await navigator.locks.request('ftransport-answer-worker-v2', { ifAvailable: true }, async lock => {
      if (lock) await processQueueLocked();
    });
    return;
  }
  await processQueueLocked();
}

async function processQueueLocked(): Promise<void> {
  if (processing) return;
  if (!canSynchronizeAnswers()) return;
  // Sans session valide, on n'envoie rien : la file attend la reconnexion.
  if (!authToken || authToken === rejectedAuthToken) {
    if (readQueue().some(isActivelyPending)) setState("error");
    return;
  }
  processing = true;
  try {
    let queue = readQueue();
    const sendable = (items: QueueItem[]) => items.filter(isSendableInCurrentContext);
    const itemsToTry = sendable(queue).length;
    let tried = 0;
    let hadFailure = false;
    while (tried < itemsToTry) {
      const item = sendable(queue)[0];
      if (!item) break;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setState("error");
        return;
      }
      setState("saving");
      const result = await sendItem(item);
      tried += 1;
      queue = readQueue();
      if (result === "ok") {
        const confirmedSeq = item.confirmed_write_seq ?? 0;
        const confirmedEvents = new Set(item.confirmed_event_ids ?? []);
        // Les successeurs compactés pendant cet envoi contiennent encore une copie
        // des événements déjà confirmés. Ne jamais les renvoyer au serveur.
        if (confirmedEvents.size > 0) {
          queue = queue.map((q) => q.id === item.id ? q : {
            ...q,
            payload: {
              ...q.payload,
              events: (q.payload.events ?? []).filter((event) => !event.event_id || !confirmedEvents.has(event.event_id)),
            },
          });
        }
        // Une réponse composée pendant l'envoi précédent est nécessairement plus
        // récente sur CET appareil. Elle doit partir depuis le numéro qui vient
        // d'être confirmé, même si son compactage lui avait conservé la base 0.
        // Les éléments bloqués et ceux d'un autre compte ne sont jamais rebasés.
        if (confirmedSeq > 0) {
          queue = queue.map((q) =>
            q.id !== item.id &&
            !q.blocked &&
            isOwnedByCurrentUser(q) &&
            q.payload.apprenant_id === item.payload.apprenant_id &&
            q.payload.exercice_id === item.payload.exercice_id &&
            (q.payload.base_seq ?? 0) < confirmedSeq &&
            (item.payload.exercice_type !== "revision_fausses" || reponsesContiennentSansConflit(q.payload.reponses, item.payload.reponses) || revisionEcriteParCetOnglet(q.payload.reponses, item.payload.reponses))
              ? { ...q, payload: { ...q.payload, base_seq: confirmedSeq } }
              : q
          );
        }
        // Anciens éléments bloqués entièrement couverts par cette sauvegarde
        // plus récente confirmée : marqués obsolètes (trace conservée, jamais
        // renvoyés). Un élément dont une question manque reste bloqué.
        {
          const at = new Date().toISOString();
          queue = queue.map((q) =>
            q.id !== item.id && estBloqueActif(q) && isOwnedByCurrentUser(q) && bloqueCouvertParConfirmation(q, item)
              ? { ...q, superseded_by: { operation_id: item.id, write_seq: confirmedSeq, at } }
              : q
          );
          const resteBloque = queue.some((q) => q.id !== item.id && estBloqueActif(q) &&
            q.payload.apprenant_id === item.payload.apprenant_id && q.payload.exercice_id === item.payload.exercice_id);
          if (!resteBloque) definitiveRejections.delete(rejectionKey(item.payload.user_id ?? authUserId, item.payload.apprenant_id, item.payload.exercice_id));
        }
        // Retirer l'élément traité (identifié par son id).
        queue = queue.filter((q) => q.id !== item.id);
        writeQueue(queue);
      } else {
        const idx = queue.findIndex((q) => q.id === item.id);
        if (idx >= 0) {
          if (result === "rebase" && item.rebase_operation_id) {
            // Nouvelle opération : la charge utile est identique, seule sa base
            // serveur prouvée change. Les événements gardent leurs identifiants.
            const rebased: QueueItem = {
              ...queue[idx],
              id: item.rebase_operation_id,
              payload: item.payload,
              attempts: (queue[idx].attempts ?? 0) + 1,
              blocked: false,
              rejection: undefined,
              retry_after: Date.now() + computeRetryDelay((queue[idx].attempts ?? 0) + 1),
            };
            queue.splice(idx, 1, rebased);
          } else {
            const refused = new Set(queue[idx].refused_user_ids ?? []);
            if (result === "blocked" && authUserId) refused.add(authUserId);
            const failed: QueueItem = {
              ...queue[idx],
              attempts: (queue[idx].attempts ?? 0) + 1,
              blocked: result === "blocked" ? true : queue[idx].blocked,
              rejection: result === "blocked" ? item.rejection : queue[idx].rejection,
              confirmees_serveur: result === "blocked" ? item.confirmees_serveur : queue[idx].confirmees_serveur,
              retry_after: result === "retry" ? Date.now() + computeRetryDelay((queue[idx].attempts ?? 0) + 1) : queue[idx].retry_after,
              refused_user_ids: refused.size > 0 ? [...refused] : undefined,
            };
            queue.splice(idx, 1);
            queue.push(failed);
          }
          writeQueue(queue);
        }
        if (result === "retry" || result === "rebase") hadFailure = true;
        // Serveur lent : ne pas enchaîner d'autres envois de 15 s chacun dans ce tour
        // (la file grossissait 8 → 13) ; tout reste en file pour le prochain essai.
        if (result === "retry" && dernierEnvoiDelaiDepasse) break;
      }
    }
    const remaining = queue.filter(isActivelyPending);
    if (remaining.length === 0) {
      setState(queue.some(item => estBloqueActif(item) && item.payload.apprenant_id === sessionApprenantId && isOwnedByCurrentUser(item)) ? "error" : "saved");
    } else {
      setState("error");
      const delay = Math.max(0, Math.min(...remaining.map(item => Math.max(0, (item.retry_after ?? Date.now()) - Date.now()))));
      if (hadFailure) setTimeout(() => void processQueue(), delay);
      // Réponses ajoutées PENDANT cet envoi (autre quiz, autre question) : elles
      // n'étaient pas dans ce tour. Sans échec, on les envoie tout de suite au lieu
      // d'attendre la prochaine réponse de l'élève.
      else if (queue.some(isSendableInCurrentContext)) setTimeout(() => void processQueue(), 0);
    }
  } finally {
    processing = false;
  }
}

/**
 * Enregistre durablement une réponse (ou un lot de réponses d'un exercice).
 * Retourne immédiatement : la file garantit l'envoi, même après rechargement.
 */
export const ANSWER_IDENTITY_REJECTION_MESSAGE =
  "Vos réponses ne peuvent pas être enregistrées. Rechargez la page avant de continuer.";

export function enqueueAnswerSave(payload: AnswerSavePayload): void {
  if (!payload?.apprenant_id || !payload?.exercice_id) return;
  // RÈGLE COMMUNE DE PROPRIÉTÉ : une réponse n'est mise en file que si le
  // dossier apprenant visé est bien celui de la session en cours. Sur un écran
  // de consultation (aperçu admin/formateur), rien n'est mis en file : on
  // n'écrit jamais sous le compte d'un autre apprenant.
  if (!canQueueAnswerSaveFor(payload.apprenant_id)) {
    // Aperçu admin/formateur : refus silencieux (aucune saisie élève réelle).
    // Session élève sans identité fiable ou dossier différent : l'élève doit
    // le voir IMMÉDIATEMENT, jamais d'état « sauvegardé » trompeur.
    if (!previewReadOnly && !isLearnerPreviewReadOnly()) {
      notifyAnswerSaveRejected(payload.exercice_id, "identity", ANSWER_IDENTITY_REJECTION_MESSAGE);
      setState("error");
    }
    console.warn(
      "[answerPersistence] Sauvegarde ignorée : la session en cours n'est pas propriétaire de ce dossier apprenant.",
      { exercice_id: payload.exercice_id },
    );
    return;
  }
  const item: QueueItem = {
    id: `${payload.exercice_id}__${Date.now()}__${Math.random().toString(36).slice(2, 8)}`,
    payload: {
      ...payload,
      reponses: tamponnerEcrivainRevision(payload.reponses),
      updated_at: payload.updated_at ?? new Date().toISOString(),
      base_seq: payload.base_seq ?? getKnownWriteSeq(payload.apprenant_id, payload.exercice_id),
      events: (payload.events ?? []).map((event) => ({
        ...event,
        event_id: event.event_id ?? makeEventId(),
        client_saved_at: event.client_saved_at ?? new Date().toISOString(),
      })),
    },
    queued_at: new Date().toISOString(),
    attempts: 0,
    owner_user_id: authUserId,
  };
  let queue = readQueue();
  const retryAfter = Math.max(0, ...queue.filter(q => q.payload.apprenant_id === payload.apprenant_id && q.payload.exercice_id === payload.exercice_id && isOwnedByCurrentUser(q)).map(q => q.retry_after ?? 0));
  if (retryAfter > Date.now()) item.retry_after = retryAfter;
  // Un nouvel essai de clôture peut remplacer les anciennes versions locales,
  // y compris bloquées, seulement si son état final contient chacune de leurs
  // réponses sans contradiction. Sinon elles restent et la clôture est refusée.
  if (payload.completed && payload.exercice_type === "revision_fausses") {
    const precedents = queue.filter((q) =>
      q.payload.exercice_id === payload.exercice_id &&
      q.payload.apprenant_id === payload.apprenant_id &&
      isOwnedByCurrentUser(q)
    );
    if (precedents.length > 0 && precedents.every((q) => reponsesContiennentSansConflit(payload.reponses, q.payload.reponses))) {
      item.payload.events = [
        ...precedents.flatMap((q) => q.payload.events ?? []),
        ...(item.payload.events ?? []),
      ];
      const remplaces = new Set(precedents.filter((q) => q.id !== envoiEnCoursId).map((q) => q.id));
      queue = queue.filter((q) => !remplaces.has(q.id));
      const conflitRestant = queue.some((q) =>
        estBloqueActif(q) && q.payload.apprenant_id === payload.apprenant_id && q.payload.exercice_id === payload.exercice_id
      );
      if (!conflitRestant) definitiveRejections.delete(rejectionKey(payload.user_id ?? authUserId, payload.apprenant_id, payload.exercice_id));
    }
  }
  // Compactage : une sauvegarde non envoyée du même exercice non terminée est
  // remplacée par la plus récente (la dernière réponse fait foi), mais les
  // événements question par question sont conservés et fusionnés.
  const sameExoIdx = queue.findIndex(
    (q) =>
      q.payload.exercice_id === payload.exercice_id &&
      q.payload.apprenant_id === payload.apprenant_id &&
      isOwnedByCurrentUser(q) &&
      !q.blocked &&
      q.id !== envoiEnCoursId &&
      (q.retry_after ?? 0) <= Date.now() &&
      !q.payload.completed &&
      !payload.completed
  );
  if (sameExoIdx >= 0) {
    const previous = queue[sameExoIdx];
    item.payload.events = [...(previous.payload.events ?? []), ...(item.payload.events ?? [])];
    // Compactage : on conserve le numéro d'écriture le PLUS ANCIEN des deux.
    // Prudence volontaire — si une écriture plus récente est arrivée côté
    // serveur entre-temps, elle ne sera pas écrasée.
    // Exception : un ancien élément BLOQUÉ (base périmée refusée par le
    // serveur) entièrement contenu dans la nouvelle version, sans contradiction,
    // ne transmet pas sa base périmée : la nouvelle base vient d'une lecture
    // serveur. Si un autre appareil a écrit depuis, le serveur ignorera encore
    // ces réponses et rien ne sera écrasé.
    const baseNouvelle = item.payload.base_seq ?? 0;
    // Un élément bloqué de CE compte, sur CET appareil, est une version locale
    // plus ancienne que l'écran actuel : la nouvelle version (état complet de
    // l'écran) la remplace ; ses questions absentes de la nouvelle version sont
    // reprises telles quelles (aucune réponse locale perdue).
    const ancienBloquePerime =
      previous.blocked === true &&
      baseNouvelle > (previous.payload.base_seq ?? 0) &&
      estObjet(previous.payload.reponses) &&
      estObjet(item.payload.reponses);
    if (ancienBloquePerime) {
      item.payload.reponses = { ...(previous.payload.reponses as Record<string, unknown>), ...(item.payload.reponses as Record<string, unknown>) } as any;
    }
    item.payload.base_seq = ancienBloquePerime
      ? baseNouvelle
      : Math.min(previous.payload.base_seq ?? 0, baseNouvelle);
    queue.splice(sameExoIdx, 1);
  }
  queue.push(item);
  writeQueue(queue);
  setState("saving");
  void processQueue();
}

/**
 * Envoi synchrone de dernier recours quand la page se ferme.
 * Utilise sendBeacon (non bloquant, fiable à la fermeture) ; en cas d'échec,
 * l'élément reste dans la file et repartira au prochain chargement.
 */
export function flushAnswerSavesOnUnload(): void {
  if (!canSynchronizeAnswers()) return;
  // Uniquement les sauvegardes du compte connecté : celles d'un autre compte
  // seraient refusées (403) et restent en attente de leur propriétaire.
  // pagehide + beforeunload + visibilitychange se déclenchent ensemble : une
  // même version n'est envoyée qu'une fois par fenêtre de 10 s, et jamais en
  // doublon d'un envoi normal déjà parti (réduit la charge serveur).
  const maintenant = Date.now();
  for (const [cle, at] of beaconsEnvoyes) if (maintenant - at > BEACON_FENETRE_MS) beaconsEnvoyes.delete(cle);
  const queue = readQueue().filter((item) => {
    if (!isSendableInCurrentContext(item)) return false;
    if (item.id === envoiEnCoursId) return false;
    return !beaconsEnvoyes.has(beaconCle(item));
  });
  if (queue.length === 0 || !authToken) return;
  const url = endpoint();
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !apikey) return;
  for (const item of queue) {
    try {
      const beaconUrl = `${url}?apikey=${encodeURIComponent(apikey)}${
        authToken ? `&access_token=${encodeURIComponent(authToken)}` : ""
      }`;
      const blob = new Blob([corpsTransport(item.payload, item.id)], { type: "application/json" });
      if (navigator.sendBeacon?.(beaconUrl, blob)) beaconsEnvoyes.set(beaconCle(item), maintenant);
    } catch {
      /* la file reste intacte : renvoi au prochain chargement */
    }
  }
}

let installed = false;

/** À appeler une fois au démarrage de l'application. */
export function installAnswerPersistence(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("online", () => void processQueue());
  window.addEventListener('storage', event => {
    if (event.key === QUEUE_KEY || event.key?.startsWith(ITEM_PREFIX) || event.key?.startsWith(ACK_PREFIX)) { emit(); void processQueue(); }
  });
  window.addEventListener("pagehide", flushAnswerSavesOnUnload);
  window.addEventListener("beforeunload", flushAnswerSavesOnUnload);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void processQueue();
  });
  // Le renvoi attend que CoursPublic ait identifié un véritable apprenant.
  // Au démarrage, la session peut être celle d'un admin qui va ouvrir un aperçu.
  setInterval(() => {
    if (readQueue().length > 0) void processQueue();
  }, 15000);
}

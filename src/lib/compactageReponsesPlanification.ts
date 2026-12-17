/**
 * Lance le compactage sûr des copies locales (compactageReponsesLocales) quand
 * la file de réponses est au repos, ou tout de suite quand le stockage sature.
 * Un seul passage à la fois par onglet et par navigateur ; hors ligne, sans
 * compte élève identifié ou en aperçu, rien n'est lancé.
 */
import {
  compactageToujoursValide,
  contexteCompactageReponses,
  onAnswerStorageSaturation,
  repersisterFileApresLiberation,
  subscribeAnswerSaveState,
} from "@/lib/answerPersistence";
import { compacterCopiesConfirmees, lecteurServeurRest, type ResultatCompactage } from "@/lib/compactageReponsesLocales";

const INTERVALLE_MIN_MS = 2 * 60 * 1000;
let enCours = false;
let dernierPassage = 0;
let minuterie: ReturnType<typeof setTimeout> | null = null;

let passageEnVol: Promise<ResultatCompactage | null> | null = null;
/** Un seul passage à la fois : un appel pendant un passage en reçoit le résultat. */
export function lancerCompactageReponses(force = false): Promise<ResultatCompactage | null> {
  if (passageEnVol) return passageEnVol;
  const passage = executerCompactage(force).finally(() => { if (passageEnVol === passage) passageEnVol = null; });
  passageEnVol = passage;
  return passage;
}

async function executerCompactage(force: boolean): Promise<ResultatCompactage | null> {
  if (enCours) return null;
  if (!force && Date.now() - dernierPassage < INTERVALLE_MIN_MS) return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  const contexte = contexteCompactageReponses();
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!contexte || !baseUrl || !apikey) return null;
  enCours = true;
  dernierPassage = Date.now();
  try {
    const passage = () => compacterCopiesConfirmees({
      stockage: window.localStorage,
      userId: contexte.userId,
      apprenantIds: new Set([contexte.apprenantId]),
      lecteur: lecteurServeurRest({ baseUrl, apikey, jeton: contexte.jeton }),
      estActif: contexte.estActif,
      exerciceActif: contexte.exerciceActif,
      toujoursValide: () =>
        compactageToujoursValide(contexte.userId, contexte.apprenantId) &&
        !(typeof navigator !== "undefined" && navigator.onLine === false),
    });
    let resultat: ResultatCompactage | null = null;
    if (typeof navigator !== "undefined" && navigator.locks) {
      await navigator.locks.request("ftransport-answer-compactage-v1", { ifAvailable: true }, async (verrou) => {
        if (verrou) resultat = await passage();
      });
    } else {
      resultat = await passage();
    }
    const r = resultat as ResultatCompactage | null;
    if (r) {
      // Compteurs seulement : aucune réponse, aucun identifiant.
      console.info("[compactage réponses]", { examines: r.examines, supprimes: r.supprimes, caracteresLiberes: r.caracteresLiberes, conserves: r.conserves, interrompu: r.interrompu ?? null });
      if (r.supprimes > 0) repersisterFileApresLiberation();
      if (r.reste && !r.interrompu && r.supprimes > 0) planifierCompactageReponses(15_000, true);
    }
    return r;
  } catch {
    return null;
  } finally {
    enCours = false;
  }
}

export function planifierCompactageReponses(delaiMs = 20_000, force = false): void {
  if (minuterie) clearTimeout(minuterie);
  minuterie = setTimeout(() => { minuterie = null; void lancerCompactageReponses(force); }, delaiMs);
}

let installe = false;
/** À appeler une fois au démarrage, après installAnswerPersistence(). */
export function installerCompactageReponses(): void {
  if (installe || typeof window === "undefined") return;
  installe = true;
  subscribeAnswerSaveState((etat, enAttente) => {
    if (enAttente === 0 && etat !== "saving") planifierCompactageReponses();
  });
  onAnswerStorageSaturation((sature) => { if (sature) planifierCompactageReponses(1_000, true); });
  window.addEventListener("online", () => planifierCompactageReponses());
  setInterval(() => void lancerCompactageReponses(), 10 * 60 * 1000);
}

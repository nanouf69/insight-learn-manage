import { supabase } from "@/integrations/supabase/client";

export const SESSION_EXPIREE_MESSAGE =
  "Session expirée, reconnectez-vous. Vos réponses restent affichées et conservées : ne fermez pas la page, reconnectez-vous puis continuez.";

/** Vrai si l'échec vient d'une session expirée (droit refusé ou plus de session). */
export async function isLearnerSessionExpired(error: any): Promise<boolean> {
  const t = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  if (t.includes("42501") || t.includes("permission denied") || t.includes("jwt")) return true;
  try {
    const { data } = await supabase.auth.getSession();
    const s = data?.session;
    if (!s) return true;
    if (s.expires_at && s.expires_at * 1000 < Date.now()) return true;
  } catch {
    /* ignore */
  }
  return false;
}

// ── Renouvellement de session (sortie de veille, retour sur l'onglet, avant envoi) ──
let renouvellementEnCours: Promise<string | null> | null = null;
/** Appel refreshSession du SDK réellement en cours, même après abandon de l'attente (seul appel dédupliqué : la lecture de session reste libre). */
let refreshSdkEnCours: ReturnType<typeof supabase.auth.refreshSession> | null = null;
let refreshSdkDepuis = 0;
/** Génération : incrémentée à chaque changement de compte ; un résultat tardif d'une ancienne génération est ignoré. */
let generation = 0;
/** Au-delà, un renouvellement SDK resté sans réponse n'est plus attendu : un nouveau peut démarrer (jamais de blocage éternel). */
export const RENOUVELLEMENT_PLAFOND_MS = 45000;

/** Changement/déconnexion de compte : aucun résultat de renouvellement en cours ne peut servir au compte suivant. */
export function invaliderRenouvellementSession(): void {
  generation += 1;
  renouvellementEnCours = null;
  refreshSdkEnCours = null;
}

/**
 * Renvoie un jeton valide, en le renouvelant silencieusement s'il expire dans
 * moins d'une minute. Un seul renouvellement à la fois (évite que deux onglets
 * ou deux envois consomment le même jeton de renouvellement).
 * null = pas de connexion valide (l'élève doit se reconnecter).
 */
/** Au-delà, on cesse d'attendre le renouvellement (verrou de session bloqué sur certains mobiles). */
export const RENOUVELLEMENT_DELAI_MS = 8000;

export function assurerSessionFraiche(margeSecondes = 60): Promise<string | null> {
  if (renouvellementEnCours) return renouvellementEnCours;
  if (refreshSdkEnCours && Date.now() - refreshSdkDepuis > RENOUVELLEMENT_PLAFOND_MS) refreshSdkEnCours = null;
  const gen = generation;
  // Un renouvellement abandonné après RENOUVELLEMENT_DELAI_MS continue côté SDK :
  // en relancer un second consommerait le même jeton de renouvellement (rotation)
  // et révoquerait la session (« JWT expired » durable, constat 01/12). On attend
  // donc le même renouvellement au lieu d'en démarrer un nouveau.
  const interne = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const s = data?.session;
      if (!s?.refresh_token) return null;
      const expireDans = s.expires_at ? s.expires_at * 1000 - Date.now() : Infinity;
      if (expireDans > margeSecondes * 1000) return s.access_token;
      if (!refreshSdkEnCours) {
        const p = supabase.auth.refreshSession();
        refreshSdkEnCours = p; refreshSdkDepuis = Date.now();
        void p.then(() => {}, () => {}).finally(() => { if (refreshSdkEnCours === p) refreshSdkEnCours = null; });
      }
      const { data: r, error } = await refreshSdkEnCours;
      if (error || !r?.session) {
        // Un autre onglet a pu renouveler juste avant : relire la session partagée.
        const { data: d2 } = await supabase.auth.getSession();
        const s2 = d2?.session;
        if (s2?.expires_at && s2.expires_at * 1000 > Date.now()) return s2.access_token;
        return null;
      }
      return r.session.access_token;
    } catch {
      return null;
    }
  })();
  // Garde-fou : un renouvellement qui ne répond jamais ne doit JAMAIS bloquer
  // l'envoi des réponses. Après le délai : null (l'appelant garde son jeton actuel).
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<null>((resolve) => {
    minuteur = setTimeout(() => resolve(null), RENOUVELLEMENT_DELAI_MS);
  });
  const attente: Promise<string | null> = Promise.race([interne, delai])
    .then((jeton) => (gen === generation ? jeton : null), () => null)
    .finally(() => {
      if (minuteur) clearTimeout(minuteur);
      setTimeout(() => { if (renouvellementEnCours === attente) renouvellementEnCours = null; }, 0);
    });
  renouvellementEnCours = attente;
  return attente;
}

let ecouteInstallee = false;
/** Renouvelle la session au retour sur la page (veille, onglet, réseau). */
export function installerRenouvellementAuRetour(): void {
  if (ecouteInstallee || typeof window === "undefined") return;
  ecouteInstallee = true;
  const relancer = () => {
    if (document.visibilityState === "visible") void assurerSessionFraiche(120);
  };
  document.addEventListener("visibilitychange", relancer);
  window.addEventListener("focus", relancer);
  window.addEventListener("online", relancer);
  window.addEventListener("pageshow", relancer);
}

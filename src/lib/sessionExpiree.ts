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
/** Renouvellement réellement en cours côté SDK, même après abandon de l'attente. */
let interneEnCours: Promise<string | null> | null = null;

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
  // Un renouvellement abandonné après RENOUVELLEMENT_DELAI_MS continue côté SDK :
  // en relancer un second consommerait le même jeton de renouvellement (rotation)
  // et révoquerait la session (« JWT expired » durable, constat 01/12). On attend
  // donc le même renouvellement au lieu d'en démarrer un nouveau.
  const interne = interneEnCours ?? (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const s = data?.session;
      if (!s?.refresh_token) return null;
      const expireDans = s.expires_at ? s.expires_at * 1000 - Date.now() : Infinity;
      if (expireDans > margeSecondes * 1000) return s.access_token;
      const { data: r, error } = await supabase.auth.refreshSession();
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
  if (!interneEnCours) {
    interneEnCours = interne;
    void interne.finally(() => { if (interneEnCours === interne) interneEnCours = null; });
  }
  // Garde-fou : un renouvellement qui ne répond jamais ne doit JAMAIS bloquer
  // l'envoi des réponses. Après le délai : null (l'appelant garde son jeton actuel).
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<null>((resolve) => {
    minuteur = setTimeout(() => resolve(null), RENOUVELLEMENT_DELAI_MS);
  });
  renouvellementEnCours = Promise.race([interne, delai]).finally(() => {
    if (minuteur) clearTimeout(minuteur);
    setTimeout(() => { renouvellementEnCours = null; }, 0);
  });
  return renouvellementEnCours;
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

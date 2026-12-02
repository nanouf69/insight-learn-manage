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
/**
 * Appels refreshSession du SDK réellement en vol, par jeton de renouvellement
 * (= contexte d'authentification). Jamais oubliés avant leur fin réelle : un
 * second appel avec le même jeton de renouvellement n'est jamais lancé.
 */
const refreshEnVol = new Map<string, { promesse: ReturnType<typeof supabase.auth.refreshSession>; depuis: number }>();
/** Au-delà, un renouvellement en vol est signalé « durablement bloqué » (reconnexion/rechargement explicite), sans relance. */
export const RENOUVELLEMENT_PLAFOND_MS = 45000;
let generation = 0;

/** Vrai si un renouvellement du contexte courant tourne depuis plus que le plafond : proposer reconnexion/rechargement. */
export function renouvellementDurablementBloque(maintenant = Date.now()): boolean {
  for (const v of refreshEnVol.values()) if (maintenant - v.depuis > RENOUVELLEMENT_PLAFOND_MS) return true;
  return false;
}

/** Changement/déconnexion de compte : l'attente partagée est abandonnée ; les appels en vol restent référencés. */
export function invaliderRenouvellementSession(): void {
  generation += 1;
  renouvellementEnCours = null;
}

const sujet = (jeton: string | undefined | null): string | null => {
  try {
    const part = jeton?.split(".")[1]; if (!part) return null;
    const j = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof j?.sub === "string" ? j.sub : null;
  } catch { return null; }
};

/**
 * Renvoie un jeton valide du compte actuellement connecté, en le renouvelant
 * s'il expire dans moins de `margeSecondes`. La session est relue à chaque
 * demande : une session valide permet de continuer même si un ancien
 * renouvellement est bloqué. Attente bornée à RENOUVELLEMENT_DELAI_MS.
 * null = pas de jeton prouvé pour le compte courant (l'élève doit se reconnecter).
 */
/** Au-delà, on cesse d'attendre le renouvellement (verrou de session bloqué sur certains mobiles). */
export const RENOUVELLEMENT_DELAI_MS = 8000;

export function assurerSessionFraiche(margeSecondes = 60): Promise<string | null> {
  if (renouvellementEnCours) return renouvellementEnCours;
  const gen = generation;
  const interne = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const s = data?.session;
      if (!s?.refresh_token) return null;
      const valide = (x: any) => !!x?.access_token && (!x.expires_at || x.expires_at * 1000 > Date.now());
      const expireDans = s.expires_at ? s.expires_at * 1000 - Date.now() : Infinity;
      if (expireDans > margeSecondes * 1000) return s.access_token;
      const compte = s.user?.id ?? sujet(s.access_token);
      let vol = refreshEnVol.get(s.refresh_token);
      if (!vol) {
        const promesse = supabase.auth.refreshSession();
        vol = { promesse, depuis: Date.now() };
        refreshEnVol.set(s.refresh_token, vol);
        const cle = s.refresh_token;
        void promesse.then(() => {}, () => {}).finally(() => { if (refreshEnVol.get(cle) === vol) refreshEnVol.delete(cle); });
      }
      let r: any = null;
      try { r = (await vol.promesse)?.data?.session ?? null; } catch { r = null; }
      // Après résolution : relire la session courante (un autre onglet, une
      // déconnexion ou un autre compte ont pu intervenir) et vérifier l'identité.
      const { data: d2 } = await supabase.auth.getSession();
      const courante = d2?.session;
      const compteCourant = courante?.user?.id ?? sujet(courante?.access_token);
      if (!courante || !compte || compteCourant !== compte) return null;
      if (r && valide(r) && sujet(r.access_token) === compte && r.access_token === courante.access_token) return r.access_token;
      return valide(courante) ? courante.access_token : null;
    } catch {
      return null;
    }
  })();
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

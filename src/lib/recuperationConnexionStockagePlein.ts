/**
 * Connexion acceptée par le serveur mais impossible à enregistrer (stockage du
 * navigateur plein) : on obtient un jeton gardé en mémoire seulement, on fait
 * vérifier par le serveur les copies locales de réponses de CE compte, on retire
 * uniquement celles prouvées une à une (voir compactageReponsesLocales), puis
 * la session temporaire est refermée. L'appelant relance alors la connexion
 * normale. Aucun vidage global, aucun mail, aucune écriture serveur.
 */
import { compacterCopiesConfirmees, lecteurServeurRest, type ResultatCompactage, type StockageCompactable } from "@/lib/compactageReponsesLocales";

export interface ResultatRecuperation {
  /** Le serveur a accepté les identifiants pour la vérification. */
  identifie: boolean;
  compactage: ResultatCompactage | null;
}

export async function libererStockagePourConnexion(options: {
  email: string;
  password: string;
  stockage?: StockageCompactable;
  baseUrl?: string;
  apikey?: string;
  fetchImpl?: typeof fetch;
}): Promise<ResultatRecuperation> {
  const baseUrl = options.baseUrl ?? import.meta.env.VITE_SUPABASE_URL;
  const apikey = options.apikey ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const f = options.fetchImpl ?? fetch;
  const stockage = options.stockage ?? window.localStorage;
  if (!baseUrl || !apikey) return { identifie: false, compactage: null };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { identifie: false, compactage: null };

  let jeton: string | null = null;
  try {
    const res = await f(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey, "Content-Type": "application/json" },
      body: JSON.stringify({ email: options.email, password: options.password }),
    });
    if (!res.ok) return { identifie: false, compactage: null };
    const corps = await res.json();
    const userId = typeof corps?.user?.id === "string" ? corps.user.id : null;
    jeton = typeof corps?.access_token === "string" ? corps.access_token : null;
    if (!jeton || !userId) return { identifie: false, compactage: null };

    const dossiers = await f(`${baseUrl}/rest/v1/apprenants?${new URLSearchParams({ select: "id", auth_user_id: `eq.${userId}`, order: "id" })}`, {
      headers: { apikey, Authorization: `Bearer ${jeton}`, Accept: "application/json" },
    });
    if (!dossiers.ok) return { identifie: true, compactage: null };
    const lignes = await dossiers.json();
    if (!Array.isArray(lignes)) return { identifie: true, compactage: null };
    const apprenantIds = new Set<string>(lignes.map((l: any) => l?.id).filter((id: unknown): id is string => typeof id === "string"));

    let compactage: ResultatCompactage | null = null;
    // Plusieurs passages bornés tant qu'il reste des copies à examiner.
    for (let passage = 0; passage < 20; passage += 1) {
      const r = await compacterCopiesConfirmees({
        stockage, userId, apprenantIds,
        lecteur: lecteurServeurRest({ baseUrl, apikey, jeton, fetchImpl: f }),
      });
      compactage = compactage
        ? { ...r, examines: compactage.examines + r.examines, supprimes: compactage.supprimes + r.supprimes, caracteresLiberes: compactage.caracteresLiberes + r.caracteresLiberes }
        : r;
      if (!r.reste || r.interrompu || r.supprimes === 0) break;
    }
    return { identifie: true, compactage };
  } catch {
    return { identifie: jeton !== null, compactage: null };
  } finally {
    // Session temporaire refermée (elle seule) : rien n'en reste sur l'appareil.
    if (jeton) {
      try {
        await f(`${baseUrl}/auth/v1/logout?scope=local`, { method: "POST", headers: { apikey, Authorization: `Bearer ${jeton}` } });
      } catch { /* sans effet sur les données */ }
    }
  }
}

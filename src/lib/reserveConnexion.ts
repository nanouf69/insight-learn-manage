/**
 * Réserve de place pour la connexion.
 *
 * Une clé de remplissage (aucune donnée : une suite de caractères identiques)
 * est gardée dans le stockage du navigateur tant qu'il reste de la place. Si le
 * stockage se remplit, la libérer rend immédiatement la place nécessaire pour
 * enregistrer une connexion, sans retirer la moindre donnée de l'élève.
 * Seule cette clé est écrite ou retirée ici.
 */
export const CLE_RESERVE_CONNEXION = "ftransport_reserve_connexion_v1";
export const CLE_SONDE_STOCKAGE = "ftransport_sonde_stockage_v1";
export const TAILLES_RESERVE = [32768, 16384, 8192] as const;
/** Place minimale pour enregistrer une session (jeton + profil). */
export const PLACE_SESSION = 8192;

export interface StockageReserve {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const stockageNavigateur = (): StockageReserve | null => {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
};

/** Vrai si `taille` caractères peuvent encore être écrits. Ne laisse aucune trace. */
export function placeDisponible(taille: number, stockage: StockageReserve | null = stockageNavigateur()): boolean {
  if (!stockage) return false;
  try {
    stockage.setItem(CLE_SONDE_STOCKAGE, "s".repeat(Math.max(0, taille - CLE_SONDE_STOCKAGE.length)));
    return true;
  } catch {
    return false;
  } finally {
    try { stockage.removeItem(CLE_SONDE_STOCKAGE); } catch { /* rien à retirer */ }
  }
}

export function reservePresente(stockage: StockageReserve | null = stockageNavigateur()): boolean {
  try { return (stockage?.getItem(CLE_RESERVE_CONNEXION)?.length ?? 0) >= PLACE_SESSION; } catch { return false; }
}

/** Crée la réserve si elle manque et si la place existe. N'écrit que sa propre clé. */
export function assurerReserveConnexion(stockage: StockageReserve | null = stockageNavigateur()): "presente" | "creee" | "impossible" {
  if (!stockage) return "impossible";
  if (reservePresente(stockage)) return "presente";
  for (const taille of TAILLES_RESERVE) {
    try { stockage.setItem(CLE_RESERVE_CONNEXION, "r".repeat(taille)); return "creee"; } catch { /* taille suivante */ }
  }
  return "impossible";
}

/** Rend la place de la réserve. Vrai si une réserve existait. */
export function libererReserveConnexion(stockage: StockageReserve | null = stockageNavigateur()): boolean {
  if (!stockage) return false;
  try {
    if (stockage.getItem(CLE_RESERVE_CONNEXION) === null) return false;
    stockage.removeItem(CLE_RESERVE_CONNEXION);
    return true;
  } catch {
    return false;
  }
}

/** Une session est-elle déjà enregistrée sur cet appareil ? (nom de clé seulement) */
export function sessionEnregistree(stockage: StockageReserve | null = stockageNavigateur()): boolean {
  if (!stockage) return false;
  try {
    for (let i = 0; i < stockage.length; i += 1) if (/^sb-.+-auth-token$/.test(stockage.key(i) ?? "")) return true;
  } catch { /* illisible */ }
  return false;
}

/**
 * Au démarrage : si personne n'est connecté et que la place manque pour
 * enregistrer une session (connexion, lien de mot de passe), la réserve est
 * libérée d'avance.
 */
export function preparerPlaceConnexion(stockage: StockageReserve | null = stockageNavigateur()): "connecte" | "place_suffisante" | "reserve_liberee" | "sature" {
  if (!stockage) return "sature";
  if (sessionEnregistree(stockage)) return "connecte";
  if (placeDisponible(PLACE_SESSION, stockage)) return "place_suffisante";
  if (libererReserveConnexion(stockage) && placeDisponible(PLACE_SESSION, stockage)) return "reserve_liberee";
  return "sature";
}

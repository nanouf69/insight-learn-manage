/**
 * Diagnostic en lecture seule du stockage du navigateur : ne lit que les NOMS
 * des clés et la longueur des valeurs, jamais leur contenu, et n'écrit ni ne
 * supprime rien. Sert à expliquer une connexion acceptée par le serveur mais
 * que l'appareil n'a pas pu enregistrer (stockage plein).
 */
export interface LecteurStockage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
}

export interface ResumeStockage {
  cles: number;
  caracteres: number;
  /** Familles de clés les plus volumineuses (identifiants retirés du nom). */
  principales: Array<{ famille: string; cles: number; caracteres: number }>;
}

/** Vrai si l'erreur vient d'un stockage navigateur plein ou refusé. */
export function estErreurStockagePlein(erreur: unknown): boolean {
  if (!erreur || typeof erreur !== "object") return false;
  const e = erreur as { name?: string; code?: number; message?: string };
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    e.code === 1014 ||
    /quota/i.test(e.message ?? "")
  );
}

/** Nom de famille d'une clé : tout identifiant (uuid, nombre long, suffixe aléatoire) est retiré. */
export function familleCle(cle: string): string {
  return cle
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "*")
    .replace(/\d{4,}/g, "*")
    .replace(/(\*[^a-z]*)+.*$/i, "*")
    .slice(0, 48);
}

export function resumerStockage(stockage: LecteurStockage, maxFamilles = 8): ResumeStockage {
  const familles = new Map<string, { cles: number; caracteres: number }>();
  let caracteres = 0;
  let cles = 0;
  for (let i = 0; i < stockage.length; i += 1) {
    const cle = stockage.key(i);
    if (cle === null) continue;
    const taille = cle.length + (stockage.getItem(cle)?.length ?? 0);
    cles += 1;
    caracteres += taille;
    const famille = familleCle(cle);
    const f = familles.get(famille) ?? { cles: 0, caracteres: 0 };
    f.cles += 1;
    f.caracteres += taille;
    familles.set(famille, f);
  }
  const principales = [...familles.entries()]
    .map(([famille, v]) => ({ famille, ...v }))
    .sort((a, b) => b.caracteres - a.caracteres)
    .slice(0, maxFamilles);
  return { cles, caracteres, principales };
}

/** Résumé du stockage du navigateur ; null s'il est illisible. */
export function resumerStockageNavigateur(): ResumeStockage | null {
  try {
    return resumerStockage(window.localStorage);
  } catch {
    return null;
  }
}

/** Branche la surveillance du stockage sur l'application réelle (une fois, au démarrage). */
import { isAnswerStorageSaturated, onAnswerStorageSaturation, repersisterFileApresLiberation } from "@/lib/answerPersistence";
import { lancerCompactageReponses } from "@/lib/compactageReponsesPlanification";
import { captureError } from "@/lib/monitoring/errorLogger";
import { passageSurveillance, type EtatQuota } from "@/lib/surveillanceQuotaStockage";

let enCours: Promise<EtatQuota | null> | null = null;
let signale = false;

export function surveillerStockageMaintenant(): Promise<EtatQuota | null> {
  if (enCours) return enCours;
  enCours = (async () => {
    try {
      const passage = () => passageSurveillance(window.localStorage, {
        compacter: () => lancerCompactageReponses(true),
        fileSaturee: isAnswerStorageSaturated,
        repersister: repersisterFileApresLiberation,
        signaler: (etat) => {
          if (signale) return; // une fois par onglet
          signale = true;
          void captureError({
            message: "Stockage du navigateur presque plein",
            level: "warning",
            source: "stockage_navigateur",
            fingerprint: "stockage_navigateur_presque_plein",
            context: { caracteres: etat.caracteres, cles: etat.cles, reserve: etat.reserve, principales: etat.principales },
          });
        },
      });
      // Une seule sonde à la fois entre les onglets : elle occupe brièvement de la place.
      if (typeof navigator !== "undefined" && navigator.locks) {
        let etat: EtatQuota | null = null;
        await navigator.locks.request("ftransport-stockage-sonde-v1", { ifAvailable: true }, async (verrou) => {
          if (verrou) etat = await passage();
        });
        return etat;
      }
      return await passage();
    } catch {
      return null;
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}

let installe = false;
export function installerSurveillanceQuota(): void {
  if (installe || typeof window === "undefined") return;
  installe = true;
  setTimeout(() => void surveillerStockageMaintenant(), 30_000);
  setInterval(() => void surveillerStockageMaintenant(), 10 * 60 * 1000);
  onAnswerStorageSaturation((sature) => { if (sature) setTimeout(() => void surveillerStockageMaintenant(), 1_500); });
  window.addEventListener("online", () => setTimeout(() => void surveillerStockageMaintenant(), 2_000));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") setTimeout(() => void surveillerStockageMaintenant(), 5_000);
  });
}

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { onEtatQuota, type NiveauQuota } from "@/lib/surveillanceQuotaStockage";

/** Avertit l'élève avant que la mémoire du navigateur ne bloque sa connexion. Affichage seul. */
export function AlerteStockageNavigateur() {
  const [niveau, setNiveau] = useState<NiveauQuota>("normal");
  useEffect(() => onEtatQuota((etat) => setNiveau(etat.niveau)), []);
  if (niveau !== "critique") return null;
  return (
    <div
      role="alert"
      data-testid="alerte-stockage-navigateur"
      className="fixed inset-x-2 bottom-2 z-50 mx-auto flex max-w-2xl items-start gap-2 rounded-md border border-destructive/40 bg-background px-3 py-2 text-sm text-foreground shadow-lg"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <span>
        La mémoire de ce navigateur est presque pleine. Vos réponses déjà enregistrées restent en sécurité sur le serveur.
        N'effacez pas les données de ce navigateur, restez connecté et prévenez le centre.
      </span>
    </div>
  );
}

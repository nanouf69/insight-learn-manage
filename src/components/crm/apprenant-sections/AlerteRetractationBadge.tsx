import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { alerteRetractationCrm, jourParis, texteBadgeCrm, type AlerteRetractation } from "@/lib/devis/alerteRetractation";

/** Affichage seul : lit les devis signés de la fiche, ne modifie ni paiement, ni accès, ni devis. */
export function AlerteRetractationBadge({ apprenantId, modeFinancement }: { apprenantId: string; modeFinancement?: string | null }) {
  const [alerte, setAlerte] = useState<AlerteRetractation | null>(null);
  useEffect(() => {
    let actif = true;
    setAlerte(null);
    supabase.from("devis_envois").select("signed_at,dates_formation,organisation_id,contrat_conditions,consentements,modele")
      .eq("apprenant_id", apprenantId).not("signed_at", "is", null)
      .then(({ data, error }) => { if (actif && !error) setAlerte(alerteRetractationCrm(data ?? [], modeFinancement, jourParis(new Date()))); });
    return () => { actif = false; };
  }, [apprenantId, modeFinancement]);
  if (!alerte) return null;
  return <Badge data-testid="badge-retractation" className="whitespace-normal border-orange-400 bg-orange-100 text-left text-orange-900 hover:bg-orange-100">{texteBadgeCrm(alerte)}</Badge>;
}

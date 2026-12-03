import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ProchainAudit = { id: string; mois: number; annee: number; libelle: string | null; created_at: string };
export const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
export const libelleAudit = (a: ProchainAudit) => `${MOIS[a.mois - 1]} ${a.annee}${a.libelle ? ` — ${a.libelle}` : ""}`;

/** Audits triés du plus récent (année/mois) au plus ancien ; le premier est le « dernier audit ». */
export function trierAudits(l: ProchainAudit[]) {
  return [...l].sort((a, b) => b.annee - a.annee || b.mois - a.mois || (b.created_at > a.created_at ? 1 : -1));
}

export function useProchainsAudits() {
  const [audits, setAudits] = useState<ProchainAudit[]>([]);
  const [charge, setCharge] = useState(false);
  const recharger = useCallback(async () => {
    const { data } = await supabase.from("qualiopi_prochains_audits").select("id, mois, annee, libelle, created_at");
    setAudits(trierAudits((data ?? []) as ProchainAudit[])); setCharge(true);
  }, []);
  useEffect(() => { recharger(); }, [recharger]);
  return { audits, charge, recharger, dernier: audits[0] ?? null };
}

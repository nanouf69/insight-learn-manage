/** Rapprochement manuel d'un virement reçu avec une facture : seule écriture de la section, via des fonctions réservées aux administrateurs. */
import { supabase } from "@/integrations/supabase/client";

export async function rapprocherVirement(transactionId: string, factureId: string, operationId: string, note?: string): Promise<string> {
  const { data, error } = await (supabase.rpc as any)("virement_facture_rapprocher", {
    p_transaction_id: transactionId, p_facture_id: factureId, p_operation_id: operationId, p_note: note?.trim() || null,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Le rapprochement n'a pas été confirmé par le serveur.");
  return data as string;
}

export async function annulerRapprochementVirement(id: string): Promise<void> {
  const { data, error } = await (supabase.rpc as any)("virement_facture_annuler", { p_id: id });
  if (error) throw new Error(error.message);
  if (data !== true) throw new Error("Ce rapprochement était déjà annulé.");
}

/** Vrai si ce virement (ou l'une de ses copies importées) porte déjà un rapprochement manuel actif. Lecture seule. */
export async function virementDejaRapproche(transactionIds: string[]): Promise<boolean> {
  if (!transactionIds.length) return false;
  const { data, error } = await (supabase.from as any)("virements_factures_rapprochements")
    .select("id").in("transaction_id", transactionIds).is("annule_le", null).limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Relecture serveur, juste avant création, des factures qui pourraient déjà correspondre au virement. Lecture seule. */
export async function lireFacturesProches(montantCentimes: number, apprenantId: string | null) {
  const colonnes = "id, numero, client_nom, montant_ttc, date_emission, statut, apprenant_id";
  const lire = async (filtre: (q: any) => any) => {
    const { data, error } = await filtre(supabase.from("factures").select(colonnes)).order("date_emission", { ascending: false }).order("id").limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []) as any[];
  };
  const lots = await Promise.all([
    lire(q => q.eq("montant_ttc", montantCentimes / 100)),
    apprenantId ? lire(q => q.eq("apprenant_id", apprenantId)) : Promise.resolve([]),
  ]);
  return [...new Map(lots.flat().map(f => [f.id, f])).values()];
}

/** Identifiant de la facture qui vient d'être enregistrée sous ce numéro (unique). */
export async function idFactureParNumero(numero: string): Promise<string | null> {
  const { data, error } = await supabase.from("factures").select("id").eq("numero", numero).limit(2);
  if (error) throw new Error(error.message);
  return data && data.length === 1 ? data[0].id : null;
}

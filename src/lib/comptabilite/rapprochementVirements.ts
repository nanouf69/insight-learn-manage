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

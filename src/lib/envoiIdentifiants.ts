import { supabase } from "@/integrations/supabase/client";
import { readEdgeFunctionError } from "@/lib/edgeFunctionError";

export interface ApprenantIdentifiants {
  id: string;
  email: string | null;
  auth_user_id: string | null;
}

export interface ResultatEnvoiIdentifiants {
  compteCree: boolean;
  email: string;
}

/**
 * Un seul point d'entrée pour le bouton « Identifiants » d'une session.
 * Sans compte, il faut d'abord créer et lier le compte : resend-credentials
 * refuse volontairement ce cas. Aucun second envoi n'est tenté si la création
 * a un résultat douteux ou si le mail n'est pas confirmé.
 */
export async function envoyerIdentifiantsApprenant(
  apprenant: ApprenantIdentifiants,
  options: { debloquer?: boolean } = {},
): Promise<ResultatEnvoiIdentifiants> {
  const email = apprenant.email?.trim();
  if (!apprenant.id) throw new Error("Fiche apprenant introuvable.");
  if (!email) throw new Error("Cet apprenant n'a pas d'adresse e-mail.");

  const compteExistant = Boolean(apprenant.auth_user_id);
  const service = compteExistant ? "resend-credentials" : "create-apprenant-account";
  const body = compteExistant
    ? { apprenant_id: apprenant.id, reset_password: false, debloquer: options.debloquer === true }
    : { apprenant_id: apprenant.id, email };

  const { data, error } = await supabase.functions.invoke(service, { body });
  if (error) {
    throw new Error(await readEdgeFunctionError(error, "Impossible d'envoyer les identifiants."));
  }

  if ((data as { emailSent?: boolean } | null)?.emailSent !== true) {
    const reponse = data as { message?: string; error?: string } | null;
    throw new Error(reponse?.message || reponse?.error || `L'e-mail n'a pas pu être envoyé à ${email}.`);
  }

  return { compteCree: !compteExistant, email };
}

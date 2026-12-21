import { supabase } from "@/integrations/supabase/client";

/** Demande le mail « nouveau mot de passe » (lien valable 48 heures). La réponse ne dit jamais si un compte existe. */
export async function demanderLienMotDePasse(email: string): Promise<void> {
  const { error } = await supabase.functions.invoke("mot-de-passe-oublie", { body: { email: email.trim() } });
  if (error) throw new Error("Impossible d'envoyer l'e-mail pour le moment. Réessayez dans quelques minutes.");
}

export const MESSAGE_LIEN_DEMANDE = "Si un compte existe à cette adresse, un e-mail vient de partir. Le lien est valable 48 heures.";

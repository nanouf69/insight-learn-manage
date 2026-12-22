/** Garde de lecture comptable : sans connexion active, la base répond « vide » sans erreur ; on refuse alors d'afficher des zéros. */
import { supabase } from "@/integrations/supabase/client";

export const MESSAGE_SESSION_EXPIREE = "Votre connexion a expiré : reconnectez-vous pour afficher les chiffres. Aucune donnée n'a été modifiée ni supprimée.";

export class SessionExpireeError extends Error {
  constructor() { super(MESSAGE_SESSION_EXPIREE); this.name = "SessionExpireeError"; }
}

export async function exigerSessionActive(): Promise<void> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) throw new SessionExpireeError();
}
